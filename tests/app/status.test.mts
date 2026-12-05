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
import { cutLine, FIX_GRACE_MS, giftStatus, safePreview, STATUS_MESSAGES, type StatusDeps } from "../../netlify/lib/status.mts";
import { FIX_PROMPT, GIFT_PROMPT } from "../../prompts/prompts.generated.mts";
import { apiError, FakeAgentRunners, fakeRun, fakeSession, GOOD_DIFF, RUN_ID, type FakeAnswer, type FakeRequest } from "./support/fake-agent-runners.mts";
import { FakePreview } from "./support/fake-preview.mts";
import { MemoryListStore, memoryDeps } from "./support/memory-stores.mts";

const SITE = "https://unwrap-pim.netlify.app";
const PREVIEW = `https://agent-${RUN_ID}--unwrap-gifts-pim.netlify.app`;
const lola = {
  recipientName: "Lola Ising", giverName: "Mara", relationship: "lola",
  insideJoke: "Every Christmas she burns the bibingka and says it's the smoky kind on purpose.",
  place: "", songTitle: "", feel: "funny", message: "",
};

type World = ReturnType<typeof memoryDeps> & { fake: FakeAgentRunners; status: StatusDeps; queue: MemoryListStore; preview: FakePreview };

function world(): World {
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
    prompt: GIFT_PROMPT, giftsPerVisitor: 1, runsPerDay: 5, queueLength: 10, retriesPerGift: 2, runTimeLimitMinutes: 15,
    fixPrompt: FIX_PROMPT, fetchPreview: preview.fetch,
  };
  return Object.assign(base, { fake, status, queue, preview });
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

test("done: the gift goes to checking; once the preview is ready the build check passes it, and the preview shows", async () => {
  const w = world();
  const d = await building(w);
  w.preview.serveGift(d.giftId);
  w.fake.route = (req: FakeRequest) => req.url.includes("/diff") ? { status: 200, text: GOOD_DIFF }
    : req.url.includes("/sessions")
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
  const ready = await poll(w, d);
  assert.equal(ready.body.state, "ready");
  assert.equal(ready.body.preview, `${PREVIEW}/`);
  const record = await readGift(w.gifts, d.giftId);
  assert.equal(record?.palette, "noche-buena");
  assert.deepEqual(record?.buildCheck, { at: "2026-12-05T09:32:10.000Z", sessionId: "6b13a0c1d2e3f4a5b6c7d8f0", passed: true, failures: [] });
  assert.deepEqual(w.preview.requests.sort(), [`${PREVIEW}/`, `${PREVIEW}/gift/content.json`, `${PREVIEW}/gift/game.js`]);
  assert.ok(w.fake.requests.some((r) => r.url.endsWith(`/agent_runners/${RUN_ID}/diff?strip_binary=true`)));
  const reads = w.fake.requests.length;
  at(w, "2026-12-05T09:32:20.000Z");
  await poll(w, d);
  assert.equal(w.fake.requests.length, reads, "a ready gift isn't read again");
});

/** A gift whose build session is done, with its preview ready; `sessions` and the diff can change later. */
async function checking(w: World) {
  const d = await building(w);
  const api = {
    diff: { status: 200, text: GOOD_DIFF } as FakeAnswer,
    sessions: [fakeSession({ state: "done", deploy_url: PREVIEW })] as Record<string, unknown>[],
    followUp: { status: 200, body: fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8f1", state: "new", created_at: "2026-12-05T09:33:00Z" }) } as FakeAnswer,
  };
  w.fake.route = (req: FakeRequest) => {
    if (req.url.includes("/diff")) return api.diff;
    if (req.url.includes("/sessions") && req.method === "POST") return api.followUp;
    if (req.url.includes("/sessions")) return { status: 200, body: api.sessions };
    return undefined;
  };
  w.fake.fallback = { status: 200, body: fakeRun({ state: "done", preview_state: "ready", latest_session_deploy_url: PREVIEW }) };
  at(w, "2026-12-05T09:32:00.000Z");
  assert.equal((await poll(w, d)).body.state, "checking");
  return { d, api };
}
const next = (w: World, seconds = 5) => (w.status.now = new Date(w.status.now.getTime() + seconds * 1000));
const fixRequests = (w: World) => w.fake.requests.filter((r) => r.method === "POST" && r.url.endsWith(`/agent_runners/${RUN_ID}/sessions`));

test("a diff that touches another file fails the check; one fix request quotes the failure, and a second failure needs a hand", async () => {
  const w = world();
  const { d, api } = await checking(w);
  w.preview.serveGift(d.giftId);
  api.diff = { status: 200, text: `${GOOD_DIFF}diff --git a/index.html b/index.html\n--- a/index.html\n+++ b/index.html\n` };
  next(w);
  const fixing = await poll(w, d);
  assert.equal(fixing.body.state, "fixing");
  const sent = fixRequests(w);
  assert.equal(sent.length, 1);
  const body = sent[0]!.body as { prompt: string; agent: string; model: string };
  assert.deepEqual([body.agent, body.model], ["claude", "claude-haiku-5-5"]);
  assert.match(body.prompt, /<check-failures>\n\[\n {2}"diff: only gift\/content.json and gift\/game.js may change; these changed too: index.html"\n\]\n<\/check-failures>/);
  assert.ok(!body.prompt.includes("bibingka"), "the fix request carries the check's failures, never the giver's answers");
  let record = await readGift(w.gifts, d.giftId);
  assert.deepEqual(record?.buildCheck?.failures, ["diff"]);
  assert.deepEqual(record?.sessions.map((s) => s.kind), ["build", "fix"]);
  assert.equal(w.caps.data.has(`gift/${d.giftId}/session/6b13a0c1d2e3f4a5b6c7d8f0/fix`), true);

  // The fix session runs, then ends done, and the check runs again on it: still failing.
  w.fake.then({ status: 200, body: fakeRun({ state: "running", current_task: "Putting index.html back" }) });
  next(w);
  assert.equal((await poll(w, d)).body.line, "Putting index.html back");
  api.sessions = [fakeSession({ state: "done", deploy_url: PREVIEW }), fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8f1", state: "done", deploy_url: PREVIEW })];
  next(w);
  assert.equal((await poll(w, d)).body.state, "checking");
  next(w);
  const help = await poll(w, d);
  assert.equal(help.body.state, "needs_help");
  assert.equal(help.body.message, STATUS_MESSAGES.needsHelp);
  assert.equal(fixRequests(w).length, 1, "never a fix for a fix");
  record = await readGift(w.gifts, d.giftId);
  assert.deepEqual(record?.sessions.map((s) => s.kind), ["build", "fix"]);

  // Try again starts a new run on a retry, never the visitor's gift.
  w.fake.then({ status: 200, body: fakeRun() });
  assert.deepEqual(await start(w, d), { status: 202, body: { state: "building" } });
  assert.equal(w.caps.data.has(`gift/${d.giftId}/retry-1`), true);
});

test("a fix request that times out is followed, never sent twice: its session counts as the fix", async () => {
  const w = world();
  const { d, api } = await checking(w);
  w.preview.serveGift(d.giftId, 0, (c) => delete c.title);
  api.followUp = { network: "timeout" };
  next(w);
  assert.equal((await poll(w, d)).body.state, "fixing");
  assert.deepEqual((await readGift(w.gifts, d.giftId))?.sessions.map((s) => s.kind), ["build"]);
  // The fix had reached Netlify after all: its session shows up and ends done, still failing.
  api.sessions = [fakeSession({ state: "done", deploy_url: PREVIEW }), fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8f1", state: "done", deploy_url: PREVIEW })];
  next(w);
  assert.equal((await poll(w, d)).body.state, "checking");
  assert.deepEqual((await readGift(w.gifts, d.giftId))?.sessions.map((s) => s.kind), ["build", "fix"]);
  next(w);
  assert.equal((await poll(w, d)).body.state, "needs_help");
  assert.equal(fixRequests(w).length, 1);

  // Even if the session list couldn't be read as the run ended, an earlier failure in the run means no second fix.
  const v = world();
  const second = await checking(v);
  v.preview.serveGift(second.d.giftId, 0, (c) => delete c.title);
  second.api.followUp = { network: "timeout" };
  next(v);
  assert.equal((await poll(v, second.d)).body.state, "fixing");
  const record = (await readGift(v.gifts, second.d.giftId))!;
  await v.gifts.setJSON(second.d.giftId, { ...record, state: "checking", lastRead: null });
  second.api.sessions = [fakeSession({ state: "done", deploy_url: PREVIEW }), fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8f1", state: "done", deploy_url: PREVIEW })];
  next(v);
  assert.equal((await poll(v, second.d)).body.state, "needs_help");
  assert.equal(fixRequests(v).length, 1);
});

test("right after a fix request the run can still read done: the gift waits for the fix's own session to end", async () => {
  const w = world();
  const { d, api } = await checking(w);
  w.preview.serveGift(d.giftId, 0, (c) => delete c.title);
  next(w);
  assert.equal((await poll(w, d)).body.state, "fixing");
  const checks = w.preview.requests.length;
  // The run still reads done and the fix's session isn't listed yet, then it is listed but still new.
  next(w);
  assert.equal((await poll(w, d)).body.state, "fixing");
  api.sessions = [fakeSession({ state: "done", deploy_url: PREVIEW }), fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8f1", state: "new" })];
  next(w);
  assert.equal((await poll(w, d)).body.state, "fixing");
  assert.equal(w.preview.requests.length, checks, "no check on the old preview");
  // The fix ends: now the check runs on it, and the fixed gift passes.
  w.preview.serveGift(d.giftId);
  api.sessions = [fakeSession({ state: "done", deploy_url: PREVIEW }), fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8f1", state: "done", deploy_url: PREVIEW })];
  next(w);
  assert.equal((await poll(w, d)).body.state, "checking");
  next(w);
  assert.equal((await poll(w, d)).body.state, "ready");

  // A fix that never shows up: after the grace period the gift needs a hand, with no second fix.
  const v = world();
  const second = await checking(v);
  v.preview.serveGift(second.d.giftId, 0, (c) => delete c.title);
  second.api.followUp = { network: "timeout" };
  next(v);
  assert.equal((await poll(v, second.d)).body.state, "fixing");
  next(v, 60);
  assert.equal((await poll(v, second.d)).body.state, "fixing");
  next(v, FIX_GRACE_MS / 1000);
  assert.equal((await poll(v, second.d)).body.state, "checking");
  next(v);
  assert.equal((await poll(v, second.d)).body.state, "needs_help");
  assert.equal(fixRequests(v).length, 1);
});

test("broken content gets one fix, and a fixed gift passes and is ready", async () => {
  const w = world();
  const { d, api } = await checking(w);
  w.preview.serveGift(d.giftId, 0, (c) => {
    delete c.title;
    c.giftId = "00000000-0000-4000-8000-000000000000";
  });
  w.preview.files.set("/gift/game.js", { status: 200, body: "export function start(stage, api) { document.body.innerHTML = '<b>hi</b>'; }" });
  next(w);
  assert.equal((await poll(w, d)).body.state, "fixing");
  const prompt = (fixRequests(w)[0]!.body as { prompt: string }).prompt;
  for (const note of ["content.json: title is missing", "content.json: giftId is not this gift's ID", "game.js: line 1: \\\"innerHTML\\\" writes HTML", "game.js: line 1: \\\"document\\\" reaches the page"]) {
    assert.ok(prompt.includes(note), note);
  }
  assert.deepEqual((await readGift(w.gifts, d.giftId))?.buildCheck?.failures, ["content", "game"]);

  w.preview.serveGift(d.giftId);
  api.sessions = [fakeSession({ state: "done", deploy_url: PREVIEW }), fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8f1", state: "done", deploy_url: PREVIEW })];
  next(w);
  assert.equal((await poll(w, d)).body.state, "checking");
  next(w);
  const ready = await poll(w, d);
  assert.equal(ready.body.state, "ready");
  assert.deepEqual((await readGift(w.gifts, d.giftId))?.buildCheck, { at: w.status.now.toISOString(), sessionId: "6b13a0c1d2e3f4a5b6c7d8f1", passed: true, failures: [] });
});

test("the check never passes on its own error: an unreadable diff, a missing file or a silent preview fails it", async () => {
  for (const breakIt of [
    (_w: World, api: { diff: unknown }) => void (api.diff = { status: 500, body: { error_code: "internal" } }),
    (w: World) => void w.preview.files.delete("/gift/content.json"),
    (w: World) => void w.preview.files.set("/", { network: "timeout" }),
    (w: World) => void w.preview.files.set("/gift/game.js", { status: 200, body: "x".repeat(90 * 1024) }),
    (_w: World, api: { diff: unknown }) => void (api.diff = { status: 404, body: null }),
  ]) {
    const w = world();
    const { d, api } = await checking(w);
    w.preview.serveGift(d.giftId);
    breakIt(w, api);
    next(w);
    const res = await poll(w, d);
    assert.equal(res.body.state, "fixing", breakIt.toString());
    assert.equal((await readGift(w.gifts, d.giftId))?.buildCheck?.passed, false);
  }
});

test("a preview that failed to deploy fails the check; one on another origin is never fetched", async () => {
  const w = world();
  const { d } = await checking(w);
  w.fake.fallback = { status: 200, body: fakeRun({ state: "done", preview_state: "error", latest_session_deploy_url: PREVIEW }) };
  next(w);
  assert.equal((await poll(w, d)).body.state, "fixing");
  assert.match((fixRequests(w)[0]!.body as { prompt: string }).prompt, /preview: the gift's preview didn't deploy/);
  assert.deepEqual(w.preview.requests, []);

  const v = world();
  const other = await checking(v);
  v.fake.fallback = { status: 200, body: fakeRun({ state: "done", preview_state: "ready", latest_session_deploy_url: "https://evil.example/" }) };
  next(v);
  assert.equal((await poll(v, other.d)).body.state, "fixing");
  assert.deepEqual(v.preview.requests, [], "the check reads only the template's own origin");
});

test("a fix request the API refuses for now is asked again later; one it can't take needs a hand", async () => {
  const w = world();
  const { d, api } = await checking(w);
  w.preview.serveGift(d.giftId, 0, (c) => delete c.title);
  api.followUp = apiError(409, "active_session_exists");
  next(w);
  assert.equal((await poll(w, d)).body.state, "checking");
  assert.equal(w.caps.data.has(`gift/${d.giftId}/session/6b13a0c1d2e3f4a5b6c7d8f0/fix`), false, "the fix claim went back");
  api.followUp = { status: 200, body: fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8f1", state: "new" }) };
  next(w);
  assert.equal((await poll(w, d)).body.state, "fixing");
  assert.equal(fixRequests(w).length, 2);

  const v = world();
  const second = await checking(v);
  v.preview.serveGift(second.d.giftId, 0, (c) => delete c.title);
  second.api.followUp = apiError(409, "follow_up_unavailable");
  next(v);
  const help = await poll(v, second.d);
  assert.deepEqual([help.body.state, help.body.message], ["needs_help", STATUS_MESSAGES.config]);

  const u = world();
  const third = await checking(u);
  u.preview.serveGift(third.d.giftId, 0, (c) => delete c.title);
  third.api.followUp = apiError(429, "ai_credit_limit_reached");
  next(u);
  const resting = await poll(u, third.d);
  assert.deepEqual([resting.body.state, resting.body.message], ["needs_help", STATUS_MESSAGES.restingFix]);
  assert.ok(u.caps.data.has("resting"));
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
