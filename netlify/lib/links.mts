// The private link, the reveal and the takedown (docs/architecture.md, How one gift flows, steps 8 to 10).
//
//   POST /api/gifts/{id}/link     the giver wraps a ready gift (paper and ribbon) and gets its link once:
//                                 32 random bytes, base64url. Only the token's SHA-256 is stored (store
//                                 `links`), so no Blobs read can produce a working link.
//   POST /api/reveal              the reveal page sends the token from its address; a live gift answers
//                                 with what the box needs (palette, wrap, the tag's names, its preview).
//                                 An unknown token and a taken-down gift answer alike: 404.
//   POST /api/reveal/takedown     the link holder takes the gift down: hidden at once, then its photos,
//                                 answers and link deleted, the run archived and its preview deploys
//                                 deleted through the Agent Runners module.
//
// Tokens travel in request bodies, never in a function's URL, and are never logged or stored.

import type { Answers } from "../../shared/interview.ts";
import type { AgentRunners } from "./agent-runners.mts";
import { isLive, ownGift, type KeyStore, type PhotoStore } from "./drafts.mts";
import { PAPERS, readGift, RIBBONS, writeGift, type GiftRecord, type JsonStore } from "./gift-record.mts";
import { crossSite, crossSiteProblem, json, problem, readJson } from "./http.mts";
import { errorFor, releaseLock, save, takeStartLock } from "./start.mts";

export type LinkDeps = {
  gifts: JsonStore;
  answers: KeyStore;
  photos: PhotoStore;
  links: KeyStore;
  caps: KeyStore;
  now: Date;
  /** The module, or null while the token isn't set: then a takedown hides and deletes, and logs what it couldn't. */
  runner: AgentRunners | null;
};

export const LINK_MESSAGES = {
  notReady: "Wrap the gift once Tala has finished it.",
  wrapped: "This gift is already wrapped. Its link was shown once, when it was wrapped.",
  busy: "Tala is busy with this gift. Try again in a moment.",
  gone: "This gift isn't here any more.",
} as const;

/** A link token: 32 bytes as base64url, no padding. */
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const BODY_MAX_BYTES = 1024;

export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function tokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function serverError(where: string, err: unknown, giftId?: string): Response {
  console.error(`${where}: ${err instanceof Error ? err.message : "failed"}${giftId ? ` (gift ${giftId})` : ""}`);
  return problem(500, "server", "Something went wrong in the workshop. Try again.");
}

/** POST /api/gifts/{id}/link: wrap a ready gift and make its link, once. */
export async function makeLink(req: Request, deps: LinkDeps, giftId: string): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  let lockKey: string | null = null;
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    const gift = own.gift;
    const body = await readJson(req, BODY_MAX_BYTES);
    if ("response" in body) return body.response;
    const value = (typeof body.value === "object" && body.value !== null ? body.value : {}) as { paper?: unknown; ribbon?: unknown };
    if (!(PAPERS as readonly unknown[]).includes(value.paper)) return problem(400, "bad_wrap", "Pick a paper.", { field: "paper" });
    if (!(RIBBONS as readonly unknown[]).includes(value.ribbon)) return problem(400, "bad_wrap", "Pick a ribbon.", { field: "ribbon" });
    if (gift.linkCreatedAt !== null) return problem(409, "wrapped", LINK_MESSAGES.wrapped);
    if (gift.state !== "ready" || gift.preview === null) return problem(409, "not_ready", LINK_MESSAGES.notReady, { state: gift.state });

    // One action at a time per gift, so a wrap and a tweak can't cross.
    lockKey = await takeStartLock(deps, gift);
    if (!lockKey) return problem(409, "busy", LINK_MESSAGES.busy);

    const token = newToken();
    const at = deps.now.toISOString();
    const stored = await deps.links.setJSON(await tokenHash(token), { giftId, createdAt: at }, { onlyIfNew: true });
    if (!stored.modified) throw new Error("link hash already taken");
    const wrap = { paper: value.paper, ribbon: value.ribbon } as NonNullable<GiftRecord["wrap"]>;
    await save(deps, gift, { wrap, linkCreatedAt: at });
    console.log(`link: made (gift ${giftId})`);
    return json(201, { link: `/g/${token}`, wrap });
  } catch (err) {
    return serverError("link", err, giftId);
  } finally {
    await releaseLock(deps, lockKey, giftId);
  }
}

/** The gift a token opens, or null: an unknown or badly formed token, or no link record. */
async function giftForToken(deps: LinkDeps, token: unknown): Promise<{ gift: GiftRecord; hash: string } | null> {
  if (typeof token !== "string" || !TOKEN.test(token)) return null;
  const hash = await tokenHash(token);
  const link = (await deps.links.get(hash, { type: "json" })) as { giftId?: unknown } | null;
  if (!link || typeof link.giftId !== "string") return null;
  const gift = await readGift(deps.gifts, link.giftId);
  return gift ? { gift, hash } : null;
}

const gone = (): Response => json(404, { live: false, message: LINK_MESSAGES.gone });

/** POST /api/reveal: what the reveal page needs for a live gift. Read-only. */
export async function revealGift(req: Request, deps: LinkDeps): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  try {
    const body = await readJson(req, BODY_MAX_BYTES);
    if ("response" in body) return body.response;
    const found = await giftForToken(deps, (body.value as { token?: unknown } | null)?.token);
    if (!found) return gone();
    const { gift } = found;
    if (!isLive(gift, deps.now) || gift.wrap === null || gift.linkCreatedAt === null) return gone();
    const answers = (await deps.answers.get(gift.id, { type: "json" })) as Partial<Answers> | null;
    if (!answers?.recipientName || !answers.giverName) return gone();
    return json(200, {
      live: true, palette: gift.palette, wrap: gift.wrap, to: answers.recipientName, from: answers.giverName, preview: gift.preview,
    });
  } catch (err) {
    return serverError("reveal", err);
  }
}

/**
 * POST /api/reveal/takedown: one tap by whoever holds the link. The gift is hidden first (the template,
 * the photos and the reveal all ask whether it is live), then its data is deleted, then Netlify's copies,
 * and the link last, so a takedown that stops part way can be tapped again with the same link. Once the
 * link is gone, the token answers like any unknown one: 404, "This gift isn't here any more."
 */
export async function takeDown(req: Request, deps: LinkDeps): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  let giftId: string | undefined;
  try {
    const body = await readJson(req, BODY_MAX_BYTES);
    if ("response" in body) return body.response;
    const found = await giftForToken(deps, (body.value as { token?: unknown } | null)?.token);
    if (!found) return gone();
    const { gift, hash } = found;
    giftId = gift.id;

    const at = deps.now.toISOString();
    const hidden: GiftRecord = gift.state === "taken_down"
      ? gift
      : { ...gift, state: "taken_down", takenDownAt: at, preview: null, error: null, updatedAt: at };
    if (hidden !== gift) await writeGift(deps.gifts, hidden);
    for (const key of await deps.photos.keys(`${gift.id}/`)) await deps.photos.delete(key);
    await deps.answers.delete(gift.id);

    const left = await removeFromNetlify(deps, gift);
    // Written again either way, so a status read that crossed the takedown can't leave the gift live.
    const incomplete = left.length > 0 ? errorFor(deps.now, "takedown_incomplete", `Left at Netlify: ${left.join(", ")}`) : null;
    await writeGift(deps.gifts, { ...hidden, error: incomplete });
    if (incomplete) console.error(`takedown: not finished at Netlify: ${left.join(", ")} (gift ${gift.id})`);
    await deps.links.delete(hash);
    console.log(`takedown: done (gift ${gift.id})`);
    return json(200, { takenDown: true });
  } catch (err) {
    return serverError("takedown", err, giftId);
  }
}

/**
 * Archive the gift's runs (a retry's earlier ones too) and delete every session's deploy. What couldn't be
 * done, by operation (no names of people).
 */
async function removeFromNetlify(deps: LinkDeps, gift: GiftRecord): Promise<string[]> {
  const runs = [...gift.earlierRuns, ...(gift.runId ? [gift.runId] : [])];
  if (runs.length === 0) return [];
  const runner = deps.runner;
  if (!runner) return ["the runs and their deploys (no token)"];
  const left: string[] = [];
  const deployIds = new Set<string>();
  for (const s of gift.sessions) if (s.deployId) deployIds.add(s.deployId);
  for (const runId of runs) {
    const listed = await runner.listSessions(gift.id, runId);
    if (listed.ok) {
      for (const s of listed.value) if (s.deployId) deployIds.add(s.deployId);
    } else {
      left.push(`the session list of run ${runId}`);
    }
    const archived = await runner.archiveRun(gift.id, runId);
    if (!archived.ok) left.push(`archive of run ${runId} (${archived.failure.code})`);
  }
  for (const id of deployIds) {
    const deleted = await runner.deleteDeploy(gift.id, id);
    if (!deleted.ok) left.push(`deploy ${id} (${deleted.failure.code})`);
  }
  return left;
}
