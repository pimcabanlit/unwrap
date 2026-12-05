// GET /api/workshop, the home page's workshop sign (netlify/lib/workshop.mts): every figure from real state,
// read-only, and a stale place in line counted out but never deleted (only the status route gives its claims back).

import { test } from "node:test";
import assert from "node:assert/strict";
import { countInLine, joinQueue, startResting, QUEUE_STALE_MINUTES } from "../../netlify/lib/caps.mts";
import { workshopSign, type SignDeps } from "../../netlify/lib/workshop.mts";
import { MemoryJsonStore, MemoryListStore } from "./support/memory-stores.mts";

const NOW = new Date("2026-12-05T09:30:00.000Z");
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

function sign(overrides: Partial<SignDeps> = {}): SignDeps {
  return { caps: new MemoryJsonStore(), queue: new MemoryListStore(), now: NOW, open: true, ...overrides };
}

async function read(deps: SignDeps) {
  const res = await workshopSign(deps);
  assert.equal(res.headers.get("cache-control"), "no-store");
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

test("the sign says the bench opens soon until a start could run, and then nothing else", async () => {
  const deps = sign({ open: false });
  await startResting(deps.caps, NOW, "ai_credit_limit_reached");
  await joinQueue(deps.queue, "4c0a1b2c-3d4e-4f50-8a1b-2c3d4e5f6a7b", NOW, 10);
  assert.deepEqual(await read(deps), { status: 200, body: { open: false, resting: false, inLine: 0 } });
});

test("the sign counts the gifts in line and says when the elves are resting, from the real queue and pause", async () => {
  const deps = sign();
  assert.deepEqual((await read(deps)).body, { open: true, resting: false, inLine: 0 });
  await joinQueue(deps.queue, "4c0a1b2c-3d4e-4f50-8a1b-2c3d4e5f6a7b", NOW, 10);
  await joinQueue(deps.queue, "5d1b2c3d-4e5f-4a61-9b2c-3d4e5f6a7b8c", later(1), 10);
  assert.deepEqual((await read({ ...deps, now: later(2) })).body, { open: true, resting: false, inLine: 2 });
  await startResting(deps.caps, later(2), "ai_credit_limit_reached");
  assert.deepEqual((await read({ ...deps, now: later(3) })).body, { open: true, resting: true, inLine: 2 });
  assert.equal((await read({ ...deps, now: later(13) })).body.resting, false, "the pause ends after 10 minutes");
});

test("a place in line whose page has been closed for 30 minutes isn't counted, and the sign deletes nothing", async () => {
  const queue = new MemoryListStore();
  await joinQueue(queue, "4c0a1b2c-3d4e-4f50-8a1b-2c3d4e5f6a7b", NOW, 10, ["visitor/c-x/2026-12-05/gift-1"]);
  await joinQueue(queue, "5d1b2c3d-4e5f-4a61-9b2c-3d4e5f6a7b8c", later(20), 10);
  assert.equal(await countInLine(queue, later(QUEUE_STALE_MINUTES + 1)), 1);
  assert.equal(queue.data.size, 2, "the stale entry stays for the status route, which gives its claims back");
  queue.data.set("broken", "{}");
  assert.equal(await countInLine(queue, later(21)), 2, "an entry that can't be read isn't counted");
});
