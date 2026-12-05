// GET /api/gifts/{id}/status (docs/architecture.md, How one gift flows, steps 4 and 5): what the making
// page shows, from the run's real state only. The page asks every 5 seconds (15 after two minutes); this
// reads the run at most once every 3 seconds per gift and keeps the last read on the gift record.
//
// - A queued gift's ask keeps its place in line, and when it is first, tries to start it.
// - A run in `await_input` has its question skipped with the fixed instruction, never the giver's words,
//   at most twice per session; a third question stops the run.
// - A run past RUN_TIME_LIMIT_MINUTES is stopped.
// - `done` moves the gift to `checking`; `error`, `interrupted` and `cancelled` to `failed`, with "Try again".
// - In `checking`, once the preview is ready, the build check (build-check.mts) runs: a pass makes the gift
//   `ready`; a failure sends one fix request as a follow-up session (`fixing`, then `checking` again), and
//   a second failure makes it `needs_help`, with "Try again".
//
// The answer carries the agent's current task as text (cut to 140 characters) and the preview's URL only
// when it is one of the template's own preview origins.

import { fillFixPrompt } from "../../prompts/fill-gift-prompt.mjs";
import type { Run, Session } from "./agent-runners.mts";
import { runBuildCheck } from "./build-check.mts";
import { isResting, releaseClaims, seenInQueue, startResting } from "./caps.mts";
import { ownGift, photoCount, TEMPLATE_ORIGIN } from "./drafts.mts";
import { readGift, type GiftRecord, type GiftSession, type GiftState } from "./gift-record.mts";
import { json, problem } from "./http.mts";
import { checkedAnswers, errorFor, launch, releaseLock, save, takeStartLock, type StartDeps } from "./start.mts";

export type StatusDeps = StartDeps & {
  /** RUN_TIME_LIMIT_MINUTES (default 15): a run still going after this is stopped. */
  runTimeLimitMinutes: number;
  /** The text of prompts/fix.md. */
  fixPrompt: string;
  /** CAP_TWEAKS_PER_GIFT (default 2). */
  tweaksPerGift: number;
  /** fetch, for the build check's reads of the preview (a fake in the tests). */
  fetchPreview: typeof fetch;
};

export type LastRead = {
  at: string;
  runState: string;
  previewState: string | null;
  currentTask: string | null;
  /** When the active session started, for "how long it has run". */
  startedAt: string | null;
  /** The latest preview, only when it is on the template's own origin. */
  previewUrl: string | null;
};

export type Status = {
  state: GiftState;
  /** The agent's current task, as text. */
  line: string | null;
  runState: string | null;
  previewState: string | null;
  startedAt: string | null;
  /** The preview that passed the build check, once the gift is `ready`. */
  preview: string | null;
  /** 1 is next, while queued. */
  place: number | null;
  /** A plain message for a state that needs one (failed, resting, checking, a ready gift whose tweak went wrong). */
  message: string | null;
  /** Plain-words changes the giver may still ask for (0 unless `ready` and not yet wrapped). */
  tweaksLeft: number;
  /** The gift is wrapped: its link was shown once, and it takes no more changes. */
  wrapped: boolean;
};

export const READ_EVERY_MS = 3000;
export const LINE_MAX = 140;
/** Preview deploy states that mean the preview will never be ready. */
const PREVIEW_FAILED = new Set(["error", "failed", "rejected"]);
/** Questions skipped per session before the next one stops the run. */
export const MAX_SKIPS = 2;
const LIVE_RUN = new Set(["new", "running", "await_input"]);
const FAILED_RUN = new Set(["error", "interrupted", "cancelled", "archived"]);
/** How long a tweak's or a fix's session may take to show up in the run's sessions before the gift stops waiting. */
export const FOLLOW_UP_GRACE_MS = 2 * 60_000;

export const STATUS_MESSAGES = {
  tripped: "The elf tripped while building. Try again: it doesn't use up your gift for today.",
  tooLong: "This one took the elf too long, so Tala stopped it. Try again: it doesn't use up your gift for today.",
  questions: "The elf needs a hand: it kept stopping to ask questions. Try again: it doesn't use up your gift for today.",
  checking: "Done! Unwrap is checking the gift before you see it.",
  config: "The workshop isn't set up right. Tala's team has been told. Try again later.",
  needsHelp: "Tala needs a hand: the gift didn't pass the workshop's check, even after one fix. Try again: it doesn't use up your gift for today.",
  restingFix: "Tala's elves are resting, so the gift's fix has to wait. Try again later: it doesn't use up your gift for today.",
  tweakKept: "Tala couldn't finish that change, so your gift stays just as it was. It can't take more changes, but it's ready to wrap and send.",
} as const;

/**
 * A session that ends badly: `failed` or `needs_help` for a gift that never passed the check. A gift that
 * did (a tweak went wrong) goes back to `ready` on its last checked preview, which keeps working, and
 * takes no more tweaks: its `error` says why.
 */
function endBadly(
  deps: StatusDeps, gift: GiftRecord, state: "failed" | "needs_help", code: string, message: string, changes: Partial<GiftRecord> = {},
): Promise<GiftRecord> {
  if (gift.preview !== null) return save(deps, gift, { ...changes, state: "ready", error: errorFor(deps.now, code, STATUS_MESSAGES.tweakKept) });
  return save(deps, gift, { ...changes, state, error: errorFor(deps.now, code, message) });
}

/** The text of the agent's current task, as the page may show it. */
export function cutLine(text: string | null): string | null {
  if (!text) return null;
  const flat = text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").replace(/\s+/g, " ").trim();
  const chars = [...flat];
  return chars.length > LINE_MAX ? `${chars.slice(0, LINE_MAX - 1).join("")}…` : flat || null;
}

/** A preview URL from the API, kept only when it is https on the template's own origin. */
export function safePreview(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return TEMPLATE_ORIGIN.test(u.origin) && u.username === "" && u.password === "" ? `${u.origin}/` : null;
  } catch {
    return null;
  }
}

/** Tweaks the giver may still ask for: none once one went wrong (`error` on a ready gift). */
export function tweaksLeft(gift: GiftRecord, tweaksPerGift: number): number {
  if (gift.state !== "ready" || gift.error !== null || gift.linkCreatedAt !== null) return 0;
  return Math.max(0, tweaksPerGift - gift.sessions.filter((s) => s.kind === "tweak").length);
}

function report(deps: Pick<StatusDeps, "tweaksPerGift">, gift: GiftRecord, place: number | null = null): Status {
  const last = gift.lastRead as LastRead | null;
  const message =
    gift.state === "checking" ? STATUS_MESSAGES.checking
    : ["failed", "resting", "needs_help", "draft", "ready"].includes(gift.state) ? gift.error?.message ?? null
    : null;
  return {
    state: gift.state,
    line: gift.state === "building" || gift.state === "fixing" ? last?.currentTask ?? null : null,
    runState: last?.runState ?? null,
    previewState: last?.previewState ?? null,
    startedAt: last?.startedAt ?? null,
    preview: gift.state === "ready" ? gift.preview : null,
    place,
    tweaksLeft: tweaksLeft(gift, deps.tweaksPerGift),
    wrapped: gift.linkCreatedAt !== null,
    message,
  };
}

/** The gift's sessions as the API lists them, keeping the kinds already known; the first is the build. */
function syncSessions(gift: GiftRecord, sessions: Session[]): { sessions: GiftSession[]; creditsUsed: number } {
  const known = new Map(gift.sessions.map((s) => [s.id, s]));
  // A session the record doesn't know yet: a fix whose request timed out while the gift was `fixing`.
  const later: GiftSession["kind"] = gift.state === "fixing" ? "fix" : "tweak";
  const out: GiftSession[] = sessions.map((s, i) => ({
    id: s.id,
    kind: known.get(s.id)?.kind ?? (i === 0 ? "build" : later),
    startedAt: s.createdAt ?? known.get(s.id)?.startedAt ?? new Date(0).toISOString(),
    state: s.state,
    creditsUsed: s.creditsUsed,
    deployId: s.deployId,
    deployUrl: safePreview(s.deployUrl) ? s.deployUrl : null,
  }));
  // A session the record holds but the API doesn't list yet (just created) stays, at the end.
  const listedIds = new Set(sessions.map((s) => s.id));
  out.push(...gift.sessions.filter((s) => !listedIds.has(s.id)));
  return { sessions: out, creditsUsed: out.reduce((n, s) => n + s.creditsUsed, 0) };
}

export async function giftStatus(req: Request, deps: StatusDeps, giftId: string): Promise<Response> {
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    let gift = own.gift;

    if (gift.state === "queued") {
      const seen = await seenInQueue(deps.queue, giftId, deps.now, deps.caps);
      if (!seen) {
        // Gone from the line: started by another ask meanwhile (read the record again), or dropped after
        // its page was closed for 30 minutes, with its claims given back.
        const fresh = await readGift(deps.gifts, giftId);
        if (fresh && fresh.state !== "queued") return json(200, report(deps, fresh));
        gift = await save(deps, gift, { state: "draft", error: errorFor(deps.now, "dropped", "Your place in line ran out. Start again when you're ready.") });
        return json(200, report(deps, gift));
      }
      if (seen.place > 1 || (await isResting(deps.caps, deps.now))) return json(200, report(deps, gift, seen.place));
      const lock = await takeStartLock(deps, gift);
      if (!lock) return json(200, report(deps, gift, seen.place));
      try {
        // Another ask may have started it between this one's read and its lock: start only a gift still queued.
        const current = await readGift(deps.gifts, giftId);
        if (!current || current.state !== "queued" || current.updatedAt !== gift.updatedAt) {
          return json(200, report(deps, current ?? gift, current?.state === "queued" ? seen.place : null));
        }
        const checked = await checkedAnswers(deps, giftId);
        if ("response" in checked) {
          console.error(`status: a queued gift's answers no longer pass (gift ${giftId})`);
          return json(200, report(deps, gift, seen.place));
        }
        await launch(deps, gift, checked.answers, seen.entry.claims);
      } finally {
        await releaseLock(deps, lock, giftId);
      }
      const after = (await ownGift(req, deps, giftId));
      if ("response" in after) return after.response;
      gift = after.gift;
      return json(200, report(deps, gift, gift.state === "queued" ? 1 : null));
    }

    const reading = gift.state === "building" || gift.state === "fixing" || gift.state === "checking";
    if (!reading || !gift.runId || !deps.runner) return json(200, report(deps, gift));
    const last = gift.lastRead as LastRead | null;
    if (last && deps.now.getTime() - Date.parse(last.at) < READ_EVERY_MS) return json(200, report(deps, gift));
    const claim = await takeReadClaim(deps, gift.id, last);
    if (!claim) return json(200, report(deps, gift));

    gift = await follow(deps, gift, gift.runId);
    // The claim for the read before is spent once a newer read is saved; one whose read wasn't saved stays,
    // so its time keeps the next read at least READ_EVERY_MS away.
    if ((gift.lastRead as LastRead | null)?.at !== last?.at) await deps.caps.delete(claim).catch(() => {});
    return json(200, report(deps, gift));
  } catch (err) {
    console.error(`status: ${err instanceof Error ? err.message : "failed"} (gift ${giftId})`);
    return problem(500, "server", "Something went wrong in the workshop. Try again.");
  }
}

/**
 * Only one ask reads the run after a given read. Two asks at the same moment (two tabs, a stream and a
 * poll: Phase 5, task 2) both see the same last read, so each claims the next one with `onlyIfNew`, and
 * the one that loses shows the last read. A claim older than READ_EVERY_MS whose read was never saved
 * (Netlify didn't answer) is taken over, as a poll would read again then.
 */
export async function takeReadClaim(deps: Pick<StatusDeps, "caps" | "now">, giftId: string, last: LastRead | null): Promise<string | null> {
  const key = `gift/${giftId}/read/${last?.at ?? "first"}`;
  const value = { at: deps.now.toISOString() };
  if ((await deps.caps.setJSON(key, value, { onlyIfNew: true })).modified) return key;
  const held = (await deps.caps.get(key, { type: "json" })) as { at?: unknown } | null;
  const at = typeof held?.at === "string" ? Date.parse(held.at) : Number.NaN;
  if (Number.isFinite(at) && deps.now.getTime() - at < READ_EVERY_MS) return null;
  await deps.caps.setJSON(key, value);
  return key;
}

/** Read the run once and move the gift on from what it says. */
async function follow(deps: StatusDeps, gift: GiftRecord, runId: string): Promise<GiftRecord> {
  const runner = deps.runner!;
  const read = await runner.getRun(gift.id, runId);
  if (!read.ok) {
    if (read.failure.kind === "unavailable") return gift; // show the last read; the page asks again
    console.error(`status: configuration error ${read.failure.status} ${read.failure.code} (gift ${gift.id})`);
    return endBadly(deps, gift, "failed", read.failure.code, STATUS_MESSAGES.config);
  }
  const run = read.value;
  const lastRead: LastRead = {
    at: deps.now.toISOString(),
    runState: run.state,
    previewState: run.previewState,
    currentTask: cutLine(run.currentTask),
    startedAt: run.activeSessionCreatedAt ?? run.createdAt,
    previewUrl: safePreview(run.latestSessionDeployUrl),
  };

  if (gift.state === "checking") return checkGift(deps, gift, runId, run, lastRead);

  if (LIVE_RUN.has(run.state)) {
    const started = lastRead.startedAt ? Date.parse(lastRead.startedAt) : Number.NaN;
    if (Number.isFinite(started) && deps.now.getTime() - started > deps.runTimeLimitMinutes * 60_000) {
      const stopped = await runner.stopRun(gift.id, runId);
      if (!stopped.ok) return save(deps, gift, { lastRead }); // try again on the next ask
      return endBadly(deps, gift, "failed", "too_long", STATUS_MESSAGES.tooLong, { lastRead });
    }
    if (run.state === "await_input") return skipQuestions(deps, gift, runId, lastRead);
    return save(deps, gift, { lastRead });
  }

  const listed = await runner.listSessions(gift.id, runId);
  const synced = listed.ok ? syncSessions(gift, listed.value) : { sessions: gift.sessions, creditsUsed: gift.creditsUsed };
  // A tweak or a fix: the run's `done` may still be the checked session's.
  const following = gift.state === "fixing" || (gift.state === "building" && gift.preview !== null);
  if (run.state === "done" && following) {
    const where = followUpState(gift, listed.ok ? listed.value : null, deps.now);
    if (where === "waiting") return save(deps, gift, { lastRead, ...synced });
    if (where === "missing" && gift.state === "building") {
      // The tweak never showed up: the gift stays as it was, and takes no more tweaks.
      return endBadly(deps, gift, "failed", "tweak_missing", STATUS_MESSAGES.tripped, { lastRead, ...synced });
    }
  }
  if (run.state === "done") {
    return save(deps, gift, { state: "checking", lastRead, ...synced, error: null });
  }
  if (FAILED_RUN.has(run.state)) {
    return endBadly(deps, gift, "failed", `run_${run.state}`, STATUS_MESSAGES.tripped, { lastRead, ...synced });
  }
  console.error(`status: unknown run state ${run.state} (gift ${gift.id})`);
  return save(deps, gift, { lastRead });
}

/** Skip the session's pending question with the fixed instruction; a third question stops the run. */
async function skipQuestions(deps: StatusDeps, gift: GiftRecord, runId: string, lastRead: LastRead): Promise<GiftRecord> {
  const runner = deps.runner!;
  const listed = await runner.listSessions(gift.id, runId);
  if (!listed.ok) return save(deps, gift, { lastRead });
  const synced = syncSessions(gift, listed.value);
  const waiting = [...listed.value].reverse().find((s) => s.pending.length > 0);
  if (!waiting) return save(deps, gift, { lastRead, ...synced });
  // The count is per session: a session not listed before starts again from none.
  const seenBefore = gift.sessions.length === 0 || gift.sessions.some((s) => s.id === waiting.id);
  let skipped = seenBefore ? gift.questionsSkipped : 0;
  for (const ref of waiting.pending) {
    if (skipped >= MAX_SKIPS) {
      const stopped = await runner.stopRun(gift.id, runId);
      if (!stopped.ok) return save(deps, gift, { lastRead, ...synced, questionsSkipped: skipped });
      return endBadly(deps, gift, "failed", "questions", STATUS_MESSAGES.questions, { lastRead, ...synced, questionsSkipped: skipped });
    }
    const result = await runner.skipQuestion(gift.id, runId, waiting.id, ref);
    if (result.ok || result.failure.code === "interaction_not_pending" || result.failure.code === "interaction_not_found") {
      if (result.ok) skipped++;
      continue;
    }
    console.error(`status: skipping a question failed ${result.failure.status} ${result.failure.code} (gift ${gift.id})`);
    break; // try again on the next ask
  }
  return save(deps, gift, { lastRead, ...synced, questionsSkipped: skipped });
}

const DEPLOY_ID = /^[0-9a-f]{24}$/;
/** The run's alias, which follows its latest session: never a checked preview's address. */
const RUN_ALIAS = /^https:\/\/agent-[a-z0-9]+--/;

/**
 * The address of exactly this session's preview, so the check reads what it passes and the live route
 * opens only that: the session's own deploy URL, else its deploy's permalink (`{deploy_id}--`), else the
 * run's latest preview when it is a permalink. Never the run's `agent-` alias, which a later tweak's
 * unchecked preview would take over. Null when none is known: the check then fails on the preview.
 */
export function sessionPreview(session: Pick<GiftSession, "deployId" | "deployUrl"> | null, latest: string | null): string | null {
  const own = safePreview(session?.deployUrl ?? null);
  if (own && !RUN_ALIAS.test(own)) return own;
  if (session?.deployId && DEPLOY_ID.test(session.deployId)) return `https://${session.deployId}--unwrap-gifts-pim.netlify.app/`;
  return latest && !RUN_ALIAS.test(latest) ? latest : null;
}

/**
 * Right after a tweak or a fix request the run can still read `done`, with the checked session's preview.
 * The follow-up has `ended` only once a session after the checked one is listed and isn't live; until then
 * the gift is `waiting`. If none shows up within FOLLOW_UP_GRACE_MS of `followUpAt`, it is `missing`: a
 * fix then goes to the check, which finds the fix claim taken (never a second fix), and a tweak leaves
 * the gift as it was.
 */
function followUpState(gift: GiftRecord, listed: Session[] | null, now: Date): "ended" | "waiting" | "missing" {
  const asked = gift.followUpAt ? Date.parse(gift.followUpAt) : Number.NaN;
  const late = !Number.isFinite(asked) || now.getTime() - asked > FOLLOW_UP_GRACE_MS;
  const checked = listed ? listed.findIndex((s) => s.id === gift.buildCheck?.sessionId) : -1;
  const after = listed && checked >= 0 ? listed.slice(checked + 1).at(-1) : undefined;
  if (after) return LIVE_RUN.has(after.state) ? "waiting" : "ended";
  return late ? "missing" : "waiting";
}

/**
 * `checking`: wait for the preview, then run the build check once per session. One check at a time per
 * gift (the gift's start lock, which any change to the record moves on).
 */
async function checkGift(deps: StatusDeps, gift: GiftRecord, runId: string, run: Run, lastRead: LastRead): Promise<GiftRecord> {
  if (LIVE_RUN.has(run.state)) return save(deps, gift, { lastRead }); // a session is still going: wait for it
  const previewFailed = run.previewState !== null && PREVIEW_FAILED.has(run.previewState);
  if (run.previewState !== "ready" && !previewFailed) return save(deps, gift, { lastRead });

  const lock = await takeStartLock(deps, gift);
  if (!lock) return gift;
  try {
    const current = await readGift(deps.gifts, gift.id);
    if (!current || current.state !== "checking" || current.updatedAt !== gift.updatedAt) return current ?? gift;
    const runner = deps.runner!;
    const listed = await runner.listSessions(gift.id, runId);
    if (!listed.ok) return save(deps, gift, { lastRead }); // try again on the next ask
    const synced = syncSessions(gift, listed.value);
    const latest = synced.sessions.at(-1);
    const listedLatest = listed.value.at(-1);
    if (listedLatest && LIVE_RUN.has(listedLatest.state)) return save(deps, gift, { lastRead, ...synced }); // not ended yet
    const sessionId = latest?.id ?? "none";
    const photos = await photoCount(deps, gift.id);

    const pinned = sessionPreview(latest ?? null, lastRead.previewUrl);
    const outcome = pinned && !previewFailed
      ? await runBuildCheck({
        giftId: gift.id, photoCount: photos, preview: pinned,
        diff: () => runner.getDiff(gift.id, runId), fetchPreview: deps.fetchPreview,
      })
      : { passed: false, failed: ["preview" as const], notes: ["preview: the gift's preview didn't deploy"], palette: null };
    const buildCheck = { at: deps.now.toISOString(), sessionId, passed: outcome.passed, failures: [...outcome.failed] };
    console.log(`status: build check ${outcome.passed ? "passed" : `failed (${outcome.failed.join(", ")})`} (gift ${gift.id})`);

    if (outcome.passed) {
      return save(deps, gift, {
        state: "ready", lastRead, ...synced, buildCheck, palette: outcome.palette as GiftRecord["palette"],
        preview: pinned, error: null,
      });
    }
    const helpless = (code: string, message: string) =>
      endBadly(deps, gift, "needs_help", code, message, { lastRead, ...synced, buildCheck });

    // One fix request per session the check failed, and never a fix for a fix: the latest session is a
    // fix, or this run already failed a check on an earlier session (a tweak starts only from `ready`,
    // and a retry's new run clears buildCheck), so a fix was asked for already.
    const earlierFailure = gift.buildCheck !== null && !gift.buildCheck.passed && gift.buildCheck.sessionId !== sessionId;
    if (latest?.kind === "fix" || earlierFailure) return helpless("check_failed", STATUS_MESSAGES.needsHelp);
    const fixKey = `gift/${gift.id}/session/${sessionId}/fix`;
    if (!(await deps.caps.setJSON(fixKey, { at: deps.now.toISOString() }, { onlyIfNew: true })).modified) {
      return helpless("check_failed", STATUS_MESSAGES.needsHelp);
    }
    const prompt = fillFixPrompt(deps.fixPrompt, { giftId: gift.id, photoCount: photos, failures: outcome.notes });
    const fix = await runner.followUp(gift.id, runId, prompt);
    if (fix.ok) {
      const session: GiftSession = {
        id: fix.value.id, kind: "fix", startedAt: fix.value.createdAt ?? deps.now.toISOString(), state: fix.value.state,
        creditsUsed: fix.value.creditsUsed, deployId: null, deployUrl: null,
      };
      return save(deps, gift, {
        state: "fixing", lastRead: null, sessions: [...synced.sessions, session], creditsUsed: synced.creditsUsed,
        buildCheck, followUpAt: deps.now.toISOString(), questionsSkipped: 0, error: null,
      });
    }
    switch (fix.failure.kind) {
      case "busy":
      case "queue":
        // A session is still running, or the team's run slot is taken: the next ask checks and asks again.
        await releaseClaims(deps.caps, [fixKey]);
        return save(deps, gift, { lastRead, ...synced, buildCheck });
      case "unavailable":
        // The request may have reached Netlify and started the fix: follow the run, and don't ask twice.
        return save(deps, gift, { state: "fixing", lastRead: null, ...synced, buildCheck, followUpAt: deps.now.toISOString(), questionsSkipped: 0 });
      case "resting":
        await releaseClaims(deps.caps, [fixKey]);
        await startResting(deps.caps, deps.now, fix.failure.code);
        return helpless(fix.failure.code, STATUS_MESSAGES.restingFix);
      default:
        console.error(`status: configuration error ${fix.failure.status} ${fix.failure.code} on a fix request (gift ${gift.id})`);
        return helpless(fix.failure.code, STATUS_MESSAGES.config);
    }
  } finally {
    await releaseLock(deps, lock, gift.id);
  }
}
