// GET /api/gifts/{id}/stream (Phase 5, task 2): the making page's status over server-sent events, held by
// Netlify Server. Against the same fakes as the status tests: the Agent Runners API, a preview and
// in-memory stores, with a clock the tests move. No real run, no token, no credits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AgentRunners } from "../../netlify/lib/agent-runners.mts";
import { createDraft, type Deps } from "../../netlify/lib/drafts.mts";
import { readGift } from "../../netlify/lib/gift-record.mts";
import { startGift } from "../../netlify/lib/start.mts";
import { giftStatus, type StatusDeps } from "../../netlify/lib/status.mts";
import { giftStream, KEEPALIVE_MS, SETTLED, STREAM_EVERY_MS, STREAM_FOR_MS, waitFor } from "../../netlify/lib/stream.mts";
import { FIX_PROMPT, GIFT_PROMPT } from "../../prompts/prompts.generated.mts";
import { apiError, FakeAgentRunners, fakeRun, fakeSession, GOOD_DIFF, RUN_ID, type FakeRequest } from "./support/fake-agent-runners.mts";
import { FakePreview } from "./support/fake-preview.mts";
import { MemoryListStore, memoryDeps } from "./support/memory-stores.mts";

const SITE = "https://unwrap-pim.netlify.app";
const PREVIEW = "https://6b13d2e4f5a6b7c8d9e0f1a1--unwrap-gifts-pim.netlify.app";
const SECOND = "6b13a0c1d2e3f4a5b6c7d8ea";
const lola = {
  recipientName: "Lola Ising", giverName: "Mara", relationship: "lola",
  insideJoke: "Every Christmas she burns the rice cake and says it's the smoky kind on purpose.",
  place: "", songTitle: "", feel: "funny", message: "",
};

type World = ReturnType<typeof memoryDeps> & { fake: FakeAgentRunners; status: StatusDeps; queue: MemoryListStore; preview: FakePreview };
type Gift = { giftId: string; cookie: string };

function world(runTimeLimitMinutes = 15): World {
  const base = memoryDeps();
  const fake = new FakeAgentRunners();
  const queue = new MemoryListStore();
  const preview = new FakePreview();
  const runner = new AgentRunners(
    { token: "test-token-not-a-real-one", siteId: "template-site-id", deployId: "template-deploy-id", agent: "claude", model: "claude-haiku-5-5", effort: "low" },
    fake.env(),
  );
  const status: StatusDeps = {
    gifts: base.gifts, answers: base.answers, photos: base.photos, caps: base.caps, now: base.now, queue, runner,
    prompt: GIFT_PROMPT, giftsPerVisitor: 1, runsPerDay: 5, queueLength: 10, retriesPerGift: 2, runTimeLimitMinutes,
    fixPrompt: FIX_PROMPT, tweaksPerGift: 2, fetchPreview: preview.fetch,
  };
  return Object.assign(base, { fake, status, queue, preview });
}

async function draft(w: World, ip: string): Promise<Gift> {
  const deps: Deps = { ...w, ip };
  const res = await createDraft(new Request(`${SITE}/api/gifts`, {
    method: "POST", body: JSON.stringify(lola), headers: { "content-type": "application/json", origin: SITE },
  }), deps);
  const { giftId } = (await res.json()) as { giftId: string };
  const edit = w.jar.set.splice(0).find((c) => c.name === `unwrap_edit_${giftId}`)!;
  return { giftId, cookie: `${edit.name}=${edit.value}` };
}

async function start(w: World, d: Gift) {
  const res = await startGift(new Request(`${SITE}/api/gifts/${d.giftId}/start`, { method: "POST", headers: { cookie: d.cookie, origin: SITE } }), w.status, d.giftId);
  return (await res.json()) as Record<string, unknown>;
}

const at = (w: World, ms: number) => (w.status.now = new Date(ms));
const T0 = Date.parse("2026-12-05T09:31:00.000Z");

/** What GET /api/gifts/{id}/status answers right now. */
const ask = (w: World, d: Gift) => () =>
  giftStatus(new Request(`${SITE}/api/gifts/${d.giftId}/status`, { headers: d.cookie ? { cookie: d.cookie } : {} }), w.status, d.giftId);

type Event = { event: string; data: string } | { comment: string };

/** Every event and comment a stream sends, until it ends. */
async function read(res: Response): Promise<Event[]> {
  const text = await res.text();
  return text.split("\n\n").filter(Boolean).map((block) => {
    if (block.startsWith(":")) return { comment: block.slice(1).trim() };
    const lines = Object.fromEntries(block.split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
    return { event: lines.event!, data: lines.data! };
  });
}
const statuses = (events: Event[]) => events.flatMap((e) => ("event" in e && e.event === "status" ? [JSON.parse(e.data) as Record<string, unknown>] : []));
const ending = (events: Event[]) => events.flatMap((e) => ("event" in e && e.event === "end" ? [JSON.parse(e.data) as { reason: string }] : []));

/**
 * The scenario for the equivalence test, from the Phase 4 queue test: A holds the team's one run slot, so
 * B waits first in line; A's run ends, B starts on its own, builds, is checked and is ready. `steps[i]`
 * changes the world before the i-th ask, which comes STREAM_EVERY_MS after the one before.
 */
async function queuedToReady(w: World) {
  let active: string | null = null;
  const b = { run: fakeRun({ id: SECOND, state: "running", current_task: "Reading Lola's answers" }) };
  w.fake.route = (req: FakeRequest) => {
    const path = new URL(req.url).pathname;
    if (req.method === "POST" && path.endsWith("/agent_runners")) {
      if (active) return apiError(429, "concurrency_limit_reached");
      active = active === null && w.fake.requests.filter((r) => r.method === "POST" && r.url.endsWith("/agent_runners")).length === 1 ? RUN_ID : SECOND;
      return { status: 201, body: fakeRun({ id: active }) };
    }
    if (req.method === "GET" && path.endsWith(`/agent_runners/${RUN_ID}`)) return { status: 200, body: fakeRun({ state: "running", current_task: "Writing the game" }) };
    if (req.method === "GET" && path.endsWith(`/agent_runners/${SECOND}`)) return { status: 200, body: b.run };
    if (path.endsWith("/diff")) return { status: 200, text: GOOD_DIFF };
    if (path.endsWith("/sessions")) return { status: 200, body: [fakeSession({ state: "done", deploy_id: "d1", deploy_url: PREVIEW, usage: { total_credits_cost: 4 } })] };
    return undefined;
  };
  at(w, Date.parse("2026-12-05T09:30:00.000Z"));
  const a = await draft(w, "203.0.113.1");
  assert.equal((await start(w, a)).state, "building");
  at(w, T0);
  const d = await draft(w, "203.0.113.2");
  assert.equal((await start(w, d)).state, "queued");
  w.preview.serveGift(d.giftId);
  const steps: Array<() => void> = [
    () => {}, // queued, first in line, while A runs
    () => (active = null), // A's run ends: B starts on this ask
    () => (b.run = fakeRun({ id: SECOND, state: "running", current_task: "Writing the oven game in gift/game.js", active_session_created_at: "2026-12-05T09:31:03.000Z" })),
    () => {}, // nothing new: the same answer
    () => (b.run = fakeRun({ id: SECOND, state: "done", preview_state: "building", latest_session_deploy_url: PREVIEW })),
    () => (b.run = fakeRun({ id: SECOND, state: "done", preview_state: "ready", latest_session_deploy_url: PREVIEW })),
  ];
  return { d, steps };
}

test("a stream sends the same answers, in the same order, as polling at the same moments, from queued to ready", async () => {
  // By polling: ask after each step, STREAM_EVERY_MS apart, and keep each answer that differs from the last.
  const p = world();
  const polled = await queuedToReady(p);
  const byPolling: string[] = [];
  for (const [i, step] of polled.steps.entries()) {
    step();
    at(p, T0 + 1000 + i * STREAM_EVERY_MS);
    const text = await (await ask(p, polled.d)()).text();
    if (text !== byPolling.at(-1)) byPolling.push(text);
  }

  // By the stream: the same steps, each wait moving the clock the same way.
  const s = world();
  const streamed = await queuedToReady(s);
  let tick = 0;
  streamed.steps[0]!();
  at(s, T0 + 1000);
  const res = await giftStream({
    ask: ask(s, streamed.d),
    wait: async (ms) => {
      tick += 1;
      at(s, s.status.now.getTime() + ms);
      streamed.steps[tick]?.();
    },
    clock: () => s.status.now.getTime(),
  });
  assert.equal(res.headers.get("content-type"), "text/event-stream; charset=utf-8");
  assert.equal(res.headers.get("cache-control"), "no-store");
  const events = await read(res);
  const byStream = statuses(events);

  assert.deepEqual(byStream, byPolling.map((t) => JSON.parse(t)));
  assert.deepEqual(byStream.map((x) => x.state), ["queued", "building", "building", "checking", "ready"]);
  assert.equal(byStream[0]!.place, 1);
  assert.equal(byStream[2]!.line, "Writing the oven game in gift/game.js");
  assert.deepEqual(ending(events), [{ reason: "settled" }], "it ends once the gift is ready");
  assert.equal((await readGift(s.gifts, streamed.d.giftId))?.runId, SECOND, "the stream started B, as polling does");
  assert.equal(s.queue.data.size, 0, "B left the line");
});

test("two streams and a poll on one gift read its run at most once every 3 seconds", async () => {
  const w = world();
  const d = await draft(w, "203.0.113.3");
  at(w, T0);
  assert.equal((await start(w, d)).state, "building");
  const reads: number[] = [];
  w.fake.route = (req) => {
    if (req.method === "GET" && new URL(req.url).pathname.endsWith(`/agent_runners/${RUN_ID}`)) {
      reads.push(w.status.now.getTime());
      return { status: 200, body: fakeRun({ state: "running", current_task: `Writing, second ${(w.status.now.getTime() - T0) / 1000}` }) };
    }
    return undefined;
  };

  // A shared clock that moves a second at a time; every waiting stream wakes at each move.
  const waiting = new Set<() => void>();
  const stop = new AbortController();
  const wait = (_ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    waiting.add(resolve);
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
  const open = () => giftStream({ ask: ask(w, d), wait, clock: () => w.status.now.getTime() }, stop.signal);
  const streams = [await open(), await open()];
  const drained = streams.map((r) => read(r));
  const settle = () => new Promise((r) => setImmediate(r));
  for (let second = 1; second <= 40; second += 1) {
    at(w, T0 + second * 1000);
    const wake = [...waiting];
    waiting.clear();
    for (const resolve of wake) resolve();
    if (second % 5 === 0) await ask(w, d)(); // the page's own poll, every 5 seconds
    for (let i = 0; i < 5; i += 1) await settle();
  }
  stop.abort();
  for (const resolve of waiting) resolve();
  await Promise.all(drained);

  assert.ok(reads.length >= 10, `the run was read (${reads.length} times)`);
  for (let i = 1; i < reads.length; i += 1) assert.ok(reads[i]! - reads[i - 1]! >= 3000, `reads ${reads[i - 1]} and ${reads[i]} are under 3 seconds apart`);
});

test("a stream ends when the run errors or is cancelled, and after 15 minutes on a long run", async () => {
  for (const runState of ["error", "cancelled"]) {
    const w = world();
    const d = await draft(w, "203.0.113.4");
    at(w, T0);
    await start(w, d);
    w.fake.fallback = { status: 200, body: fakeRun({ state: runState }) };
    const events = await read(await giftStream({ ask: ask(w, d), wait: async (ms) => void at(w, w.status.now.getTime() + ms), clock: () => w.status.now.getTime() }));
    assert.deepEqual(statuses(events).map((x) => x.state).at(-1), "failed", runState);
    assert.deepEqual(ending(events), [{ reason: "settled" }], runState);
  }

  // A run that never ends, under a time limit longer than the stream's: the stream ends on its own clock.
  const w = world(60);
  const d = await draft(w, "203.0.113.5");
  at(w, T0);
  await start(w, d);
  w.fake.fallback = { status: 200, body: fakeRun({ state: "running", current_task: "Still writing", active_session_created_at: "2026-12-05T09:31:00.000Z" }) };
  let asks = 0;
  const events = await read(await giftStream({
    ask: () => ((asks += 1), ask(w, d)()),
    wait: async (ms) => void at(w, w.status.now.getTime() + ms),
    clock: () => w.status.now.getTime(),
  }));
  assert.deepEqual(ending(events), [{ reason: "time" }]);
  assert.equal(asks, STREAM_FOR_MS / STREAM_EVERY_MS + 1, "one ask to open, then one every 3 seconds for 15 minutes");
  const comments = events.filter((e) => "comment" in e).length;
  assert.ok(comments >= STREAM_FOR_MS / KEEPALIVE_MS - 2, `a comment line keeps a quiet stream open (${comments})`);
  assert.deepEqual(statuses(events).map((x) => x.line), ["Still writing"], "only changes are sent: the same answer isn't sent again");
});

test("a stream is refused like a poll: another browser gets 403 and a missing gift 404, as JSON", async () => {
  const w = world();
  const d = await draft(w, "203.0.113.6");
  at(w, T0);
  await start(w, d);
  const other = await giftStream({ ask: ask(w, { giftId: d.giftId, cookie: "" }), wait: waitFor, clock: Date.now });
  assert.equal(other.status, 403);
  assert.equal(other.headers.get("content-type"), "application/json");
  const missing = await giftStream({ ask: ask(w, { giftId: "11111111-2222-4333-8444-555555555555", cookie: d.cookie }), wait: waitFor, clock: Date.now });
  assert.equal(missing.status, 404);
});

test("a settled gift gets one answer and the end; a page that goes stops the asking", async () => {
  const w = world();
  const d = await draft(w, "203.0.113.7");
  at(w, T0);
  const events = await read(await giftStream({ ask: ask(w, d), wait: waitFor, clock: Date.now }));
  assert.deepEqual(statuses(events).map((x) => x.state), ["draft"]);
  assert.ok(SETTLED.has("draft"));
  assert.deepEqual(ending(events), [{ reason: "settled" }]);

  await start(w, d);
  let asks = 0;
  const gone = new AbortController();
  const res = await giftStream({ ask: () => ((asks += 1), ask(w, d)()), wait: waitFor, clock: Date.now }, gone.signal);
  const reader = res.body!.getReader();
  await reader.read(); // the first answer
  gone.abort();
  await reader.cancel();
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(asks, 1, "no ask after the page went");
});

test("a read Netlify didn't answer is tried again 3 seconds later, and two asks at one moment read once", async () => {
  const w = world();
  const d = await draft(w, "203.0.113.8");
  at(w, T0);
  await start(w, d);
  let reads = 0;
  let answer = true;
  w.fake.route = (req) => {
    if (req.method === "GET" && new URL(req.url).pathname.endsWith(`/agent_runners/${RUN_ID}`)) {
      reads += 1;
      return answer ? { status: 200, body: fakeRun({ state: "running", current_task: "Writing" }) } : { status: 503, body: { code: "unavailable" } };
    }
    return undefined;
  };
  at(w, T0 + 3000);
  await Promise.all([ask(w, d)(), ask(w, d)()]);
  assert.equal(reads, 1, "two asks at the same moment read the run once");
  answer = false;
  at(w, T0 + 6000);
  const before = reads;
  await ask(w, d)();
  const unanswered = reads - before;
  assert.ok(unanswered >= 1, "the run was asked for");
  at(w, T0 + 7000);
  await ask(w, d)();
  assert.equal(reads - before, unanswered, "not again a second later");
  answer = true;
  at(w, T0 + 9000);
  await ask(w, d)();
  assert.equal(reads - before, unanswered + 1, "tried again once 3 seconds have passed");
  assert.equal((await readGift(w.gifts, d.giftId))?.state, "building");
});
