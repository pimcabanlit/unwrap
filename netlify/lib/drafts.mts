// The interview's server side (Phase 2, task 2): saving a draft, reading it back, changing or deleting
// it, the giver's photos, and the two routes the gift template asks (docs/data-dictionary.md, What the
// gift asks Unwrap). Each handler takes its stores, settings and clock as arguments, so the tests run
// them on in-memory stores; the files in netlify/functions only wire them to Netlify.
//
// Logs carry gift IDs and codes only: never answers, names, photos, cookies or IPs.

import { checkAnswers, PHOTO_LIMITS, type Answers } from "../../shared/interview.ts";
import { isGiftId, newGiftRecord, readGift, writeGift, type GiftRecord, type JsonStore } from "./gift-record.mts";
import { crossSite, crossSiteProblem, forbidden, json, notFound, problem, readBase64, readJson } from "./http.mts";
import { stripJpeg } from "./jpeg.mts";
import {
  cookieFor, editCookieName, ipKey, isVisitorId, matchesHash, newVisitorId, randomToken, readCookies,
  RETENTION_END, sha256Hex, VISITOR_COOKIE, type CookieOut,
} from "./keys.mts";

export type KeyStore = JsonStore & { delete(key: string): Promise<void> };

export type PhotoMeta = { contentType: "image/jpeg"; width: number; height: number; uploadedAt: string };

/** The photos store, narrowed to what the handlers need (stores.mts adapts a Blobs store to it). */
export type PhotoStore = {
  get(key: string): Promise<{ bytes: Uint8Array; metadata: PhotoMeta } | null>;
  put(key: string, bytes: Uint8Array, metadata: PhotoMeta): Promise<void>;
  delete(key: string): Promise<void>;
  keys(prefix: string): Promise<string[]>;
};

export type Deps = {
  gifts: JsonStore;
  answers: KeyStore;
  photos: PhotoStore;
  caps: JsonStore;
  /** UNWRAP_HASH_KEY; without it no draft can be made, because the visitor's IP key can't be hashed. */
  hashKey: string | undefined;
  ip: string;
  now: Date;
  /** CAP_DRAFTS_PER_VISITOR_PER_DAY (default 10): drafts one IP key may start in a UTC day. */
  draftsPerDay: number;
  /** The response's cookies (Netlify's context.cookies, which can set more than one). */
  cookies: { set(cookie: CookieOut): void; delete(name: string): void };
};

const ANSWERS_MAX_BYTES = 8 * 1024;
const MAX_PHOTO_WIDTH = 1200;

/** The template's own origins: its production site and every Deploy Preview of it, where gifts live. */
export const TEMPLATE_ORIGIN = /^https:\/\/([a-z0-9-]+--)?unwrap-gifts-pim\.netlify\.app$/;

const photoKey = (giftId: string, n: number): string => `${giftId}/${n}`;

function serverError(where: string, err: unknown, giftId?: string): Response {
  console.error(`${where}: ${err instanceof Error ? err.message : "failed"}${giftId ? ` (gift ${giftId})` : ""}`);
  return problem(500, "server", "Something went wrong in the workshop. Try again.");
}

const notDraft = (): Response => problem(409, "not_draft", "Tala has already started on this gift, so it can't change here.");

export async function photoCount(deps: Pick<Deps, "photos">, giftId: string): Promise<number> {
  const keys = await deps.photos.keys(`${giftId}/`);
  let n = 0;
  while (n < PHOTO_LIMITS.count && keys.includes(photoKey(giftId, n + 1))) n++;
  return n;
}

async function photoList(deps: Deps, giftId: string): Promise<Array<{ n: number; width: number; height: number }>> {
  const count = await photoCount(deps, giftId);
  const out = [];
  for (let n = 1; n <= count; n++) {
    const p = await deps.photos.get(photoKey(giftId, n));
    if (p) out.push({ n, width: p.metadata.width, height: p.metadata.height });
  }
  return out;
}

/** The gift, when this browser holds its edit cookie and it hasn't been taken down. */
export async function ownGift(req: Request, deps: Pick<Deps, "gifts">, giftId: string): Promise<{ gift: GiftRecord } | { response: Response }> {
  if (!isGiftId(giftId)) return { response: notFound() };
  const gift = await readGift(deps.gifts, giftId);
  if (!gift || gift.state === "taken_down") return { response: notFound() };
  if (!matchesHash(readCookies(req).get(editCookieName(giftId)), gift.editKeyHash)) return { response: forbidden() };
  return { gift };
}

function badAnswers(problems: Array<{ field: string; reason: string }>): Response {
  const first = problems[0]!;
  return problem(400, "bad_answer", first.reason, { field: first.field, problems });
}

/** Claim one of today's draft slots for this IP key; false when they are all taken. */
async function claimDraftSlot(deps: Deps, key: string, giftId: string): Promise<boolean> {
  const date = deps.now.toISOString().slice(0, 10);
  for (let n = 1; n <= deps.draftsPerDay; n++) {
    const claimed = await deps.caps.setJSON(`visitor/${key}/${date}/draft-${n}`, { giftId, at: deps.now.toISOString() }, { onlyIfNew: true });
    if (claimed.modified) return true;
  }
  return false;
}

/** POST /api/gifts: save the answers as a new draft. 201 { giftId } with the edit cookie. */
export async function createDraft(req: Request, deps: Deps): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  if (!deps.hashKey) {
    console.error("gifts: UNWRAP_HASH_KEY is not set");
    return problem(503, "not_ready", "The workshop isn't open yet. Try again soon.");
  }
  const body = await readJson(req, ANSWERS_MAX_BYTES);
  if ("response" in body) return body.response;
  const checked = checkAnswers(body.value);
  if ("problems" in checked) return badAnswers(checked.problems);

  const giftId = crypto.randomUUID();
  try {
    const cookies = readCookies(req);
    const existingVisitor = cookies.get(VISITOR_COOKIE);
    const visitorId = isVisitorId(existingVisitor) ? existingVisitor : newVisitorId();
    const ip = ipKey(deps.hashKey, deps.ip);
    if (!(await claimDraftSlot(deps, ip, giftId))) {
      return problem(429, "draft_cap", "That's a lot of gifts for one day. Come back tomorrow.");
    }
    const editKey = randomToken(32);
    const record = newGiftRecord({ id: giftId, editKeyHash: sha256Hex(editKey), visitorKeys: [ip, visitorId], now: deps.now });
    await deps.answers.setJSON(giftId, checked.answers);
    if (!(await writeGift(deps.gifts, record, { create: true }))) throw new Error("gift ID already taken");
    // The edit cookie goes last: the local emulator (Netlify's Vite plugin) keeps only the last cookie a
    // response sets, and without the edit cookie the giver couldn't reach their own draft.
    if (visitorId !== existingVisitor) deps.cookies.set(cookieFor(VISITOR_COOKIE, visitorId, "Lax"));
    deps.cookies.set(cookieFor(editCookieName(giftId), editKey, "Strict"));
    console.log(`gifts: draft ${giftId} saved`);
    return json(201, { giftId });
  } catch (err) {
    return serverError("gifts", err, giftId);
  }
}

/** GET /api/gifts/{id}/draft: the giver's own answers and photo sizes, for the review step. */
export async function readDraft(req: Request, deps: Deps, giftId: string): Promise<Response> {
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    const answers = (await deps.answers.get(giftId, { type: "json" })) as Answers | null;
    if (!answers) return notFound();
    return json(200, { giftId, state: own.gift.state, answers, photos: await photoList(deps, giftId) });
  } catch (err) {
    return serverError("draft", err, giftId);
  }
}

/** PUT /api/gifts/{id}/draft: replace the answers while the gift is still a draft. */
export async function updateDraft(req: Request, deps: Deps, giftId: string): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    if (own.gift.state !== "draft") return notDraft();
    const body = await readJson(req, ANSWERS_MAX_BYTES);
    if ("response" in body) return body.response;
    const checked = checkAnswers(body.value);
    if ("problems" in checked) return badAnswers(checked.problems);
    await deps.answers.setJSON(giftId, checked.answers);
    await writeGift(deps.gifts, { ...own.gift, updatedAt: deps.now.toISOString() });
    return json(200, { giftId, answers: checked.answers });
  } catch (err) {
    return serverError("draft", err, giftId);
  }
}

/** DELETE /api/gifts/{id}/draft: the giver deletes a draft: its answers and photos go, the record says so. */
export async function deleteDraft(req: Request, deps: Deps, giftId: string): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    if (own.gift.state !== "draft") return notDraft();
    for (const key of await deps.photos.keys(`${giftId}/`)) await deps.photos.delete(key);
    await deps.answers.delete(giftId);
    const at = deps.now.toISOString();
    await writeGift(deps.gifts, { ...own.gift, state: "taken_down", takenDownAt: at, updatedAt: at });
    console.log(`draft: ${giftId} deleted by its giver`);
    deps.cookies.delete(editCookieName(giftId));
    return json(200, { giftId, deleted: true });
  } catch (err) {
    return serverError("draft", err, giftId);
  }
}

function slot(n: string): number | null {
  return /^[1-3]$/.test(n) ? Number(n) : null;
}

/**
 * POST /api/photos/{id}/{n}: one photo while the gift is a draft: its JPEG bytes as base64 text. Base64
 * costs the same third a binary body costs in transit, and Netlify's local emulator mangles binary bodies.
 */
export async function putPhoto(req: Request, deps: Deps, giftId: string, nText: string): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    if (own.gift.state !== "draft") return notDraft();
    const n = slot(nText);
    if (n === null) return problem(400, "photo_slot", "A gift has room for three photos.");
    const count = await photoCount(deps, giftId);
    if (n > count + 1) return problem(400, "photo_slot", "Add the photos one after another.");
    const bytes = await readBase64(req, PHOTO_LIMITS.bytes);
    if (bytes === "too_big") return problem(400, "too_big", "That photo is too big.");
    if (bytes === "bad") return problem(400, "not_photo", "That file isn't a photo.");
    const jpeg = stripJpeg(bytes);
    if (!jpeg) return problem(400, "not_photo", "That file isn't a photo.");
    if (Math.max(jpeg.width, jpeg.height) > PHOTO_LIMITS.longSide) return problem(400, "too_big", "That photo is too big.");
    await deps.photos.put(photoKey(giftId, n), jpeg.bytes, {
      contentType: "image/jpeg", width: jpeg.width, height: jpeg.height, uploadedAt: deps.now.toISOString(),
    });
    return json(201, { n, width: jpeg.width, height: jpeg.height });
  } catch (err) {
    return serverError("photos", err, giftId);
  }
}

/** DELETE /api/photos/{id}/{n}: remove one photo; the ones after it move up, so the slots stay 1 to n. */
export async function deletePhoto(req: Request, deps: Deps, giftId: string, nText: string): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    if (own.gift.state !== "draft") return notDraft();
    const n = slot(nText);
    const count = await photoCount(deps, giftId);
    if (n === null || n > count) return notFound();
    for (let k = n; k < count; k++) {
      const next = await deps.photos.get(photoKey(giftId, k + 1));
      if (next) await deps.photos.put(photoKey(giftId, k), next.bytes, next.metadata);
    }
    await deps.photos.delete(photoKey(giftId, count));
    return json(200, { photos: await photoList(deps, giftId) });
  } catch (err) {
    return serverError("photos", err, giftId);
  }
}

function photoResponse(bytes: Uint8Array, extra: HeadersInit = {}): Response {
  const headers = new Headers(extra);
  headers.set("content-type", "image/jpeg");
  headers.set("cache-control", "no-store");
  headers.set("x-robots-tag", "noindex");
  headers.set("x-content-type-options", "nosniff");
  return new Response(new Uint8Array(bytes), { status: 200, headers });
}

/** GET /api/photos/{id}/{n}: the giver's own photo, for the review step (never cached). */
export async function getDraftPhoto(req: Request, deps: Deps, giftId: string, nText: string): Promise<Response> {
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    const n = slot(nText);
    const photo = n === null ? null : await deps.photos.get(photoKey(giftId, n));
    return photo ? photoResponse(photo.bytes) : notFound();
  } catch (err) {
    return serverError("photos", err, giftId);
  }
}

/**
 * Whether the template may open this gift: a preview of it passed the build check, and it isn't taken
 * down or past retention. A gift being tweaked stays live: its last checked preview keeps working while
 * the tweak runs, and if the tweak doesn't pass, the gift stays as it was.
 */
export function isLive(gift: GiftRecord | null, now: Date): gift is GiftRecord {
  return gift !== null && gift.preview !== null && gift.state !== "taken_down" && gift.takenDownAt === null && now < RETENTION_END;
}

/** Whether the request comes from the gift's checked preview, so a tweak's unchecked preview never opens it. */
function fromCheckedPreview(req: Request, gift: GiftRecord): boolean {
  const origin = req.headers.get("origin");
  return origin !== null && gift.preview !== null && `${origin}/` === gift.preview;
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  return origin && TEMPLATE_ORIGIN.test(origin) ? { "access-control-allow-origin": origin, vary: "Origin" } : { vary: "Origin" };
}

/** GET /api/gifts/{id}/live: the template's question. 200 { live: true, photos } or 404. */
export async function giftLive(req: Request, deps: Deps, giftId: string): Promise<Response> {
  const cors = corsHeaders(req);
  try {
    const gift = isGiftId(giftId) ? await readGift(deps.gifts, giftId) : null;
    if (!isLive(gift, deps.now) || !fromCheckedPreview(req, gift)) return json(404, { live: false }, cors);
    return json(200, { live: true, photos: await photoCount(deps, giftId) }, cors);
  } catch (err) {
    console.error(`live: ${err instanceof Error ? err.message : "failed"}`);
    return json(500, { live: false }, cors);
  }
}

/**
 * GET /api/gifts/{id}/photos/{n}?w= sends the template's <img> to the Image CDN, which resizes
 * GET /api/gifts/{id}/photos/{n}/original. Both answer 404 unless the gift is live.
 */
export async function giftPhoto(req: Request, deps: Deps, giftId: string, nText: string, original: boolean): Promise<Response> {
  const cors = corsHeaders(req);
  try {
    const n = slot(nText);
    const gift = isGiftId(giftId) ? await readGift(deps.gifts, giftId) : null;
    if (n === null || !isLive(gift, deps.now) || n > (await photoCount(deps, giftId))) return json(404, { live: false }, cors);
    if (original) {
      const photo = await deps.photos.get(photoKey(giftId, n));
      return photo ? photoResponse(photo.bytes, cors) : json(404, { live: false }, cors);
    }
    const asked = Number.parseInt(new URL(req.url).searchParams.get("w") ?? "", 10);
    const width = Number.isFinite(asked) && asked > 0 ? Math.min(asked, MAX_PHOTO_WIDTH) : MAX_PHOTO_WIDTH;
    const source = `/api/gifts/${giftId}/photos/${n}/original`;
    const location = `/.netlify/images?url=${encodeURIComponent(source)}&w=${width}`;
    return new Response(null, { status: 302, headers: { location, "cache-control": "no-store", "x-robots-tag": "noindex", ...cors } });
  } catch (err) {
    console.error(`photo: ${err instanceof Error ? err.message : "failed"}`);
    return json(500, { live: false }, cors);
  }
}
