// POST /api/gifts/{id}/tweak (docs/architecture.md, How one gift flows, step 7): the giver's change in
// plain words ("make it snow"), sent to the gift's run as a follow-up session. Only for a `ready` gift,
// by the browser that made it, before it is wrapped, at most CAP_TWEAKS_PER_GIFT times. The change is at most 200 characters,
// one line, passes the word list, and goes to the agent quoted as data (prompts/tweak.md), never stored
// and never logged. Every outcome is a gift state with a plain message:
//
//   session started            building, 202, with the tweaks left
//   a session is still going   unchanged, 409 busy
//   no free run slot           unchanged, 429 queue: try again in a minute
//   out of credits             unchanged, 503 resting, and starts pause for 10 minutes
//   the run takes no more      no more tweaks (the gift stays ready and live), 409
//   Netlify didn't answer      building, 202: the session may have started, so the tweak stays used
//   a setting is wrong         unchanged, 502, logged loudly
//
// A refusal before a session exists gives the tweak back. The gift stays live on its checked preview
// all along (drafts.mts, isLive); the status route checks the tweak's preview like any other session.

import { isUnkind, KIND_MESSAGE } from "../../shared/content-check.ts";
import { cleanTweak, fillTweakPrompt, TWEAK_MAX } from "../../prompts/fill-gift-prompt.mjs";
import { claimSlot, isResting, releaseClaims, startResting } from "./caps.mts";
import { ownGift, photoCount } from "./drafts.mts";
import type { GiftSession } from "./gift-record.mts";
import { crossSite, crossSiteProblem, json, problem, readJson } from "./http.mts";
import { errorFor, releaseLock, save, takeStartLock, type StartDeps } from "./start.mts";
import { tweaksLeft } from "./status.mts";

export type TweakDeps = Pick<StartDeps, "gifts" | "photos" | "caps" | "now" | "runner"> & {
  /** The text of prompts/tweak.md. */
  tweakPrompt: string;
  /** CAP_TWEAKS_PER_GIFT (default 2). */
  tweaksPerGift: number;
};

export const TWEAK_MESSAGES = {
  notReady: "Tala's bench opens very soon.",
  notNow: "Tala can change the gift once it's ready.",
  empty: "Tell Tala what to change.",
  tooLong: `That's over ${TWEAK_MAX} characters.`,
  cap: "That's all the changes this gift can take. It's ready to wrap and send.",
  closed: "This gift can't take more changes, but it's ready to wrap and send.",
  busy: "Tala is still finishing the last change. Try again in a moment.",
  queue: "Every elf is busy right now. Try your change again in a minute.",
  resting: "Tala's elves are resting for a bit. Your gift is safe, so try your change again later.",
  noMore: "This gift can't take more changes, but it's ready to wrap and send.",
  failed: "The elf tripped on the way to the bench. Try your change again in a bit.",
  starting: "Tala is already working on a change.",
  wrapped: "This gift is wrapped, so it can't take more changes.",
} as const;

/** The most of a request body read: the change and its JSON, with room to spare. */
const BODY_MAX_BYTES = 4 * 1024;

export const tweakPrefix = (giftId: string): string => `gift/${giftId}/tweak`;

export async function tweakGift(req: Request, deps: TweakDeps, giftId: string): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  let lockKey: string | null = null;
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    const gift = own.gift;

    const body = await readJson(req, BODY_MAX_BYTES);
    if ("response" in body) return body.response;
    const raw = typeof body.value === "object" && body.value !== null ? (body.value as { tweak?: unknown }).tweak : undefined;
    const tweak = cleanTweak(raw);
    if (!tweak) return problem(400, "empty", TWEAK_MESSAGES.empty, { field: "tweak" });
    if ([...tweak].length > TWEAK_MAX) return problem(400, "too_long", TWEAK_MESSAGES.tooLong, { field: "tweak" });
    if (isUnkind(tweak)) return problem(422, "unkind", KIND_MESSAGE, { field: "tweak" });

    if (gift.state !== "ready" || !gift.runId) return problem(409, "not_ready", TWEAK_MESSAGES.notNow, { state: gift.state });
    if (gift.linkCreatedAt !== null) return problem(409, "wrapped", TWEAK_MESSAGES.wrapped);
    if (gift.error !== null) return problem(409, "closed", TWEAK_MESSAGES.closed);
    if (tweaksLeft(gift, deps.tweaksPerGift) === 0) return problem(429, "tweak_cap", TWEAK_MESSAGES.cap);
    if (!deps.runner) {
      console.error(`tweak: not configured (token, template site or template deploy missing) (gift ${giftId})`);
      return problem(503, "not_ready", TWEAK_MESSAGES.notReady);
    }
    if (await isResting(deps.caps, deps.now)) return problem(503, "resting", TWEAK_MESSAGES.resting);

    // One change at a time per gift: the lock is keyed on the record's last change, so two clicks on the
    // same ready gift race for one key.
    lockKey = await takeStartLock(deps, gift);
    if (!lockKey) return problem(409, "starting", TWEAK_MESSAGES.starting);
    const claim = await claimSlot(deps.caps, tweakPrefix(giftId), deps.tweaksPerGift, { giftId, at: deps.now.toISOString() });
    if (!claim) return problem(429, "tweak_cap", TWEAK_MESSAGES.cap);

    const prompt = fillTweakPrompt(deps.tweakPrompt, { giftId, photoCount: await photoCount(deps, giftId), tweak });
    const result = await deps.runner.followUp(giftId, gift.runId, prompt);
    if (result.ok) {
      const session: GiftSession = {
        id: result.value.id, kind: "tweak", startedAt: result.value.createdAt ?? deps.now.toISOString(), state: result.value.state,
        creditsUsed: result.value.creditsUsed, deployId: null, deployUrl: null,
      };
      const next = await save(deps, gift, {
        state: "building", sessions: [...gift.sessions, session], lastRead: null, followUpAt: deps.now.toISOString(), questionsSkipped: 0, error: null,
      });
      console.log(`tweak: session started (gift ${giftId})`);
      return json(202, { state: "building", tweaksLeft: Math.max(0, deps.tweaksPerGift - next.sessions.filter((s) => s.kind === "tweak").length) });
    }

    const failure = result.failure;
    switch (failure.kind) {
      case "busy":
        await releaseClaims(deps.caps, [claim]);
        return problem(409, "busy", TWEAK_MESSAGES.busy);
      case "queue":
        await releaseClaims(deps.caps, [claim]);
        return problem(429, "queue", TWEAK_MESSAGES.queue);
      case "resting":
        await releaseClaims(deps.caps, [claim]);
        await startResting(deps.caps, deps.now, failure.code);
        return problem(503, "resting", TWEAK_MESSAGES.resting);
      case "no_follow_up":
        // The run takes no more sessions: the gift stays ready and live, and takes no more tweaks.
        await releaseClaims(deps.caps, [claim]);
        await save(deps, gift, { error: errorFor(deps.now, failure.code, TWEAK_MESSAGES.noMore) });
        return problem(409, "no_more", TWEAK_MESSAGES.noMore);
      case "unavailable":
        // The request may have reached Netlify and started the session: follow the run, keep the claim.
        await save(deps, gift, { state: "building", lastRead: null, followUpAt: deps.now.toISOString(), questionsSkipped: 0, error: null });
        return json(202, { state: "building", tweaksLeft: Math.max(0, tweaksLeft(gift, deps.tweaksPerGift) - 1) });
      default:
        console.error(`tweak: configuration error ${failure.status} ${failure.code} (gift ${giftId})`);
        await releaseClaims(deps.caps, [claim]);
        return problem(502, "workshop", TWEAK_MESSAGES.failed);
    }
  } catch (err) {
    console.error(`tweak: ${err instanceof Error ? err.message : "failed"} (gift ${giftId})`);
    return problem(500, "server", "Something went wrong in the workshop. Try again.");
  } finally {
    await releaseLock(deps, lockKey, giftId);
  }
}
