// GET /api/gifts/{id}/status and "Try again", against a fake of the Agent Runners API: the run read at
// most every 3 seconds, the current task as cut text, done to checking with a preview only on the
// template's origin, a failed run and its retries, questions skipped with the fixed instruction and a
// third one stopping the run, the time limit, and the queue moving. No real run, no token, no credits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AgentRunners, SKIP_INSTRUCTION } from "../../netlify/lib/agent-runners.mts";
import { createDraft, type Deps } from "../../netlify/lib/drafts.mts";
import { readGift } from "../../netlify/lib/gift-record.mts";
import { startGift, MESSAGES } from "../../netlify/lib/start.mts";
import { cutLine, giftStatus, safePreview, STATUS_MESSAGES, type StatusDeps } from "../../netlify/lib/status.mts";
import { GIFT_PROMPT } from "../../prompts/gift-prompt.generated.mts";
import { apiError, FakeAgentRunners, fakeRun, fakeSession, RUN_ID, type FakeRequest } from "./support/fake-agent-runners.mts";
import { MemoryListStore, memoryDeps } from "./support/memory-stores.mts";

const SITE = "https://unwrap-pim.netlify.app";
const PREVIEW = `https://agent-${RUN_ID}--unwrap-gifts-pim.netlify.app`;
const lola = {
  recipientName: "Lola Ising", giverName: "Mara", relationship: "lola",
  insideJoke: "Every Christmas she burns the bibingka and says it's the smoky kind on purpose.",
  place: "", songTitle: "", feel: "funny", message: "",
};

type World = ReturnType<typeof memoryDeps> & { fake: FakeAgentRunners; status: StatusDeps; queue: MemoryListStore };

function world(): World {
  const base = memoryDeps();
  const fake = new FakeAgentRunners();
  const queue = new MemoryListStore();
  const runner = new AgentRunners(
    { token: "test-token-not-a-real-one", siteId: "template-site-id", deployId: "template-deploy-id", agent: "claude", model: "claude-haiku-5-5", effort: "low" },
    fake.env(),
  );
  const status: StatusDeps = {
    gifts: base.gifts, answers: base.answers, photos: base.photos, caps: base.caps, now: base.now, queue, runner,
    prompt: GIFT_PROMPT, giftsPerVisitor: 1, runsPerDay: 5, queueLength: 10, retriesPerGift: 2, runTimeLimitMinutes: 15,
  };
  return Object.assign(base, { fake, status, queue });
}

async function draft(w: World, ip = "203.0.113.7") {
  const deps: Deps = { ...w, ip };
  const res = await createDraft(new Request(`${SITE}/api/gifts`, {
    method: "POST", body: JSON.stringify(lola), headers: { "content-type": "application/json", origin: SITE },
  }), deps);
  const { giftId } = (await res.json()) as { giftId: string };
  const edit = w.jar.set.splice(0).find((c) => c.name === `unwrap_edit_${giftId}`)!;
  return { giftId, cookie: `${edit.name}=${edit.value}` };
}

const at = (w: World, iso: string) => (w.status.now = new Date(iso));

async function start(w: World, d: { giftId: string; cookie: string }) {
  const res = await startGift(new Request(`${SITE}/api/gifts/${d.giftId}/start`, { method: "POST", headers: { cookie: d.cookie, origin: SITE } }), w.status, d.giftId);
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

async function poll(w: World, d: { giftId: string; cookie: string }) {
  const res = await giftStatus(new Request(`${SITE}/api/gifts/${d.giftId}/status`, { headers: { cookie: d.cookie } }), w.status, d.giftId);
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

/** A building gift, its run started at 09:30:01. */
async function building(w: World, ip?: string) {
  const d = await draft(w, ip);
  assert.equal((await start(w, d)).status, 202);
  return d;
}

const ops = (w: World) => w.fake.requests.map((r) => `${r.method} ${new URL(r.url).pathname.replace("/api/v1", "")}`);

test("the run is read at most once every 3 seconds, and the agent's current task comes back as text", async () => {
  const w = world();
  const d = await building(w);
  w.fake.then({ status: 200, body: fakeRun({ state: "running", current_task: "Writing <b>game.js</b>:\nbibingka rising", active_session_created_at: "2026-12-05T09:30:01.000Z" }) });
  at(w, "2026-12-05T09:31:00.000Z");
  const first = await poll(w, d);
  assert.deepEqual(first, {
    status: 200,
    body: {
      state: "building", line: "Writing <b>game.js</b>: bibingka rising", runState: "running", previewState: null,
      startedAt: "2026-12-05T09:30:01.000Z", preview: null, place: null, message: null,
    },
  });
  at(w, "2026-12-05T09:31:02.000Z");
  assert.deepEqual((await poll(w, d)).body, first.body);
  assert.equal(ops(w).filter((o) => o === `GET /agent_runners/${RUN_ID}`).length, 1, "the second ask, 2 s later, reused the last read");
  at(w, "2026-12-05T09:31:03.500Z");
  await poll(w, d);
  assert.equal(ops(w).filter((o) => o === `GET /agent_runners/${RUN_ID}`).length, 2);
});

test("the current task is cut to 140 characters and a preview URL is kept only on the template's origin", () => {
  assert.equal([...cutLine("x".repeat(400))!].length, 140);
  assert.ok(cutLine("x".repeat(400))!.endsWith("…"));
  assert.equal(cutLine("  \u0007 "), null);
  assert.equal(safePreview(`${PREVIEW}/gift/`), `${PREVIEW}/`);
  assert.equal(safePreview("https://6b1-deploy--unwrap-gifts-pim.netlify.app"), "https://6b1-deploy--unwrap-gifts-pim.netlify.app/");
  for (const bad of ["https://evil.example/", "http://agent-1--unwrap-gifts-pim.netlify.app", "https://unwrap-gifts-pim.netlify.app.evil.example", "javascript:alert(1)", "https://user:pw@unwrap-gifts-pim.netlify.app"]) {
    assert.equal(safePreview(bad), null, bad);
  }
});

test("done: the gift goes to checking with its sessions and credits; the preview shows once it is ready", async () => {
  const w = world();
  const d = await building(w);
  w.fake.route = (req: FakeRequest) => req.url.includes("/sessions")
    ? { status: 200, body: [fakeSession({ state: "done", deploy_id: "d1", deploy_url: PREVIEW, usage: { total_credits_cost: 4 } })] }
    : undefined;
  w.fake.then({ status: 200, body: fakeRun({ state: "done", preview_state: "building", latest_session_deploy_url: PREVIEW }) });
  at(w, "2026-12-05T09:32:00.000Z");
  const done = await poll(w, d);
  assert.equal(done.body.state, "checking");
  assert.equal(done.body.message, STATUS_MESSAGES.checking);
  assert.equal(done.body.preview, null, "not until the preview is ready");
  const gift = await readGift(w.gifts, d.giftId);
  assert.equal(gift?.creditsUsed, 4);
  assert.deepEqual(gift?.sessions.map((s) => [s.kind, s.state, s.deployUrl]), [["build", "done", PREVIEW]]);

  w.fake.then({ status: 200, body: fakeRun({ state: "done", preview_state: "ready", latest_session_deploy_url: PREVIEW }) });
  at(w, "2026-12-05T09:32:10.000Z");
  assert.equal((await poll(w, d)).body.preview, `${PREVIEW}/`);
  const reads = w.fake.requests.length;
  at(w, "2026-12-05T09:32:20.000Z");
  await poll(w, d);
  assert.equal(w.fake.requests.length, reads, "a checking gift with its preview ready isn't read again");
});

test("a preview the API names on another origin is never handed to the page", async () => {
  const w = world();
  const d = await building(w);
  w.fake.route = (req) => (req.url.includes("/sessions") ? { status: 200, body: [fakeSession({ state: "done", deploy_url: "https://evil.example/" })] } : undefined);
  w.fake.then({ status: 200, body: fakeRun({ state: "done", preview_state: "ready", latest_session_deploy_url: "https://evil.example/" }) });
  const res = await poll(w, d);
  assert.equal(res.body.preview, null);
  assert.equal((await readGift(w.gifts, d.giftId))?.sessions[0]?.deployUrl, null);
});

test("a failed run shows a plain message; Try again starts a new run on a retry claim, never the visitor's, twice at most", async () => {
  const w = world();
  const d = await building(w);
  w.fake.route = (req) => (req.url.includes("/sessions") ? { status: 200, body: [] } : undefined);
  for (const runState of ["error", "interrupted", "cancelled"]) {
    w.fake.then({ status: 200, body: fakeRun({ state: runState }) });
    w.status.now = new Date(w.status.now.getTime() + 5000);
    const res = await poll(w, d);
    assert.equal(res.body.state, "failed", runState);
    assert.equal(res.body.message, STATUS_MESSAGES.tripped);
    const retry = await start(w, d);
    if (runState === "cancelled") assert.deepEqual(retry, { status: 429, body: { error: { code: "retry_cap", message: MESSAGES.retryCap } } });
    else assert.deepEqual(retry, { status: 202, body: { state: "building" } });
  }
  const keys = [...w.caps.data.keys()].filter((k) => k.includes("/gift-") || k.includes("/retry-") || k.includes("/run-")).sort();
  assert.deepEqual(keys.filter((k) => k.startsWith("visitor/")).length, 2, "the visitor's gift was claimed once, at the first start");
  assert.deepEqual(keys.filter((k) => k.includes("/retry-")), [`gift/${d.giftId}/retry-1`, `gift/${d.giftId}/retry-2`]);
  assert.equal(keys.filter((k) => k.startsWith("day/")).length, 3, "every run used the day's cap");
});

test("a question is skipped with the fixed instruction, never the giver's words; a third stops the run", async () => {
  const w = world();
  const d = await building(w);
  const session = (refs: string[]) => fakeSession({ state: "await_input", interactions: Object.fromEntries(refs.map((r) => [r, { type: "question", status: "pending", payload: [{ question: "Which oven?" }] }])) });
  let pending = ["q1"];
  w.fake.route = (req) => {
    if (req.method === "GET" && req.url.includes("/sessions")) return { status: 200, body: [session(pending)] };
    if (req.url.endsWith("/answers")) return { status: 200, body: session([]) };
    if (req.url.endsWith("/stop")) return { status: 202 };
    return { status: 200, body: fakeRun({ state: "await_input", active_session_created_at: "2026-12-05T09:30:01.000Z" }) };
  };
  const ask = async (iso: string) => (at(w, iso), poll(w, d));

  assert.equal((await ask("2026-12-05T09:31:00.000Z")).body.state, "building");
  const answers = w.fake.requests.filter((r) => r.url.endsWith("/answers"));
  assert.equal(answers.length, 1);
  assert.match(answers[0]!.url, /\/agent_runners\/6b13a0c1d2e3f4a5b6c7d8e9\/sessions\/6b13a0c1d2e3f4a5b6c7d8f0\/answers$/);
  assert.deepEqual(answers[0]!.body, { refId: "q1", skipped: true, instruction: SKIP_INSTRUCTION });
  assert.equal(JSON.stringify(answers[0]!.body).includes("Lola"), false);

  pending = ["q2"];
  await ask("2026-12-05T09:31:10.000Z");
  assert.equal((await readGift(w.gifts, d.giftId))?.questionsSkipped, 2);
  pending = ["q3"];
  const third = await ask("2026-12-05T09:31:20.000Z");
  assert.equal(third.body.state, "failed");
  assert.equal(third.body.message, STATUS_MESSAGES.questions);
  assert.equal(w.fake.requests.filter((r) => r.url.endsWith("/answers")).length, 2, "the third question was never answered");
  assert.equal(w.fake.requests.filter((r) => r.url.endsWith("/stop")).length, 1);
});

test("a run past the time limit is stopped and the gift fails with Try again", async () => {
  const w = world();
  const d = await building(w);
  w.fake.route = (req) => (req.url.endsWith("/stop") ? { status: 202 } : undefined);
  w.fake.then({ status: 200, body: fakeRun({ state: "running", active_session_created_at: "2026-12-05T09:30:01.000Z" }) });
  at(w, "2026-12-05T09:45:02.000Z");
  const res = await poll(w, d);
  assert.equal(res.body.state, "failed");
  assert.equal(res.body.message, STATUS_MESSAGES.tooLong);
  assert.deepEqual(ops(w).slice(-2), [`GET /agent_runners/${RUN_ID}`, `POST /agent_runners/${RUN_ID}/stop`]);
});

test("Netlify not answering a read keeps the last state; a refused token fails the gift", async () => {
  const w = world();
  const d = await building(w);
  w.fake.then(apiError(503, "none"), apiError(503, "none"), apiError(503, "none"));
  at(w, "2026-12-05T09:31:00.000Z");
  assert.equal((await poll(w, d)).body.state, "building");
  w.fake.then(apiError(401, "none"));
  at(w, "2026-12-05T09:31:10.000Z");
  const res = await poll(w, d);
  assert.equal(res.body.state, "failed");
  assert.equal(res.body.message, STATUS_MESSAGES.config);
});

test("the queue moves: the first in line starts when its page asks, the next keeps its place", async () => {
  const w = world();
  w.fake.then(apiError(429, "concurrency_limit_reached"));
  const a = await draft(w, "203.0.113.1");
  assert.equal((await start(w, a)).body.place, 1);
  at(w, "2026-12-05T09:30:05.000Z");
  const b = await draft(w, "203.0.113.2");
  assert.equal((await start(w, b)).body.place, 2);

  at(w, "2026-12-05T09:30:10.000Z");
  assert.deepEqual((await poll(w, b)).body, { state: "queued", line: null, runState: null, previewState: null, startedAt: null, preview: null, place: 2, message: null });
  w.fake.then(apiError(429, "concurrency_limit_reached"));
  assert.equal((await poll(w, a)).body.place, 1, "still no free slot: A stays first");
  assert.equal(w.fake.requests.length, 2, "B's ask never called Netlify");
  assert.equal(w.caps.data.has("day/2026-12-05/run-1"), false);

  const started = await poll(w, a);
  assert.equal(started.body.state, "building");
  assert.equal((await readGift(w.gifts, a.giftId))?.runId, RUN_ID);
  assert.equal(w.caps.data.has("day/2026-12-05/run-1"), true);
  w.fake.then(apiError(429, "concurrency_limit_reached")); // A's run holds the team's one slot
  const moved = await poll(w, b);
  assert.deepEqual([moved.body.state, moved.body.place], ["queued", 1], "B moved up, and tried for the slot");
});

test("an ask that read the queued gift before another ask started it neither starts a second run nor puts it back to draft", async () => {
  const w = world();
  w.fake.then(apiError(429, "concurrency_limit_reached"));
  const a = await draft(w, "203.0.113.1");
  assert.equal((await start(w, a)).body.place, 1);
  at(w, "2026-12-05T09:30:10.000Z");
  // The slow ask read the record while the gift was still queued...
  const stale = await w.gifts.get(a.giftId, { type: "json" });
  // ...then a quicker ask started the run.
  assert.equal((await poll(w, a)).body.state, "building");
  // The slow ask goes on from its stale read: its first read of the record returns the queued gift.
  const get = w.gifts.get.bind(w.gifts);
  let first = true;
  w.gifts.get = async (key, options) => {
    if (first && key === a.giftId) {
      first = false;
      return stale;
    }
    return get(key, options);
  };
  const slow = await poll(w, a);
  assert.equal(slow.body.state, "building");
  const creates = w.fake.requests.filter((r) => r.method === "POST" && r.url.endsWith("/agent_runners"));
  assert.equal(creates.length, 2, "the first start (refused with 429) and the one run");
  assert.equal((await readGift(w.gifts, a.giftId))?.state, "building");
});

test("a queued gift whose page was closed for 30 minutes leaves the line, gives its claims back, and can start again", async () => {
  const w = world();
  w.fake.then(apiError(429, "concurrency_limit_reached"));
  const d = await draft(w);
  await start(w, d);
  at(w, "2026-12-05T10:00:01.000Z");
  const res = await poll(w, d);
  assert.equal(res.body.state, "draft");
  assert.match(res.body.message, /place in line ran out/);
  assert.equal([...w.caps.data.keys()].some((k) => k.startsWith("visitor/") && k.includes("/gift-")), false);
  assert.equal(w.queue.data.size, 0);
  assert.equal((await start(w, d)).status, 202);
});

test("only the giver's browser can follow the gift", async () => {
  const w = world();
  const d = await building(w);
  const res = await giftStatus(new Request(`${SITE}/api/gifts/${d.giftId}/status`, { headers: { cookie: "unwrap_edit_x=y" } }), w.status, d.giftId);
  assert.equal(res.status, 403);
  assert.equal(w.fake.requests.length, 1, "only the start called Netlify");
});
