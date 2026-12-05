// POST /api/gifts/{id}/start against a fake of the Agent Runners API and in-memory stores: the run
// starts once with the filled prompt, every cap is a claim key (the visitor's gift under both keys, the
// day's runs), the queue, the credit pause, each refusal's gift state and message, and claims given back
// when a start is refused before a run exists. No real run, no token, no credits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { AgentRunners } from "../../netlify/lib/agent-runners.mts";
import { createDraft, type Deps } from "../../netlify/lib/drafts.mts";
import { readGift } from "../../netlify/lib/gift-record.mts";
import { MESSAGES, startGift, type StartDeps } from "../../netlify/lib/start.mts";
import { FIX_PROMPT, GIFT_PROMPT, TWEAK_PROMPT } from "../../prompts/prompts.generated.mts";
import { apiError, FakeAgentRunners, RUN_ID } from "./support/fake-agent-runners.mts";
import { MemoryListStore, memoryDeps } from "./support/memory-stores.mts";

const SITE = "https://unwrap-pim.netlify.app";
const lola = {
  recipientName: "Lola Ising", giverName: "Mara", relationship: "lola",
  insideJoke: "Every Christmas she burns the rice cake and says it's the smoky kind on purpose.",
  place: "Her kitchen in Malolos", songTitle: "Silent Night", feel: "funny",
  message: "Salamat, La, for every smoky rice cake.",
};

type World = ReturnType<typeof memoryDeps> & { fake: FakeAgentRunners; start: StartDeps };

function world(options: { runsPerDay?: number | null; giftsPerVisitor?: number; queueLength?: number; runner?: boolean } = {}): World {
  const base = memoryDeps();
  const fake = new FakeAgentRunners();
  const runner = options.runner === false ? null : new AgentRunners(
    { token: "test-token-not-a-real-one", siteId: "template-site-id", deployId: "template-deploy-id", agent: "claude", model: "claude-haiku-5-5", effort: "low" },
    fake.env(),
  );
  const start: StartDeps = {
    gifts: base.gifts, answers: base.answers, photos: base.photos, caps: base.caps, now: base.now,
    queue: new MemoryListStore(), runner, prompt: GIFT_PROMPT,
    giftsPerVisitor: options.giftsPerVisitor ?? 1,
    runsPerDay: options.runsPerDay === undefined ? 5 : options.runsPerDay,
    queueLength: options.queueLength ?? 10,
    retriesPerGift: 2,
  };
  return Object.assign(base, { fake, start });
}

/** A draft made the way the page makes one, from a visitor at `ip` (a new cookie each time). */
async function draft(w: World, answers: Record<string, string> = lola, ip = "203.0.113.7") {
  const deps: Deps = { ...w, ip };
  const res = await createDraft(new Request(`${SITE}/api/gifts`, {
    method: "POST", body: JSON.stringify(answers), headers: { "content-type": "application/json", origin: SITE },
  }), deps);
  assert.equal(res.status, 201);
  const { giftId } = (await res.json()) as { giftId: string };
  const edit = w.jar.set.splice(0).find((c) => c.name === `unwrap_edit_${giftId}`)!;
  return { giftId, cookie: `${edit.name}=${edit.value}` };
}

const startReq = (giftId: string, cookie: string, headers: Record<string, string> = {}) =>
  new Request(`${SITE}/api/gifts/${giftId}/start`, { method: "POST", headers: { cookie, origin: SITE, ...headers } });

async function start(w: World, d: { giftId: string; cookie: string }, at?: Date) {
  if (at) w.start.now = at;
  const res = await startGift(startReq(d.giftId, d.cookie), w.start, d.giftId);
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

const claimKeys = (w: World) => [...w.caps.data.keys()].filter((k) => /\/gift-\d+$|\/run-\d+$/.test(k)).sort();

test("Build it: one run starts with the filled prompt, and the gift holds its run ID and goes to building", async () => {
  const w = world();
  const d = await draft(w);
  const res = await start(w, d);
  assert.deepEqual(res, { status: 202, body: { state: "building" } });
  assert.equal(w.fake.requests.length, 1);
  const body = w.fake.requests[0]!.body as { prompt: string; deploy_id: string };
  assert.equal(body.deploy_id, "template-deploy-id");
  assert.ok(body.prompt.includes(d.giftId), "the prompt carries the gift's ID");
  assert.ok(body.prompt.includes("burns the rice cake"), "and the answers, quoted");
  assert.equal(body.prompt.includes("{{"), false, "no placeholder is left");
  const gift = await readGift(w.gifts, d.giftId);
  assert.equal(gift?.state, "building");
  assert.equal(gift?.runId, RUN_ID);
  assert.equal(gift?.error, null);
  const [ip, cookie] = gift!.visitorKeys;
  assert.deepEqual(claimKeys(w), [`day/2026-12-05/run-1`, `visitor/${cookie}/2026-12-05/gift-1`, `visitor/${ip}/2026-12-05/gift-1`].sort());
});

test("a start is refused before any claim when it isn't the giver's own page, cookie or draft", async () => {
  const w = world();
  const d = await draft(w);
  const cross = await startGift(startReq(d.giftId, d.cookie, { origin: "https://evil.example" }), w.start, d.giftId);
  assert.equal(cross.status, 403);
  assert.equal((await startGift(startReq(d.giftId, "unwrap_edit_x=nope"), w.start, d.giftId)).status, 403);
  assert.equal((await startGift(startReq("3f0c8a2e-5b7d-4c1a-9e6f-2d4b8a7c1e90", d.cookie), w.start, "3f0c8a2e-5b7d-4c1a-9e6f-2d4b8a7c1e90")).status, 404);
  assert.equal(w.fake.requests.length, 0);
  assert.deepEqual(claimKeys(w), []);
});

test("until the token, the template and the daily cap are set, Tala's bench isn't open and nothing is claimed", async () => {
  for (const options of [{ runner: false }, { runsPerDay: null }]) {
    const w = world(options);
    const d = await draft(w);
    const res = await start(w, d);
    assert.deepEqual(res, { status: 503, body: { error: { code: "not_ready", message: MESSAGES.notReady } } });
    assert.equal((await readGift(w.gifts, d.giftId))?.state, "draft");
    assert.deepEqual(claimKeys(w), []);
  }
});

test("the word list runs again at the start: an unkind answer is refused with its field, and no run starts", async () => {
  const w = world();
  const d = await draft(w, { ...lola, message: "kill yourself" });
  const res = await start(w, d);
  assert.deepEqual(res, { status: 422, body: { error: { code: "unkind", message: "Let's keep this one kind.", field: "message" } } });
  assert.equal(w.fake.requests.length, 0);
  assert.deepEqual(claimKeys(w), []);
});

test("one gift per visitor per day: a second draft's start is refused, and its claim under the other key is given back", async () => {
  const w = world();
  assert.equal((await start(w, await draft(w))).status, 202);
  const second = await draft(w); // same IP, new cookie
  const res = await start(w, second);
  assert.deepEqual(res, { status: 429, body: { error: { code: "gift_cap", message: MESSAGES.giftCap } } });
  assert.equal(w.fake.requests.length, 1);
  const gift = await readGift(w.gifts, second.giftId);
  assert.equal(gift?.state, "draft");
  assert.equal(w.caps.data.has(`visitor/${gift!.visitorKeys[1]}/2026-12-05/gift-1`), false, "the cookie key's claim was released");
  // Tomorrow the same visitor may start it.
  assert.equal((await start(w, second, new Date("2026-12-06T01:00:00.000Z"))).status, 202);
});

test("the day's run cap counts every visitor; a refusal gives the visitor's claims back", async () => {
  const w = world({ runsPerDay: 1 });
  assert.equal((await start(w, await draft(w, lola, "203.0.113.1"))).status, 202);
  const other = await draft(w, lola, "203.0.113.2");
  const res = await start(w, other);
  assert.deepEqual(res, { status: 429, body: { error: { code: "day_cap", message: MESSAGES.dayCap } } });
  assert.equal(w.fake.requests.length, 1);
  const gift = await readGift(w.gifts, other.giftId);
  for (const key of gift!.visitorKeys) assert.equal(w.caps.data.has(`visitor/${key}/2026-12-05/gift-1`), false);
});

test("no free run slot: the gift waits in line with its place, and later gifts join the end without asking Netlify", async () => {
  const w = world();
  w.fake.then(apiError(429, "concurrency_limit_reached"));
  const first = await draft(w, lola, "203.0.113.1");
  assert.deepEqual(await start(w, first), { status: 202, body: { state: "queued", place: 1 } });
  const gift = await readGift(w.gifts, first.giftId);
  assert.equal(gift?.state, "queued");
  assert.equal(w.caps.data.has("day/2026-12-05/run-1"), false, "the day's slot is claimed when it really starts");
  assert.equal(w.caps.data.has(`visitor/${gift!.visitorKeys[0]}/2026-12-05/gift-1`), true, "the visitor's gift stays claimed");

  const second = await draft(w, lola, "203.0.113.2");
  assert.deepEqual(await start(w, second, new Date("2026-12-05T09:30:05.000Z")), { status: 202, body: { state: "queued", place: 2 } });
  assert.equal(w.fake.requests.length, 1, "the second gift never jumped the line");
  assert.equal((await (w.start.queue as MemoryListStore).keys("")).length, 2);
});

test("a full line refuses the start, keeps the draft, and gives the claims back", async () => {
  const w = world({ queueLength: 1 });
  w.fake.then(apiError(429, "concurrency_limit_reached"));
  await start(w, await draft(w, lola, "203.0.113.1"));
  const late = await draft(w, lola, "203.0.113.2");
  assert.deepEqual(await start(w, late), { status: 503, body: { error: { code: "line_full", message: MESSAGES.lineFull } } });
  const gift = await readGift(w.gifts, late.giftId);
  assert.equal(gift?.state, "draft");
  for (const key of gift!.visitorKeys) assert.equal(w.caps.data.has(`visitor/${key}/2026-12-05/gift-1`), false);
});

test("out of credits: the gift rests, every start pauses for 10 minutes without calling Netlify, then may try again", async () => {
  for (const [status, code] of [[429, "ai_credit_limit_reached"], [429, "ai_credit_limit_exceeded"], [403, "ai_credit_limit_disabled"]] as const) {
    const w = world();
    w.fake.then(apiError(status, code));
    const d = await draft(w);
    assert.deepEqual(await start(w, d), { status: 503, body: { error: { code: "resting", message: MESSAGES.resting } } });
    const gift = await readGift(w.gifts, d.giftId);
    assert.equal(gift?.state, "resting");
    assert.equal(gift?.error?.code, code);
    assert.deepEqual(claimKeys(w), [], `${code}: no claim is kept`);
    assert.deepEqual(await w.caps.get("resting", { type: "json" }), { until: "2026-12-05T09:40:00.000Z", reason: code });

    const other = await draft(w, lola, "198.51.100.9");
    assert.equal((await start(w, other, new Date("2026-12-05T09:39:59.000Z"))).body.error.code, "resting");
    assert.equal((await readGift(w.gifts, other.giftId))?.state, "resting");
    assert.equal(w.fake.requests.length, 1, "nothing is asked of Netlify while resting");

    assert.equal((await start(w, d, new Date("2026-12-05T09:40:01.000Z"))).status, 202, "a resting gift starts once the pause is over");
  }
});

test("a configuration error fails the gift and gives the day's slot back; the gift keeps the visitor's for a retry", async () => {
  for (const [status, code] of [[403, "plan_not_eligible"], [404, "deploy_not_found"], [422, "deploy_zip_unavailable"], [401, "none"], [400, "invalid_request"]] as const) {
    const w = world();
    w.fake.then(apiError(status, code));
    const d = await draft(w);
    assert.deepEqual(await start(w, d), { status: 502, body: { error: { code: "workshop", message: MESSAGES.failed } } });
    const gift = await readGift(w.gifts, d.giftId);
    assert.equal(gift?.state, "failed");
    assert.deepEqual(gift?.error, { at: "2026-12-05T09:30:00.000Z", code, message: MESSAGES.failed });
    assert.deepEqual(claimKeys(w).filter((k) => k.startsWith("day/")), [], `${status} ${code}: the day's slot given back`);
    assert.equal(claimKeys(w).filter((k) => k.startsWith("visitor/")).length, 2);
  }
});

test("when Netlify doesn't answer a start, the gift fails but its claims stay used: the run may exist", async () => {
  for (const answer of [apiError(500, "none"), { network: "timeout" as const }]) {
    const w = world();
    w.fake.then(answer);
    const d = await draft(w);
    assert.equal((await start(w, d)).status, 502);
    assert.equal(w.fake.requests.length, 1, "never sent twice");
    assert.equal((await readGift(w.gifts, d.giftId))?.state, "failed");
    assert.equal(claimKeys(w).length, 3);
  }
});

test("a gift already started, or being started by another click, isn't started again", async () => {
  const w = world({ giftsPerVisitor: 5 });
  const d = await draft(w);
  const [a, b] = await Promise.all([start(w, d), start(w, d)]);
  assert.deepEqual([a.status, b.status].sort(), [202, 409]);
  assert.equal(w.fake.requests.length, 1);
  const again = await start(w, d);
  assert.deepEqual(again, { status: 409, body: { error: { code: "already_started", message: MESSAGES.started, state: "building" } } });
  assert.equal(w.fake.requests.length, 1);
});

test("a start lock left behind by a stopped function stops blocking the gift after a minute", async () => {
  const w = world();
  const d = await draft(w);
  const gift = await readGift(w.gifts, d.giftId);
  await w.caps.setJSON(`gift/${d.giftId}/start/${gift!.updatedAt}`, { at: "2026-12-05T09:29:30.000Z" });
  assert.equal((await start(w, d)).body.error?.code, "starting", "30 seconds old: another start may still be running");
  assert.equal((await start(w, d, new Date("2026-12-05T09:30:31.000Z"))).status, 202);
  assert.equal(w.fake.requests.length, 1);
});

test("the prompts the functions send are prompts/gift.md, fix.md and tweak.md as committed (npm run embed:prompt after changing them)", async () => {
  assert.equal(GIFT_PROMPT, await readFile("prompts/gift.md", "utf8"));
  assert.equal(FIX_PROMPT, await readFile("prompts/fix.md", "utf8"));
  assert.equal(TWEAK_PROMPT, await readFile("prompts/tweak.md", "utf8"));
});
