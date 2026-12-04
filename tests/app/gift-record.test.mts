// The gifts store's names and the gift record, held to docs/data-dictionary.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STORES, storeName, storeSuffix } from "../../netlify/lib/stores.mts";
import { GIFT_STATES, giftRecordProblem, newGiftRecord, readGift, writeGift, type GiftRecord, type JsonStore } from "../../netlify/lib/gift-record.mts";

const dictionary = readFileSync(new URL("../../docs/data-dictionary.md", import.meta.url), "utf8");
const section = (heading: string): string => {
  const start = dictionary.indexOf(`${heading}\n`);
  assert.ok(start >= 0, `data dictionary has ${heading}`);
  const next = dictionary.indexOf("\n#", start + heading.length);
  return dictionary.slice(start, next < 0 ? undefined : next);
};
const firstColumn = (md: string): string[] =>
  md.split("\n").filter((l) => l.startsWith("| `")).map((l) => (l.match(/^\| `([^`]+)`/) ?? [])[1] ?? "");

test("store names carry the deploy context, so previews never touch production's gifts", () => {
  assert.equal(storeName("gifts", "production"), "gifts-production");
  for (const ctx of ["deploy-preview", "branch-deploy", "dev", undefined]) assert.equal(storeName("gifts", ctx), "gifts-preview");
  assert.equal(storeSuffix("Production"), "preview");
});

test("the stores are the data dictionary's stores", () => {
  const listed = [...new Set(firstColumn(section("## Stores and keys")))];
  assert.deepEqual([...STORES].sort(), listed.sort());
});

test("the gift states and the record's fields are the data dictionary's", () => {
  assert.deepEqual([...GIFT_STATES], firstColumn(section("### Gift states")));
  const fields = firstColumn(section("## The gift record")).flatMap((f) => f.split("`, `"));
  const record = sample();
  const documented = section("## The gift record").split("\n").filter((l) => l.startsWith("| `")).flatMap((l) => [...l.split("|")[1]!.matchAll(/`([^`]+)`/g)].map((m) => m[1]!));
  assert.deepEqual(Object.keys(record).sort(), [...new Set(documented)].sort());
  assert.ok(fields.length > 0);
});

const editKeyHash = "a".repeat(64);
const visitorKeys: [string, string] = [`ip-${"0".repeat(32)}`, "c-abcdefghijklmnop"];
const sample = (): GiftRecord =>
  newGiftRecord({ id: crypto.randomUUID(), editKeyHash, visitorKeys, now: new Date("2026-12-05T09:30:00.000Z") });

test("a new gift is a draft with nothing started", () => {
  const g = sample();
  assert.equal(g.state, "draft");
  assert.equal(g.version, 1);
  assert.equal(g.createdAt, "2026-12-05T09:30:00.000Z");
  assert.equal(g.runId, null);
  assert.deepEqual(g.sessions, []);
  assert.equal(giftRecordProblem(g), null);
});

test("a malformed record is refused, and the reason never echoes its contents", () => {
  const bad: Array<[string, (g: Record<string, unknown>) => void]> = [
    ["bad id", (g) => { g.id = "1"; }],
    ["bad state", (g) => { g.state = "done"; }],
    ["bad editKeyHash", (g) => { g.editKeyHash = "secret-cookie-value"; }],
    ["bad visitorKeys", (g) => { g.visitorKeys = ["ip-1.2.3.4", "c-x"]; }],
    ["bad wrap", (g) => { g.wrap = { paper: "foil", ribbon: "gold" }; }],
    ["bad palette", (g) => { g.palette = "neon"; }],
    ["bad times", (g) => { g.updatedAt = "yesterday"; }],
    ["unknown version", (g) => { g.version = 2; }],
  ];
  for (const [reason, spoil] of bad) {
    const g = { ...sample() } as Record<string, unknown>;
    spoil(g);
    assert.equal(giftRecordProblem(g), reason);
  }
  assert.equal(giftRecordProblem(null), "not an object");
  assert.throws(() => newGiftRecord({ id: "nope", editKeyHash, visitorKeys, now: new Date() }), /bad id/);
});

function memoryStore(): JsonStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    async get(key) { return data.has(key) ? structuredClone(data.get(key)) : null; },
    async setJSON(key, value, options) {
      if (options?.onlyIfNew && data.has(key)) return { modified: false };
      data.set(key, structuredClone(value));
      return { modified: true };
    },
  };
}

test("a gift is written once as new, read back, and never read by a key that isn't a gift ID", async () => {
  const store = memoryStore();
  const g = sample();
  assert.equal(await writeGift(store, g, { create: true }), true);
  assert.equal(await writeGift(store, g, { create: true }), false, "create never overwrites");
  assert.deepEqual(await readGift(store, g.id), g);
  assert.equal(await readGift(store, crypto.randomUUID()), null);
  store.data.set("../etc", g);
  assert.equal(await readGift(store, "../etc"), null);
  store.data.set(g.id, { ...g, state: "nope" });
  await assert.rejects(readGift(store, g.id), /malformed: bad state/);
  await assert.rejects(writeGift(store, { ...g, state: "nope" as GiftRecord["state"] }), /Refusing to write/);
});
