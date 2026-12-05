// POST /api/gifts/{id}/start (docs/architecture.md, How one gift flows, step 3): the giver's "Build it,
// Tala!". It checks the edit cookie and the answers again (the word list), claims the visitor's gift and
// a slot in today's run cap, fills prompts/gift.md, and asks the Agent Runners module to start a run on
// the template's Drop deploy. Every outcome is a gift state with a plain message:
//
//   run started            building, 202
//   no free run slot       queued with a place in line, 202 (or the line is full: still a draft, 503)
//   out of credits         resting, 503, and starts pause for 10 minutes
//   a setting is wrong     failed, 502, logged loudly
//   Netlify didn't answer  failed, 502; the claims stay, since the run may have started
//
// A refusal before a run exists gives its claims back, so it doesn't use up the visitor's cap.

import { KIND_MESSAGE, unkindField } from "../../shared/content-check.ts";
import { checkAnswers } from "../../shared/interview.ts";
import { fillGiftPrompt } from "../../prompts/fill-gift-prompt.mjs";
import type { AgentRunners, Failure } from "./agent-runners.mts";
import {
  claimSlot, dayRunPrefix, isResting, joinQueue, queueEntries, releaseClaims, startResting, visitorGiftPrefix,
  type ClaimStore, type ListStore,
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
};

export const MESSAGES = {
  notReady: "Tala's bench opens very soon. Your draft is saved.",
  resting: "Tala's elves are resting for a bit. Your draft is saved, so try again later, or unwrap a sample gift.",
  giftCap: "That's today's gift from here. Come back tomorrow to make another.",
  dayCap: "The workshop has made all its gifts for today. Your draft is saved, so come back tomorrow.",
  lineFull: "The line for the workshop is full right now. Your draft is saved, so try again in a little while.",
  failed: "The elf tripped on the way to the bench. Try again in a bit.",
  started: "Tala has already started on this gift.",
  starting: "Tala is already starting this gift.",
} as const;

/** The gift states a start may begin from. */
const STARTABLE: readonly GiftState[] = ["draft", "resting"];

async function save(deps: StartDeps, gift: GiftRecord, changes: Partial<GiftRecord>): Promise<GiftRecord> {
  const next: GiftRecord = { ...gift, ...changes, updatedAt: deps.now.toISOString() };
  await writeGift(deps.gifts, next);
  return next;
}

const errorFor = (deps: StartDeps, code: string, message: string) => ({ at: deps.now.toISOString(), code, message });

export async function startGift(req: Request, deps: StartDeps, giftId: string): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  const claims: Array<string | null> = [];
  let lockKey: string | null = null;
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    let gift = own.gift;
    if (!STARTABLE.includes(gift.state)) return problem(409, "already_started", MESSAGES.started, { state: gift.state });
    if (!deps.runner || deps.runsPerDay === null) {
      console.error(`start: not configured (token, template site, template deploy or CAP_RUNS_PER_DAY missing) (gift ${giftId})`);
      return problem(503, "not_ready", MESSAGES.notReady);
    }

    // The answers as stored, checked again: the rules, then the word list. Never sent to the agent unchecked.
    const checked = checkAnswers(await deps.answers.get(giftId, { type: "json" }));
    if ("problems" in checked) {
      const first = checked.problems[0]!;
      return problem(422, "bad_answer", first.reason, { field: first.field });
    }
    const unkind = unkindField(checked.answers);
    if (unkind) return problem(422, "unkind", KIND_MESSAGE, { field: unkind });

    if (await isResting(deps.caps, deps.now)) {
      if (gift.state !== "resting") await save(deps, gift, { state: "resting" });
      return problem(503, "resting", MESSAGES.resting);
    }

    // One start at a time per gift: two clicks (or two tabs) can't both start a run. The claim is keyed
    // on the record's last change and given back when this start ends.
    const key = `gift/${giftId}/start/${gift.updatedAt}`;
    if (!(await takeStartLock(deps, key))) return problem(409, "starting", MESSAGES.starting);
    lockKey = key;

    // The visitor's gift, under both keys, so clearing cookies or changing networks alone doesn't reset it.
    const at = { giftId, at: deps.now.toISOString() };
    for (const key of gift.visitorKeys) {
      const claimed = await claimSlot(deps.caps, visitorGiftPrefix(key, deps.now), deps.giftsPerVisitor, at);
      if (!claimed) {
        await releaseClaims(deps.caps, claims);
        return problem(429, "gift_cap", MESSAGES.giftCap);
      }
      claims.push(claimed);
    }

    // Gifts already waiting go first: a new start joins the end of the line instead of jumping it.
    if ((await queueEntries(deps.queue, deps.now)).length > 0) return await queueGift(deps, gift, claims);

    const dayClaim = await claimSlot(deps.caps, dayRunPrefix(deps.now), deps.runsPerDay, at);
    if (!dayClaim) {
      await releaseClaims(deps.caps, claims);
      return problem(429, "day_cap", MESSAGES.dayCap);
    }
    claims.push(dayClaim);

    const prompt = fillGiftPrompt(deps.prompt, { giftId, photoCount: await photoCount(deps, giftId), answers: checked.answers });
    const result = await deps.runner.startRun(giftId, prompt);
    if (result.ok) {
      gift = await save(deps, gift, { state: "building", runId: result.value.id, error: null, lastRead: null });
      console.log(`start: run started (gift ${giftId})`);
      return json(202, { state: gift.state });
    }
    return await refused(deps, gift, result.failure, claims, dayClaim);
  } catch (err) {
    console.error(`start: ${err instanceof Error ? err.message : "failed"} (gift ${giftId})`);
    return problem(500, "server", "Something went wrong in the workshop. Try again.");
  } finally {
    // The start is over, whatever happened: a later click may start again if the gift's state allows it.
    if (lockKey) await deps.caps.delete(lockKey).catch(() => console.error(`start: lock not released (gift ${giftId})`));
  }
}

/** A start lasts seconds; a lock older than this was left by a function Netlify stopped mid-start. */
export const START_LOCK_STALE_MS = 60_000;

async function takeStartLock(deps: StartDeps, key: string): Promise<boolean> {
  const value = { at: deps.now.toISOString() };
  if ((await deps.caps.setJSON(key, value, { onlyIfNew: true })).modified) return true;
  const held = (await deps.caps.get(key, { type: "json" })) as { at?: unknown } | null;
  const at = typeof held?.at === "string" ? Date.parse(held.at) : Number.NaN;
  if (Number.isFinite(at) && deps.now.getTime() - at < START_LOCK_STALE_MS) return false;
  await deps.caps.delete(key);
  return (await deps.caps.setJSON(key, value, { onlyIfNew: true })).modified;
}

/** Into the line, keeping the visitor's gift claims (the day's run slot is claimed when it starts). */
async function queueGift(deps: StartDeps, gift: GiftRecord, visitorClaims: Array<string | null>): Promise<Response> {
  const place = await joinQueue(deps.queue, gift.id, deps.now, deps.queueLength);
  if (place === null) {
    await releaseClaims(deps.caps, visitorClaims);
    return problem(503, "line_full", MESSAGES.lineFull);
  }
  await save(deps, gift, { state: "queued", error: null });
  console.log(`start: queued at ${place} (gift ${gift.id})`);
  return json(202, { state: "queued", place });
}

async function refused(deps: StartDeps, gift: GiftRecord, failure: Failure, claims: Array<string | null>, dayClaim: string): Promise<Response> {
  switch (failure.kind) {
    case "queue":
      await releaseClaims(deps.caps, [dayClaim]);
      return queueGift(deps, gift, claims.filter((c) => c !== dayClaim));
    case "resting":
      await releaseClaims(deps.caps, claims);
      await startResting(deps.caps, deps.now, failure.code);
      await save(deps, gift, { state: "resting", error: errorFor(deps, failure.code, MESSAGES.resting) });
      return problem(503, "resting", MESSAGES.resting);
    case "unavailable":
      // The create may have reached Netlify and started a run, so its claims stay used.
      await save(deps, gift, { state: "failed", error: errorFor(deps, failure.code, MESSAGES.failed) });
      return problem(502, "workshop", MESSAGES.failed);
    default:
      // config, unauthorized (and busy or no_follow_up, which a create never answers): Pim fixes a setting.
      console.error(`start: configuration error ${failure.status} ${failure.code} (gift ${gift.id})`);
      await releaseClaims(deps.caps, claims);
      await save(deps, gift, { state: "failed", error: errorFor(deps, failure.code, MESSAGES.failed) });
      return problem(502, "workshop", MESSAGES.failed);
  }
}
