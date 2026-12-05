// The interview's server side on in-memory stores: drafts, the edit cookie, the draft cap, photos (size,
// type, metadata, order), and the template's two routes. Held to docs/data-dictionary.md's validation
// rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDraft, deleteDraft, deletePhoto, getDraftPhoto, giftLive, giftPhoto, putPhoto, readDraft, updateDraft, TEMPLATE_ORIGIN,
} from "../../netlify/lib/drafts.mts";
import { stripJpeg } from "../../netlify/lib/jpeg.mts";
import { ipKey, RETENTION_END, sha256Hex } from "../../netlify/lib/keys.mts";
import { readGift, writeGift } from "../../netlify/lib/gift-record.mts";
import { fakeJpeg, memoryDeps } from "./support/memory-stores.mts";

const SITE = "https://unwrap-pim.netlify.app";
const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64");
const lola = {
  recipientName: "Lola Ising", giverName: "Mara", relationship: "lola",
  insideJoke: "Every Christmas she burns the rice cake and says it's the smoky kind on purpose.",
  place: "Her kitchen in Malolos", songTitle: "Silent Night", feel: "funny",
  message: "Salamat, La, for every smoky rice cake.",
};

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${SITE}/api/gifts`, {
    method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", origin: SITE, ...headers },
  });
}

/** Make a draft; returns its ID and the cookie header that edits it. */
async function makeDraft(deps: ReturnType<typeof memoryDeps>) {
  const res = await createDraft(post(lola), deps);
  assert.equal(res.status, 201);
  const { giftId } = (await res.json()) as { giftId: string };
  const cookies = deps.jar.set.splice(0);
  const edit = cookies.find((c) => c.name === `unwrap_edit_${giftId}`)!;
  return { giftId, cookie: `${edit.name}=${edit.value}`, cookies };
}

function req(method: string, path: string, cookie: string, body?: BodyInit, headers: Record<string, string> = {}): Request {
  return new Request(`${SITE}${path}`, { method, body, headers: { cookie, origin: SITE, ...headers } });
}

test("a filled interview saves a draft: answers in `answers`, a draft record in `gifts`, the edit cookie set", async () => {
  const deps = memoryDeps();
  const { giftId, cookie, cookies } = await makeDraft(deps);
  assert.match(giftId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(await deps.answers.get(giftId, { type: "json" }), lola);
  const gift = await readGift(deps.gifts, giftId);
  assert.equal(gift?.state, "draft");
  assert.equal(gift?.editKeyHash, sha256Hex(cookie.split("=")[1]!));
  assert.equal(gift?.visitorKeys[0], ipKey(deps.hashKey!, deps.ip));
  assert.match(gift!.visitorKeys[1], /^c-[A-Za-z0-9_-]{22}$/);
  assert.equal(cookies.length, 2);
  for (const c of cookies) {
    assert.equal(c.path, "/api");
    assert.equal(c.expires.toISOString(), "2027-01-30T16:00:00.000Z");
    assert.equal(c.httpOnly, true);
    assert.equal(c.secure, true);
  }
  assert.equal(cookies.find((c) => c.name === `unwrap_edit_${giftId}`)?.sameSite, "Strict");
  assert.match(cookies.find((c) => c.name === "unwrap_visitor")!.value, /^c-[A-Za-z0-9_-]{22}$/);
  // A visitor who already has the cookie keeps it.
  const again = await createDraft(post(lola, { cookie: `unwrap_visitor=${cookies.find((c) => c.name === "unwrap_visitor")!.value}` }), deps);
  assert.equal(again.status, 201);
  assert.deepEqual(deps.jar.set.map((c) => c.name).filter((n) => n === "unwrap_visitor"), []);
  // The record holds no answers, names or cookie values.
  const raw = deps.gifts.data.get(giftId)!;
  for (const secret of ["Lola", "Mara", cookie.split("=")[1]!, deps.ip]) assert.ok(!raw.includes(secret), secret);
});

test("the review step reads the draft back, and only with the edit cookie", async () => {
  const deps = memoryDeps();
  const { giftId, cookie } = await makeDraft(deps);
  const ok = await readDraft(req("GET", `/api/gifts/${giftId}/draft`, cookie), deps, giftId);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.deepEqual(await ok.json(), { giftId, state: "draft", answers: lola, photos: [] });
  assert.equal((await readDraft(req("GET", "/", ""), deps, giftId)).status, 403);
  assert.equal((await readDraft(req("GET", "/", `unwrap_edit_${giftId}=wrong`), deps, giftId)).status, 403);
  assert.equal((await readDraft(req("GET", "/", cookie), deps, crypto.randomUUID())).status, 404);
  assert.equal((await readDraft(req("GET", "/", cookie), deps, "../gifts")).status, 404);
});

test("an answer over its cap, a missing one or a list answer off the list is refused with its field", async () => {
  const deps = memoryDeps();
  for (const [field, value, reason] of [
    ["insideJoke", "x".repeat(301), "That's over 300 characters."],
    ["recipientName", "   ", "Tala needs this one."],
    ["feel", "spooky", "Pick one of the four."],
    ["relationship", "x".repeat(31), "That's over 30 characters."],
  ] as const) {
    const res = await createDraft(post({ ...lola, [field]: value }), deps);
    assert.equal(res.status, 400, field);
    const body = (await res.json()) as { error: { code: string; field: string; message: string } };
    assert.equal(body.error.code, "bad_answer");
    assert.equal(body.error.field, field);
    assert.equal(body.error.message, reason);
  }
  assert.equal(deps.gifts.data.size, 0);
  const big = await createDraft(post({ ...lola, message: "x".repeat(9000) }), deps);
  assert.equal(big.status, 413);
  const text = await createDraft(new Request(`${SITE}/api/gifts`, { method: "POST", body: "hi", headers: { "content-type": "text/plain" } }), deps);
  assert.equal(text.status, 415);
});

test("a draft can't be made from another site, or before UNWRAP_HASH_KEY is set", async () => {
  const deps = memoryDeps();
  assert.equal((await createDraft(post(lola, { origin: "https://evil.example" }), deps)).status, 403);
  assert.equal((await createDraft(post(lola, { "sec-fetch-site": "cross-site", origin: "" }), deps)).status, 403);
  const unset = await createDraft(post(lola), memoryDeps({ hashKey: undefined }));
  assert.equal(unset.status, 503);
  assert.equal(((await unset.json()) as { error: { code: string } }).error.code, "not_ready");
});

test("one IP key gets at most CAP_DRAFTS_PER_VISITOR_PER_DAY drafts a day, then a plain refusal", async () => {
  const deps = memoryDeps({ draftsPerDay: 2 });
  assert.equal((await createDraft(post(lola), deps)).status, 201);
  assert.equal((await createDraft(post(lola), deps)).status, 201);
  const third = await createDraft(post(lola), deps);
  assert.equal(third.status, 429);
  assert.equal(((await third.json()) as { error: { code: string } }).error.code, "draft_cap");
  const date = deps.now.toISOString().slice(0, 10);
  assert.ok(deps.caps.data.has(`visitor/${ipKey(deps.hashKey!, deps.ip)}/${date}/draft-2`));
  // Another IP, or tomorrow, has room again.
  assert.equal((await createDraft(post(lola), { ...deps, ip: "198.51.100.2" })).status, 201);
  assert.equal((await createDraft(post(lola), { ...deps, now: new Date("2026-12-06T00:00:01Z") })).status, 201);
});

test("the giver can change the answers while it's a draft, and only then", async () => {
  const deps = memoryDeps();
  const { giftId, cookie } = await makeDraft(deps);
  const put = (body: unknown, c = cookie) =>
    updateDraft(req("PUT", `/api/gifts/${giftId}/draft`, c, JSON.stringify(body), { "content-type": "application/json" }), deps, giftId);
  assert.equal((await put({ ...lola, place: "Malolos plaza" })).status, 200);
  assert.equal(((await deps.answers.get(giftId, { type: "json" })) as typeof lola).place, "Malolos plaza");
  assert.equal((await put({ ...lola, feel: "" })).status, 400);
  assert.equal((await put(lola, "")).status, 403);
  const gift = (await readGift(deps.gifts, giftId))!;
  await writeGift(deps.gifts, { ...gift, state: "building" });
  assert.equal((await put(lola)).status, 409);
});

test("deleting a draft removes its answers and photos and leaves a taken-down record", async () => {
  const deps = memoryDeps();
  const { giftId, cookie } = await makeDraft(deps);
  await putPhoto(req("POST", "/", cookie, b64(fakeJpeg(800, 600))), deps, giftId, "1");
  const res = await deleteDraft(req("DELETE", `/api/gifts/${giftId}/draft`, cookie), deps, giftId);
  assert.equal(res.status, 200);
  assert.deepEqual(deps.jar.deleted, [`unwrap_edit_${giftId}`]);
  assert.equal(await deps.answers.get(giftId, { type: "json" }), null);
  assert.deepEqual(await deps.photos.keys(`${giftId}/`), []);
  const gift = await readGift(deps.gifts, giftId);
  assert.equal(gift?.state, "taken_down");
  assert.equal(gift?.takenDownAt, deps.now.toISOString());
  assert.equal((await readDraft(req("GET", "/", cookie), deps, giftId)).status, 404);
});

test("photos: JPEG only, at most 4 MB and 1,600 px, three a gift, in order, with readable refusals", async () => {
  const deps = memoryDeps();
  const { giftId, cookie } = await makeDraft(deps);
  const upload = (n: string, body: Uint8Array, c = cookie) => putPhoto(req("POST", `/api/photos/${giftId}/${n}`, c, b64(body)), deps, giftId, n);
  const message = async (r: Response) => ((await r.json()) as { error: { message: string } }).error.message;

  const tooBig = await upload("1", new Uint8Array(4 * 1024 * 1024 + 1));
  assert.equal(tooBig.status, 400);
  assert.equal(await message(tooBig), "That photo is too big.");
  const renamed = await upload("1", new TextEncoder().encode("%PDF-1.7 not a photo"));
  assert.equal(await message(renamed), "That file isn't a photo.");
  const png = await upload("1", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  assert.equal(await message(png), "That file isn't a photo.");
  const garbled = await putPhoto(req("POST", "/", cookie, "not base64!"), deps, giftId, "1");
  assert.equal(await message(garbled), "That file isn't a photo.");
  const exactly = await upload("1", new Uint8Array(4 * 1024 * 1024));
  assert.equal(await message(exactly), "That file isn't a photo.", "4 MB itself is allowed, then refused for not being a JPEG");
  const huge = await upload("1", fakeJpeg(4000, 3000));
  assert.equal(await message(huge), "That photo is too big.");
  assert.equal((await upload("2", fakeJpeg(800, 600))).status, 400, "slot 2 before slot 1");
  assert.equal((await upload("1", fakeJpeg(800, 600), "")).status, 403);

  for (const n of ["1", "2", "3"]) assert.equal((await upload(n, fakeJpeg(1600, 900 + Number(n)))).status, 201, n);
  assert.equal((await upload("4", fakeJpeg(800, 600))).status, 400);
  const stored = (await deps.photos.get(`${giftId}/2`))!;
  assert.deepEqual(stored.metadata, { contentType: "image/jpeg", width: 1600, height: 902, uploadedAt: deps.now.toISOString() });

  // Removing photo 1 moves 2 and 3 up.
  const del = await deletePhoto(req("DELETE", "/", cookie), deps, giftId, "1");
  assert.deepEqual(((await del.json()) as { photos: unknown[] }).photos, [{ n: 1, width: 1600, height: 902 }, { n: 2, width: 1600, height: 903 }]);
  assert.deepEqual((await deps.photos.keys(`${giftId}/`)).sort(), [`${giftId}/1`, `${giftId}/2`]);

  const own = await getDraftPhoto(req("GET", "/", cookie), deps, giftId, "1");
  assert.equal(own.status, 200);
  assert.equal(own.headers.get("content-type"), "image/jpeg");
  assert.equal(own.headers.get("cache-control"), "no-store");
  assert.equal((await getDraftPhoto(req("GET", "/", ""), deps, giftId, "1")).status, 403);
});

test("a stored photo has no EXIF, XMP or comments, but keeps its colour profile and image data", () => {
  const original = fakeJpeg(800, 600, { exif: true, icc: true });
  const out = stripJpeg(original)!;
  assert.equal(out.width, 800);
  assert.equal(out.height, 600);
  const text = new TextDecoder("latin1").decode(out.bytes);
  assert.ok(!text.includes("GPS"));
  assert.ok(!text.includes("Exif"));
  assert.ok(!text.includes("taken at home"));
  assert.ok(text.includes("JFIF"));
  assert.ok(text.includes("ICC_PROFILE"));
  assert.deepEqual([...out.bytes.slice(-8)], [0x12, 0x34, 0x56, 0xff, 0x00, 0x78, 0xff, 0xd9]);
  assert.equal(stripJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xd9])), null);
  // A progressive photo's metadata between scans, and a second image after the end, are dropped too.
  const exif = [0xff, 0xe1, 0x00, 0x0a, ...[..."Exif GPS"].map((c) => c.charCodeAt(0))];
  const scan2 = [0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 63, 0, 0x9a, 0xbc];
  const tail = [0xff, 0xd8, ...exif, 0xff, 0xd9];
  const progressive = new Uint8Array([...original.slice(0, -2), ...exif, ...scan2, 0xff, 0xd9, ...tail]);
  const p = stripJpeg(progressive)!;
  const pText = new TextDecoder("latin1").decode(p.bytes);
  assert.ok(!pText.includes("GPS"));
  assert.deepEqual([...p.bytes.slice(-4)], [0x9a, 0xbc, 0xff, 0xd9]);
  assert.equal(stripJpeg(original.slice(0, 40)), null, "cut off before the image data");
});

test("the template's routes: 404 until a preview passed the check, then live from that preview only; never after takedown or retention", async () => {
  const deps = memoryDeps();
  const { giftId, cookie } = await makeDraft(deps);
  await putPhoto(req("POST", "/", cookie, b64(fakeJpeg(800, 600))), deps, giftId, "1");
  const template = "https://agent-6932abc--unwrap-gifts-pim.netlify.app";
  const ask = (d = deps) => giftLive(new Request(`${SITE}/api/gifts/${giftId}/live`, { headers: { origin: template } }), d, giftId);

  const draft = await ask();
  assert.equal(draft.status, 404);
  assert.equal(draft.headers.get("access-control-allow-origin"), template);
  assert.equal(draft.headers.get("cache-control"), "no-store");

  const gift = (await readGift(deps.gifts, giftId))!;
  await writeGift(deps.gifts, { ...gift, state: "ready" });
  assert.equal((await ask()).status, 404, "ready with no checked preview");
  await writeGift(deps.gifts, { ...gift, state: "ready", preview: `${template}/` });
  const live = await ask();
  assert.equal(live.status, 200);
  assert.deepEqual(await live.json(), { live: true, photos: 1 });
  const from = (origin: string | null) => giftLive(new Request(`${SITE}/api/gifts/${giftId}/live`, { headers: origin ? { origin } : {} }), deps, giftId);
  assert.equal((await from("https://6932f0c1d2e3--unwrap-gifts-pim.netlify.app")).status, 404, "a tweak's unchecked preview never opens the gift");
  assert.equal((await from(null)).status, 404, "only the template's page asks");
  await writeGift(deps.gifts, { ...gift, state: "building", preview: `${template}/` });
  assert.equal((await ask()).status, 200, "the checked preview keeps working while a tweak runs");
  assert.equal((await ask({ ...deps, now: RETENTION_END })).status, 404);

  const photo = await giftPhoto(new Request(`${SITE}/api/gifts/${giftId}/photos/1?w=5000`), deps, giftId, "1", false);
  assert.equal(photo.status, 302);
  assert.equal(photo.headers.get("location"), `/.netlify/images?url=${encodeURIComponent(`/api/gifts/${giftId}/photos/1/original`)}&w=1200`);
  const small = await giftPhoto(new Request(`${SITE}/api/gifts/${giftId}/photos/1?w=480`), deps, giftId, "1", false);
  assert.match(small.headers.get("location")!, /&w=480$/);
  const original = await giftPhoto(new Request(`${SITE}/api/gifts/${giftId}/photos/1/original`), deps, giftId, "1", true);
  assert.equal(original.status, 200);
  assert.equal(original.headers.get("content-type"), "image/jpeg");
  assert.equal((await giftPhoto(new Request(`${SITE}/`), deps, giftId, "2", true)).status, 404);

  await writeGift(deps.gifts, { ...gift, state: "taken_down", preview: `${template}/`, takenDownAt: deps.now.toISOString() });
  assert.equal((await ask()).status, 404);
  assert.equal((await giftPhoto(new Request(`${SITE}/`), deps, giftId, "1", true)).status, 404);
  assert.equal((await giftPhoto(new Request(`${SITE}/`), deps, giftId, "1", false)).status, 404);
});

test("CORS answers only the template's own origins", async () => {
  for (const ok of ["https://unwrap-gifts-pim.netlify.app", "https://agent-1a2b--unwrap-gifts-pim.netlify.app", "https://6932f0c1d2e3--unwrap-gifts-pim.netlify.app"]) {
    assert.ok(TEMPLATE_ORIGIN.test(ok), ok);
  }
  for (const bad of ["https://unwrap-gifts-pim.netlify.app.evil.com", "http://unwrap-gifts-pim.netlify.app", "https://evil--unwrap-gifts-pim.netlify.app/", "https://x.unwrap-gifts-pim.netlify.app", "https://unwrap-pim.netlify.app"]) {
    assert.ok(!TEMPLATE_ORIGIN.test(bad), bad);
  }
  const deps = memoryDeps();
  const res = await giftLive(new Request(`${SITE}/`, { headers: { origin: "https://evil.example" } }), deps, crypto.randomUUID());
  assert.equal(res.headers.get("access-control-allow-origin"), null);
});
