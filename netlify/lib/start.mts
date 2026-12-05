// POST /api/gifts/{id}/start (docs/architecture.md, How one gift flows, step 3): the giver's "Build it,
// Tala!", and "Try again" after a run failed. It checks the edit cookie and the answers again (the word
// list), claims the visitor's gift (a retry claims one of the gift's retries instead) and a slot in
// today's run cap, fills prompts/gift.md, and asks the Agent Runners module to start a run on the
// template's Drop deploy. Every outcome is a gift state with a plain message:
//
//   run started            building, 202
//   no free run slot       queued with a place in line, 202 (or the line is full: unchanged, 503)
//   out of credits         resting, 503, and starts pause for 10 minutes
//   a setting is wrong     failed, 502, logged loudly
//   Netlify didn't answer  failed, 502; the claims stay, since the run may have started
//
// A refusal before a run exists gives the day's slot back. The visitor's gift is given back too unless
// the gift keeps it: it waits in line, or it failed and may be tried again.
//
// The status route (status.mts) starts a queued gift through `launch` when its turn comes.

import { KIND_MESSAGE, unkindField } from "../../shared/content-check.ts";
import { checkAnswers, type Answers } from "../../shared/interview.ts";
import { fillGiftPrompt } from "../../prompts/fill-gift-prompt.mjs";
import type { AgentRunners } from "./agent-runners.mts";
import {
  claimSlot, dayRunPrefix, isResting, joinQueue, leaveQueue, queueEntries, releaseClaims, retryPrefix, startResting,
  visitorGiftPrefix, type ClaimStore, type ListStore,
} from "./caps.mts";
import { ownGift, photoCount, type Deps } from "./drafts.mts";
import { writeGift, type GiftRecord, type GiftState } from "./gift-record.mts";
import { crossSite, crossSiteProblem, json, problem } from "./http.mts";

export type StartDeps = Pick<Deps, "gifts" | "answers" | "photos" | "now"> & {
  caps: ClaimStore;
  queue: ListStore;
  /** The module, or null while the token, the template's site or its deploy isn't set. */
  runner: AgentRunners | null;
  /** The text of prompts/gift.md. */
  prompt: string;
  /** CAP_GIFTS_PER_VISITOR_PER_DAY (default 1). */
  giftsPerVisitor: number;
  /** CAP_RUNS_PER_DAY, or null while it isn't set: then no run starts. */
  runsPerDay: number | null;
  /** CAP_QUEUE_LENGTH (default 10). */
  queueLength: number;
  /** CAP_RETRIES_PER_GIFT (default 2): new runs for a gift whose run failed. */
  retriesPerGift: number;
};

export const MESSAGES = {
  notReady: "Tala's bench opens very soon. Your draft is saved.",
  resting: "Tala's elves are resting for a bit. Your draft is saved, so try again later, or unwrap a sample gift.",
  giftCap: "That's today's gift from here. Come back tomorrow to make another.",
  dayCap: "The workshop has made all its gifts for today. Your draft is saved, so come back tomorrow.",
  lineFull: "The line for the workshop is full right now. Your draft is saved, so try again in a little while.",
  failed: "The elf tripped on the way to the bench. Try again in a bit.",
  retryCap: "Tala has tried this gift as many times as she can today. Come back tomorrow and make it again.",
  started: "Tala has already started on this gift.",
  starting: "Tala is already starting this gift.",
} as const;

/** A first start begins from these states; a retry from the others. */
const FIRST: readonly GiftState[] = ["draft", "resting"];
const RETRY: readonly GiftState[] = ["failed", "needs_help"];

export async function save(deps: Pick<StartDeps, "gifts" | "now">, gift: GiftRecord, changes: Partial<GiftRecord>): Promise<GiftRecord> {
  const next: GiftRecord = { ...gift, ...changes, updatedAt: deps.now.toISOString() };
  await writeGift(deps.gifts, next);
  return next;
}

export const errorFor = (now: Date, code: string, message: string) => ({ at: now.toISOString(), code, message });

/** The answers as stored, checked again: the rules, then the word list. Never sent to the agent unchecked. */
export async function checkedAnswers(deps: Pick<StartDeps, "answers">, giftId: string): Promise<{ answers: Answers } | { response: Response }> {
  const checked = checkAnswers(await deps.answers.get(giftId, { type: "json" }));
  if ("problems" in checked) {
    const first = checked.problems[0]!;
    return { response: problem(422, "bad_answer", first.reason, { field: first.field }) };
  }
  const unkind = unkindField(checked.answers);
  if (unkind) return { response: problem(422, "unkind", KIND_MESSAGE, { field: unkind }) };
  return checked;
}

/** A start lasts seconds; a lock older than this was left by a function Netlify stopped mid-start. */
export const START_LOCK_STALE_MS = 60_000;

/** One start at a time per gift, keyed on the record's last change. The key, or null when another start holds it. */
export async function takeStartLock(deps: Pick<StartDeps, "caps" | "now">, gift: GiftRecord): Promise<string | null> {
  const key = `gift/${gift.id}/start/${gift.updatedAt}`;
  const value = { at: deps.now.toISOString() };
  if ((await deps.caps.setJSON(key, value, { onlyIfNew: true })).modified) return key;
  const held = (await deps.caps.get(key, { type: "json" })) as { at?: unknown } | null;
  const at = typeof held?.at === "string" ? Date.parse(held.at) : Number.NaN;
  if (Number.isFinite(at) && deps.now.getTime() - at < START_LOCK_STALE_MS) return null;
  await deps.caps.delete(key);
  return (await deps.caps.setJSON(key, value, { onlyIfNew: true })).modified ? key : null;
}

export async function releaseLock(deps: Pick<StartDeps, "caps">, key: string | null, giftId: string): Promise<void> {
  if (key) await deps.caps.delete(key).catch(() => console.error(`start: lock not released (gift ${giftId})`));
}

export async function startGift(req: Request, deps: StartDeps, giftId: string): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  let lockKey: string | null = null;
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    const gift = own.gift;
    const retry = RETRY.includes(gift.state);
    if (!retry && !FIRST.includes(gift.state)) return problem(409, "already_started", MESSAGES.started, { state: gift.state });
    if (!deps.runner || deps.runsPerDay === null) {
      console.error(`start: not configured (token, template site, template deploy or CAP_RUNS_PER_DAY missing) (gift ${giftId})`);
      return problem(503, "not_ready", MESSAGES.notReady);
    }
    const checked = await checkedAnswers(deps, giftId);
    if ("response" in checked) return checked.response;

    if (await isResting(deps.caps, deps.now)) {
      if (!retry && gift.state !== "resting") await save(deps, gift, { state: "resting" });
      return problem(503, "resting", MESSAGES.resting);
    }

    lockKey = await takeStartLock(deps, gift);
    if (!lockKey) return problem(409, "starting", MESSAGES.starting);

    // The gift's own claims: the visitor's gift under both keys (so clearing cookies or changing networks
    // alone doesn't reset it), or for a retry one of the gift's retries, which never use the visitor's.
    const held: string[] = [];
    const at = { giftId, at: deps.now.toISOString() };
    const prefixes = retry ? [retryPrefix(giftId)] : gift.visitorKeys.map((k) => visitorGiftPrefix(k, deps.now));
    for (const prefix of prefixes) {
      const claimed = await claimSlot(deps.caps, prefix, retry ? deps.retriesPerGift : deps.giftsPerVisitor, at);
      if (!claimed) {
        await releaseClaims(deps.caps, held);
        return retry ? problem(429, "retry_cap", MESSAGES.retryCap) : problem(429, "gift_cap", MESSAGES.giftCap);
      }
      held.push(claimed);
    }

    // Gifts already waiting go first: a new start joins the end of the line instead of jumping it.
    if ((await queueEntries(deps.queue, deps.now, deps.caps)).length > 0) return await queueGift(deps, gift, held);
    return await launch(deps, gift, checked.answers, held);
  } catch (err) {
    console.error(`start: ${err instanceof Error ? err.message : "failed"} (gift ${giftId})`);
    return problem(500, "server", "Something went wrong in the workshop. Try again.");
  } finally {
    // The start is over, whatever happened: a later click may start again if the gift's state allows it.
    await releaseLock(deps, lockKey, giftId);
  }
}

/** Into the line, holding the gift's own claims (the day's run slot is claimed when it starts). */
async function queueGift(deps: StartDeps, gift: GiftRecord, held: string[]): Promise<Response> {
  const place = await joinQueue(deps.queue, gift.id, deps.now, deps.queueLength, held, deps.caps);
  if (place === null) {
    await releaseClaims(deps.caps, held);
    return problem(503, "line_full", MESSAGES.lineFull);
  }
  await save(deps, gift, { state: "queued", error: null });
  console.log(`start: queued at ${place} (gift ${gift.id})`);
  return json(202, { state: "queued", place });
}

/**
 * Claim today's run slot and start the run. `held` are the gift's own claims (the visitor's gift or a
 * retry), kept or given back by the outcome. The caller holds the gift's start lock.
 */
export async function launch(deps: StartDeps, gift: GiftRecord, answers: Answers, held: string[]): Promise<Response> {
  const runner = deps.runner;
  if (!runner || deps.runsPerDay === null) return problem(503, "not_ready", MESSAGES.notReady);
  const dayClaim = await claimSlot(deps.caps, dayRunPrefix(deps.now), deps.runsPerDay, { giftId: gift.id, at: deps.now.toISOString() });
  if (!dayClaim) {
    await releaseClaims(deps.caps, held);
    await leaveQueue(deps.queue, gift.id, deps.now);
    if (gift.state === "queued") await save(deps, gift, { state: "draft", error: errorFor(deps.now, "day_cap", MESSAGES.dayCap) });
    return problem(429, "day_cap", MESSAGES.dayCap);
  }

  const prompt = fillGiftPrompt(deps.prompt, { giftId: gift.id, photoCount: await photoCount(deps, gift.id), answers });
  const result = await runner.startRun(gift.id, prompt);
  if (result.ok) {
    await leaveQueue(deps.queue, gift.id, deps.now);
    await save(deps, gift, {
      state: "building", runId: result.value.id, earlierRuns: gift.runId ? [...gift.earlierRuns, gift.runId] : gift.earlierRuns, sessions: [], lastRead: null, buildCheck: null, preview: null, questionsSkipped: 0, error: null,
    });
    console.log(`start: run started (gift ${gift.id})`);
    return json(202, { state: "building" });
  }

  const failure = result.failure;
  switch (failure.kind) {
    case "queue": {
      await releaseClaims(deps.caps, [dayClaim]);
      if (gift.state === "queued") return json(202, { state: "queued", place: 1 }); // still first in line
      return queueGift(deps, gift, held);
    }
    case "resting":
      await releaseClaims(deps.caps, [dayClaim, ...held]);
      await leaveQueue(deps.queue, gift.id, deps.now);
      await startResting(deps.caps, deps.now, failure.code);
      await save(deps, gift, { state: "resting", error: errorFor(deps.now, failure.code, MESSAGES.resting) });
      return problem(503, "resting", MESSAGES.resting);
    case "unavailable":
      // The create may have reached Netlify and started a run, so its claims stay used.
      await leaveQueue(deps.queue, gift.id, deps.now);
      await save(deps, gift, { state: "failed", runId: null, error: errorFor(deps.now, failure.code, MESSAGES.failed) });
      return problem(502, "workshop", MESSAGES.failed);
    default:
      // config, unauthorized (and busy or no_follow_up, which a create never answers): Pim fixes a
      // setting. No run exists, so the day's slot goes back; the gift keeps its own claim for a retry.
      console.error(`start: configuration error ${failure.status} ${failure.code} (gift ${gift.id})`);
      await releaseClaims(deps.caps, [dayClaim]);
      await leaveQueue(deps.queue, gift.id, deps.now);
      await save(deps, gift, { state: "failed", runId: null, error: errorFor(deps.now, failure.code, MESSAGES.failed) });
      return problem(502, "workshop", MESSAGES.failed);
  }
}
