// The app's pure pieces: the countdown, the routes, the skyline and the behind-the-scenes notes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countdownAt, NOCHE_BUENA_MS, pad2 } from "../../src/lib/countdown.ts";
import { GIFT_ID, LINK_TOKEN, matchRoute, titleFor, type Route } from "../../src/lib/routes.ts";
import { buildSkyline } from "../../src/lib/skyline.ts";
import { NOTES } from "../../src/lib/notes.ts";

test("Noche Buena is midnight on Dec 25, 2026 in Manila (UTC+8)", () => {
  assert.equal(new Date(NOCHE_BUENA_MS).toISOString(), "2026-12-24T16:00:00.000Z");
});

test("the countdown counts days, hours, minutes and seconds, whatever the visitor's zone", () => {
  // Dec 4, 2026, 23:30:15 UTC is Dec 5, 07:30:15 in Manila: 19 days, 16:29:45 to go.
  assert.deepEqual(countdownAt(Date.parse("2026-12-04T23:30:15Z")), { mode: "counting", days: 19, hours: 16, minutes: 29, seconds: 45 });
  assert.deepEqual(countdownAt(NOCHE_BUENA_MS - 1000), { mode: "counting", days: 0, hours: 0, minutes: 0, seconds: 1 });
});

test("from midnight on Dec 25 in Manila it reads Maligayang Pasko", () => {
  assert.deepEqual(countdownAt(NOCHE_BUENA_MS), { mode: "pasko" });
  assert.deepEqual(countdownAt(Date.parse("2026-12-31T12:00:00Z")), { mode: "pasko" });
  assert.deepEqual(countdownAt(Number.NaN), { mode: "pasko" });
  assert.equal(pad2(7), "07");
});

test("each page has its path, and anything else is not found", () => {
  const id = "3b1f6c1e-8d2a-4f5b-9c3d-2e1a0b9c8d7e";
  const token = "A".repeat(43);
  const cases: Array<[string, Route]> = [
    ["/", { name: "home" }],
    ["/make", { name: "make" }],
    ["/make/", { name: "make" }],
    ["/workshop", { name: "workshop", giftId: null }],
    [`/workshop/${id}`, { name: "workshop", giftId: id }],
    [`/g/${token}`, { name: "reveal", token }],
    ["/workshop/not-a-gift", { name: "notFound" }],
    ["/workshop/replay", { name: "replay" }],
    ["/workshop/replay/", { name: "replay" }],
    ["/g/short", { name: "notFound" }],
    [`/g/${token}/x`, { name: "notFound" }],
    ["/api/health", { name: "notFound" }],
    ["/elsewhere", { name: "notFound" }],
  ];
  for (const [path, route] of cases) assert.deepEqual(matchRoute(path), route, path);
  assert.ok(GIFT_ID.test(crypto.randomUUID()));
  assert.ok(LINK_TOKEN.test(Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url")));
});

test("every page has a title and a behind-the-scenes note", () => {
  for (const name of ["home", "make", "workshop", "replay", "reveal", "notFound"] as const) {
    const route = matchRoute({ home: "/", make: "/make", workshop: "/workshop", replay: "/workshop/replay", reveal: `/g/${"b".repeat(43)}`, notFound: "/x" }[name]);
    assert.equal(route.name, name);
    assert.ok(titleFor(route).length > 0);
    const note = NOTES[name];
    assert.ok(note.title && note.what && note.behind.length > 0 && note.primitives.length > 0, name);
  }
});

test("the skyline is the same street on every visit, inside its frame", () => {
  const a = buildSkyline();
  assert.deepEqual(buildSkyline(), a);
  assert.ok(a.houses.length >= 6);
  for (const h of a.houses) {
    assert.ok(h.x + h.w <= a.tower.x - 20 || h.x >= a.tower.x + a.tower.width + 20, "a house overlaps the bell tower");
    assert.ok(h.y > 60 && h.y + h.h === 280);
  }
  assert.ok(a.panes.some((p) => p.parol) && a.panes.some((p) => !p.lit));
});
