// The Agent Runners module against a fake of the API: what it sends, how each error the spec lists maps
// to a gift outcome (docs/architecture.md, the errors table), the bounded retries, and logs that never
// carry the token or the prompt. No real run, no token, no credits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { AgentRunners, classify, runnerFromSettings, type RunnerSettings } from "../../netlify/lib/agent-runners.mts";
import { apiError, FakeAgentRunners, fakeRun, RUN_ID } from "./support/fake-agent-runners.mts";

const SETTINGS: RunnerSettings = {
  token: "test-token-not-a-real-one", siteId: "template-site-id", deployId: "template-deploy-id",
  agent: "claude", model: "claude-haiku-5-5", effort: "low",
};
const GIFT = "3f0c8a2e-5b7d-4c1a-9e6f-2d4b8a7c1e90";
const PROMPT = "# Build one gift\n<gift-answers>{\"recipientName\": \"Lola Ising\"}</gift-answers>";

const make = (fake: FakeAgentRunners) => new AgentRunners(SETTINGS, fake.env());

test("startRun sends createSiteAgentRunner: the template's deploy, the agent, the model, low effort, the token as a bearer", async () => {
  const fake = new FakeAgentRunners();
  const result = await make(fake).startRun(GIFT, PROMPT);
  assert.deepEqual(result, {
    ok: true,
    value: { id: RUN_ID, state: "new", currentTask: null, previewState: null, latestSessionDeployId: null, latestSessionDeployUrl: null, hasResultDiff: false,
      createdAt: "2026-12-05T09:30:01.000Z", activeSessionCreatedAt: null },
  });
  assert.equal(fake.requests.length, 1);
  const [sent] = fake.requests;
  assert.equal(sent!.method, "POST");
  assert.equal(sent!.url, "https://api.netlify.com/api/v1/sites/template-site-id/agent_runners");
  assert.equal(sent!.headers.authorization, `Bearer ${SETTINGS.token}`);
  assert.equal(sent!.headers["content-type"], "application/json");
  assert.deepEqual(sent!.body, { prompt: PROMPT, deploy_id: "template-deploy-id", agent: "claude", model: "claude-haiku-5-5", effort: "low" });
});

test("getRun reads getAgentRunner and keeps only the fields Unwrap uses", async () => {
  const fake = new FakeAgentRunners().then({
    status: 200,
    body: fakeRun({
      state: "running", current_task: "Writing the game", preview_state: "building",
      latest_session_deploy_id: "d1", latest_session_deploy_url: "https://d1--unwrap-gifts-pim.netlify.app", has_result_diff: true,
      active_session_created_at: "2026-12-05T09:30:04.000Z",
    }),
  });
  const result = await make(fake).getRun(GIFT, RUN_ID);
  assert.ok(result.ok);
  assert.equal(fake.requests[0]!.method, "GET");
  assert.equal(fake.requests[0]!.url, `https://api.netlify.com/api/v1/agent_runners/${RUN_ID}`);
  assert.equal(fake.requests[0]!.body, null);
  assert.deepEqual(result.value, {
    id: RUN_ID, state: "running", currentTask: "Writing the game", previewState: "building",
    latestSessionDeployId: "d1", latestSessionDeployUrl: "https://d1--unwrap-gifts-pim.netlify.app", hasResultDiff: true,
    createdAt: "2026-12-05T09:30:01.000Z", activeSessionCreatedAt: "2026-12-05T09:30:04.000Z",
  });
  assert.equal(JSON.stringify(result.value).includes("someone@example.com"), false, "the run's user is never kept");
});

test("every error the spec lists for a start maps to its row of the errors table", async () => {
  const rows: Array<[number, string, string]> = [
    [429, "concurrency_limit_reached", "queue"],
    [429, "ai_credit_limit_reached", "resting"],
    [429, "ai_credit_limit_exceeded", "resting"],
    [403, "ai_credit_limit_disabled", "resting"],
    [403, "plan_not_eligible", "config"],
    [404, "deploy_not_found", "config"],
    [404, "deploy_zip_unavailable", "config"],
    [422, "deploy_zip_unavailable", "config"],
    [400, "prompt_required", "config"],
    [400, "invalid_request", "config"],
    [401, "none", "unauthorized"],
    [409, "active_session_exists", "busy"],
    [409, "follow_up_unavailable", "no_follow_up"],
  ];
  for (const [status, code, kind] of rows) {
    const fake = new FakeAgentRunners().then(apiError(status, code));
    const result = await make(fake).startRun(GIFT, PROMPT);
    assert.deepEqual(result, { ok: false, failure: { kind, status, code } }, `${status} ${code}`);
    assert.equal(fake.requests.length, 1, `${status} ${code} is never retried`);
  }
  assert.equal(classify(500, "none"), "retry");
  assert.equal(classify(429, "none"), "retry");
});

test("a start is never retried: a 5xx, a network error or a timeout may have started a run already", async () => {
  for (const answer of [apiError(500, "none"), apiError(503, "none"), { network: "fail" as const }, { network: "timeout" as const }]) {
    const fake = new FakeAgentRunners().then(answer);
    const result = await make(fake).startRun(GIFT, PROMPT);
    assert.equal(result.ok, false);
    assert.equal(!result.ok && result.failure.kind, "unavailable");
    assert.equal(fake.requests.length, 1);
    assert.deepEqual(fake.sleeps, []);
  }
});

test("a read is retried at most twice, after 1 and then 4 seconds, and a 401 never", async () => {
  const twice = new FakeAgentRunners().then(apiError(502, "none"), { network: "fail" }, { status: 200, body: fakeRun({ state: "running" }) });
  const ok = await make(twice).getRun(GIFT, RUN_ID);
  assert.equal(ok.ok, true);
  assert.equal(twice.requests.length, 3);
  assert.deepEqual(twice.sleeps, [1000, 4000]);

  const down = new FakeAgentRunners().then(apiError(500, "none"), apiError(500, "none"), apiError(500, "none"), { status: 200, body: fakeRun() });
  const failed = await make(down).getRun(GIFT, RUN_ID);
  assert.deepEqual(failed, { ok: false, failure: { kind: "unavailable", status: 500, code: "none" } });
  assert.equal(down.requests.length, 3, "three tries, never a fourth");

  const denied = new FakeAgentRunners().then(apiError(401, "none"));
  const refused = await make(denied).getRun(GIFT, RUN_ID);
  assert.equal(!refused.ok && refused.failure.kind, "unauthorized");
  assert.equal(denied.requests.length, 1);
});

test("retries stop inside the call's time budget, so the function answers before Netlify cuts it off", async () => {
  const slow = new FakeAgentRunners().then(apiError(503, "none"), apiError(503, "none"), apiError(503, "none"));
  slow.latency = 4000;
  const result = await make(slow).getRun(GIFT, RUN_ID);
  assert.equal(result.ok, false);
  assert.equal(slow.requests.length, 2, "two 4-second tries and the 1-second wait leave no room for a 4-second wait and a third");
  assert.deepEqual(slow.sleeps, [1000]);
});

test("an answer that isn't a run, and a run ID that isn't one, are refused without trusting them", async () => {
  const fake = new FakeAgentRunners().then({ status: 200, body: { id: "../../deploys/x", state: "new" } });
  const result = await make(fake).startRun(GIFT, PROMPT);
  assert.deepEqual(result, { ok: false, failure: { kind: "unavailable", status: 200, code: "bad_response" } });
  const none = new FakeAgentRunners();
  const bad = await make(none).getRun(GIFT, "../sites");
  assert.equal(!bad.ok && bad.failure.code, "bad_run_id");
  assert.equal(none.requests.length, 0);
});

test("log lines name the operation, the status, the code and the gift: never the token or the prompt", async () => {
  const fake = new FakeAgentRunners().then(apiError(429, "concurrency_limit_reached"), { network: "fail" });
  const runner = make(fake);
  await runner.startRun(GIFT, PROMPT);
  await runner.startRun(GIFT, PROMPT);
  await runner.getRun(GIFT, RUN_ID);
  assert.ok(fake.logs.length >= 3);
  assert.match(fake.logs[0]!, /^agent-runners: createSiteAgentRunner 429 concurrency_limit_reached \(gift 3f0c8a2e/);
  for (const line of fake.logs) {
    assert.equal(line.includes(SETTINGS.token), false);
    assert.equal(line.includes("Lola"), false);
    assert.equal(line.toLowerCase().includes("bearer"), false);
  }
});

test("the module exists only once every setting it needs is set; the agent, model and effort default to Pim's choice", () => {
  const all: Record<string, string> = { UNWRAP_NETLIFY_TOKEN: "t", TEMPLATE_SITE_ID: "s", TEMPLATE_DEPLOY_ID: "d" };
  for (const missing of Object.keys(all)) {
    const env = { ...all, [missing]: "" };
    assert.equal(runnerFromSettings((n) => env[n]), null, `no module without ${missing}`);
  }
  const fake = new FakeAgentRunners();
  const runner = runnerFromSettings((n) => ({ ...all, GIFT_EFFORT: "extreme" })[n], fake.env());
  assert.ok(runner);
  return runner.startRun(GIFT, PROMPT).then(() => {
    const body = fake.requests[0]!.body as Record<string, string>;
    assert.equal(body.agent, "claude");
    assert.equal(body.model, "claude-haiku-5-5");
    assert.equal(body.effort, "low", "an unknown effort falls back to low");
  });
});

async function sourceFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await sourceFiles(path)));
    else if (/\.(m?[jt]sx?|mts)$/.test(entry.name)) out.push(path);
  }
  return out;
}

test("only the module calls api.netlify.com or reads the token (REVIEW.md, rules 1 and 8)", async () => {
  const files = [...(await sourceFiles("src")), ...(await sourceFiles("netlify")), ...(await sourceFiles("shared")), ...(await sourceFiles("template"))];
  for (const file of files) {
    const text = await readFile(file, "utf8");
    if (file === join("netlify", "lib", "agent-runners.mts")) continue;
    assert.equal(text.includes("api.netlify.com"), false, `${file} names api.netlify.com`);
    assert.equal(text.includes("UNWRAP_NETLIFY_TOKEN"), false, `${file} reads the token`);
  }
  const src = await sourceFiles("src");
  for (const file of src) assert.equal((await readFile(file, "utf8")).includes("agent-runners"), false, `${file} imports the module into the page`);
});

test("stopRun, listSessions and skipQuestion send what the spec asks, and skipping is never retried", async () => {
  const SESSION = "6b13a0c1d2e3f4a5b6c7d8f0";
  const fake = new FakeAgentRunners().then(
    { status: 202, body: undefined },
    { status: 200, body: [
      { id: SESSION, state: "running", created_at: "2026-12-05T09:30:01Z", usage: { total_credits_cost: 1.5 }, deploy_url: null,
        interactions: { "q:1": { status: "pending", question: "Which colour?" }, "q:0": { status: "answered" }, "<bad>": { status: "pending" } } },
      { id: "not a session id", state: "running" },
    ] },
    apiError(500, "internal"),
  );
  const runner = make(fake);
  assert.deepEqual(await runner.stopRun(GIFT, RUN_ID), { ok: true, value: null });
  assert.equal(fake.requests[0]!.method, "POST");
  assert.equal(fake.requests[0]!.url, `https://api.netlify.com/api/v1/agent_runners/${RUN_ID}/stop`);

  const listed = await runner.listSessions(GIFT, RUN_ID);
  assert.equal(fake.requests[1]!.url, `https://api.netlify.com/api/v1/agent_runners/${RUN_ID}/sessions?order_by=asc&per_page=20`);
  assert.deepEqual(listed, { ok: true, value: [{
    id: SESSION, state: "running", createdAt: "2026-12-05T09:30:01.000Z", creditsUsed: 1.5, deployId: null, deployUrl: null, pending: ["q:1"],
  }] });
  assert.equal(JSON.stringify(listed).includes("Which colour"), false, "the agent's question is never kept");

  const skipped = await runner.skipQuestion(GIFT, RUN_ID, SESSION, "q:1");
  assert.equal(skipped.ok, false);
  assert.equal(fake.requests.length, 3, "a skip is sent once, whatever comes back");
  assert.equal(fake.requests[2]!.url, `https://api.netlify.com/api/v1/agent_runners/${RUN_ID}/sessions/${SESSION}/answers`);
  assert.deepEqual(fake.requests[2]!.body, { refId: "q:1", skipped: true, instruction: "Decide yourself and note your choice." });

  // Ids that don't look like the API's never reach a URL.
  assert.equal((await runner.skipQuestion(GIFT, RUN_ID, "../x", "q:1")).ok, false);
  assert.equal((await runner.stopRun(GIFT, "a/b")).ok, false);
  assert.equal(fake.requests.length, 3);
});
