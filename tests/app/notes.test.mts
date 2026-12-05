// Thank-you notes (netlify/lib/notes.mts; docs/build-plan.md, Phase 5, task 4), against in-memory
// stores: a note sent with a link's token appears on that gift's page for its giver and nowhere else.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createDraft, type Deps } from "../../netlify/lib/drafts.mts";
import { readGift, writeGift } from "../../netlify/lib/gift-record.mts";
import { LINK_MESSAGES, makeLink, takeDown, type LinkDeps } from "../../netlify/lib/links.mts";
import { NOTE_MESSAGES, readNote, sendNote } from "../../netlify/lib/notes.mts";
import { KIND_MESSAGE } from "../../shared/content-check.ts";
import { cleanNote, NOTE_MAX } from "../../shared/note.ts";
import { MemoryJsonStore, memoryDeps } from "./support/memory-stores.mts";

const SITE = "https://unwrap-pim.netlify.app";
const PREVIEW = "https://6b13d2e4f5a6b7c8d9e0f1a1--unwrap-gifts-pim.netlify.app/";
const lola = {
  recipientName: "Lola Ising", giverName: "Mara", relationship: "lola",
  insideJoke: "Every Christmas she burns the rice cake and says it's the smoky kind on purpose.",
  place: "", songTitle: "", feel: "funny", message: "",
};
const NOTE = "Salamat, apo! I laughed so hard at the rice cake. Come home soon.";

type World = ReturnType<typeof memoryDeps> & { links: MemoryJsonStore; notes: MemoryJsonStore; link: LinkDeps };

function world(sampleTokens: string[] = []): World {
  const base = memoryDeps();
  const links = new MemoryJsonStore();
  const notes = new MemoryJsonStore();
  const link: LinkDeps = { gifts: base.gifts, answers: base.answers, photos: base.photos, links, caps: base.caps, notes, now: base.now, runner: null, sampleTokens };
  return Object.assign(base, { links, notes, link });
}

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${SITE}${path}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", origin: SITE, ...headers } });

/** A ready gift, wrapped: its ID, the giver's edit cookie and the link's token. */
async function wrappedGift(w: World) {
  const res = await createDraft(post("/api/gifts", lola), w as Deps);
  const { giftId } = (await res.json()) as { giftId: string };
  const edit = w.jar.set.splice(0).find((c) => c.name === `unwrap_edit_${giftId}`)!;
  const cookie = `${edit.name}=${edit.value}`;
  const gift = (await readGift(w.gifts, giftId))!;
  await writeGift(w.gifts, { ...gift, state: "ready", runId: "6b13a0c1d2e3f4a5b6c7d8e9", palette: "noche-buena", preview: PREVIEW });
  const made = await makeLink(post(`/api/gifts/${giftId}/link`, { paper: "parol", ribbon: "gold" }, { cookie }), w.link, giftId);
  const { link } = (await made.json()) as { link: string };
  return { giftId, cookie, token: link.replace(/^\/g\//, "") };
}

async function send(w: World, token: unknown, note: unknown, headers: Record<string, string> = {}) {
  const res = await sendNote(post("/api/reveal/note", { token, note }, headers), w.link);
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

async function read(w: World, giftId: string, cookie?: string) {
  const res = await readNote(new Request(`${SITE}/api/gifts/${giftId}/note`, { headers: cookie ? { cookie } : {} }), w.link, giftId);
  return { status: res.status, body: (await res.json()) as Record<string, any>, headers: res.headers };
}

test("a note sent with a gift's link appears on that gift's page for its giver, and nowhere else", async () => {
  const w = world();
  const a = await wrappedGift(w);
  const b = await wrappedGift(w);
  assert.deepEqual(await read(w, a.giftId, a.cookie).then((r) => r.body), { note: null }, "no note yet");

  assert.deepEqual(await send(w, a.token, NOTE), { status: 201, body: { sent: true } });
  const mine = await read(w, a.giftId, a.cookie);
  assert.equal(mine.status, 200);
  assert.deepEqual(mine.body, { note: { text: NOTE, at: w.link.now.toISOString() } });
  assert.equal(mine.headers.get("cache-control"), "no-store");

  // Not on another gift's page, not for another browser, not with no cookie.
  assert.deepEqual((await read(w, b.giftId, b.cookie)).body, { note: null });
  assert.deepEqual(await read(w, a.giftId, b.cookie).then((r) => [r.status, r.body.error.code]), [403, "not_yours"]);
  assert.deepEqual(await read(w, a.giftId).then((r) => [r.status, r.body.error.code]), [403, "not_yours"]);
  assert.deepEqual(await read(w, "not-a-gift", a.cookie).then((r) => r.status), 404);

  // Stored by gift ID alone: no token, no name, nothing but the words and the time.
  assert.deepEqual([...w.notes.data.keys()], [a.giftId]);
  assert.ok(!JSON.stringify([...w.notes.data.values()]).includes(a.token));
});

test("one note a gift: a second replaces the first", async () => {
  const w = world();
  const a = await wrappedGift(w);
  await send(w, a.token, "First try.");
  w.link.now = new Date("2026-12-05T10:00:00.000Z");
  await send(w, a.token, "Salamat po!");
  assert.deepEqual((await read(w, a.giftId, a.cookie)).body, { note: { text: "Salamat po!", at: "2026-12-05T10:00:00.000Z" } });
  assert.equal(w.notes.data.size, 1);
});

test("a note is refused with a wrong token, on a sample, on a taken-down gift, over 500 characters and with a blocked word", async () => {
  const w = world();
  const a = await wrappedGift(w);
  const GONE = { status: 404, body: { live: false, message: LINK_MESSAGES.gone } };

  assert.deepEqual(await send(w, "x".repeat(43), NOTE), GONE, "a wrong token");
  assert.deepEqual(await send(w, "short", NOTE), GONE, "a malformed token");
  assert.deepEqual(await send(w, undefined, NOTE), GONE, "no token");

  assert.deepEqual(await send(w, a.token, "x".repeat(NOTE_MAX + 1)), { status: 400, body: { error: { code: "bad_note", message: NOTE_MESSAGES.long } } });
  assert.equal((await send(w, a.token, "🎁".repeat(NOTE_MAX))).status, 201, "500 characters, counted as people see them");
  assert.deepEqual(await send(w, a.token, " \n\t "), { status: 400, body: { error: { code: "bad_note", message: NOTE_MESSAGES.empty } } });
  assert.deepEqual(await send(w, a.token, 42), { status: 400, body: { error: { code: "bad_note", message: NOTE_MESSAGES.empty } } });
  assert.deepEqual(await send(w, a.token, "Thanks, you gago"), { status: 400, body: { error: { code: "unkind", message: KIND_MESSAGE } } });
  assert.deepEqual(await send(w, a.token, NOTE, { origin: "https://elsewhere.example" }), { status: 403, body: { error: { code: "cross_site", message: "That has to come from Unwrap's own page." } } });

  // A body far over a note's size is refused before it is read.
  const huge = await sendNote(post("/api/reveal/note", { token: a.token, note: "x".repeat(5000) }), w.link);
  assert.equal(huge.status, 413);

  // On a sample: refused, and no note is kept for anyone.
  const s = world();
  const sample = await wrappedGift(s);
  s.link.sampleTokens = [sample.token];
  assert.deepEqual(await send(s, sample.token, NOTE), { status: 403, body: { error: { code: "sample", message: NOTE_MESSAGES.sample } } });
  assert.equal(s.notes.data.size, 0);

  // A taken-down gift: the link opens nothing, so a note is refused like any unknown link.
  await takeDown(post("/api/reveal/takedown", { token: a.token }), w.link);
  assert.deepEqual(await send(w, a.token, NOTE), GONE);
});

test("a note is refused on a gift that isn't wrapped or is past its retention date", async () => {
  const w = world();
  const a = await wrappedGift(w);
  const gift = (await readGift(w.gifts, a.giftId))!;
  await writeGift(w.gifts, { ...gift, wrap: null });
  assert.equal((await send(w, a.token, NOTE)).status, 404);
  await writeGift(w.gifts, gift);
  w.link.now = new Date("2027-02-01T00:00:00+08:00");
  assert.equal((await send(w, a.token, NOTE)).status, 404);
  assert.equal(w.notes.data.size, 0);
});

test("a takedown deletes the note with the photos and answers", async () => {
  const w = world();
  const a = await wrappedGift(w);
  await send(w, a.token, NOTE);
  assert.equal(w.notes.data.size, 1);
  const res = await takeDown(post("/api/reveal/takedown", { token: a.token }), w.link);
  assert.equal(res.status, 200);
  assert.equal(w.notes.data.size, 0);
  assert.equal(w.answers.data.size, 0);
  assert.equal((await read(w, a.giftId, a.cookie)).status, 404, "the giver's page is gone too");
});

test("a note's words are never logged", async (t) => {
  const w = world();
  const a = await wrappedGift(w);
  const lines: string[] = [];
  t.mock.method(console, "log", (...args: unknown[]) => lines.push(args.join(" ")));
  t.mock.method(console, "error", (...args: unknown[]) => lines.push(args.join(" ")));
  await send(w, a.token, NOTE);
  await send(w, a.token, "Thanks, you gago");
  assert.ok(lines.length > 0);
  for (const line of lines) {
    assert.ok(!line.includes("Salamat") && !line.includes("gago") && !line.includes(a.token), line);
  }
});

test("a note is cleaned as the interview cleans a long answer", () => {
  assert.equal(cleanNote("  Salamat!\r\n\r\n\r\n\tSee you\u0007 soon  "), "Salamat!\n\n See you soon");
  assert.equal(cleanNote(null), "");
});
