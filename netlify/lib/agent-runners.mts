// The Agent Runners module (docs/architecture.md, The Agent Runners module). It is the only code in
// Unwrap that reads the Netlify token or calls api.netlify.com, and only functions import it, so the
// browser never sees either. Each operation is checked against Netlify's OpenAPI spec (swagger.yml in
// netlify/open-api, v2.65.0, checked Dec 5): createSiteAgentRunner, getAgentRunner, stopAgentRunner,
// listAgentRunnerSessions and answerAgentRunnerSession.
//
// Every refusal becomes a Failure with a kind the gift functions map to a gift state and a plain
// message (REVIEW.md, rule 9: no error is dropped). Log lines carry the operation, the status, the
// error code and the gift's ID: never the token, a request header, the prompt or the answers.

export const NETLIFY_API = "https://api.netlify.com/api/v1";

export type Effort = "low" | "medium" | "high";

export type RunnerSettings = {
  /** UNWRAP_NETLIFY_TOKEN. Never logged, never in a response. */
  token: string;
  /** TEMPLATE_SITE_ID: the gift template's site. */
  siteId: string;
  /** TEMPLATE_DEPLOY_ID: the template's Netlify Drop deploy that every gift run starts from. */
  deployId: string;
  agent: string;
  model: string;
  effort: Effort;
};

/** What a failure means for the gift (docs/architecture.md, the errors table). */
export type FailureKind =
  /** 429 concurrency_limit_reached: the team's run slots are full; queue the gift. */
  | "queue"
  /** 429 ai_credit_limit_reached or ai_credit_limit_exceeded, 403 ai_credit_limit_disabled. */
  | "resting"
  /** 403 plan_not_eligible, 404, 422 deploy_zip_unavailable, 400: a setting or the template is wrong. */
  | "config"
  /** 401: the token is wrong or expired. Never retried. */
  | "unauthorized"
  /** 409 active_session_exists: a session is still running; wait and poll again. */
  | "busy"
  /** 409 follow_up_unavailable: the run takes no more sessions. */
  | "no_follow_up"
  /** 5xx, a network error or a timeout, after the retries a call allows. The request may have reached Netlify. */
  | "unavailable";

export type Failure = { kind: FailureKind; status: number; code: string };
export type Result<T> = { ok: true; value: T } | { ok: false; failure: Failure };

/** The parts of a run Unwrap uses (definitions/agentRunner in the spec). */
export type Run = {
  id: string;
  /** new, running, await_input, interrupted, error, done, cancelled or archived. */
  state: string;
  currentTask: string | null;
  previewState: string | null;
  latestSessionDeployId: string | null;
  latestSessionDeployUrl: string | null;
  hasResultDiff: boolean;
  /** When the run, and its active session, began (the run's time limit counts from the session). */
  createdAt: string | null;
  activeSessionCreatedAt: string | null;
};

/** The parts of a session Unwrap uses (definitions/agentRunnerSession). */
export type Session = {
  id: string;
  state: string;
  createdAt: string | null;
  creditsUsed: number;
  deployId: string | null;
  deployUrl: string | null;
  /** Reference IDs of the interactions waiting on an answer (a pending one pauses the session). */
  pending: string[];
};

/** What a skipped question tells the agent (docs/architecture.md, How one gift flows, step 5). */
export const SKIP_INSTRUCTION = "Decide yourself and note your choice.";

export type RunnerEnv = {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  log: (line: string) => void;
  /** Milliseconds since some fixed point, to keep a call and its retries inside the function's time. */
  clock: () => number;
};

export const defaultEnv = (): RunnerEnv => ({
  fetch: (input, init) => fetch(input, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log: (line) => console.log(line),
  clock: () => Date.now(),
});

/** Waits before the second and third try of a call that may be retried (architecture.md: 1 s, then 4 s). */
export const RETRY_DELAYS_MS = [1000, 4000] as const;
/** One try's limit. */
export const ATTEMPT_TIMEOUT_MS = 6000;
/** A call and its retries end within this, so the function answers before Netlify's own limit. */
export const CALL_BUDGET_MS = 8500;

const CREDIT_CODES = new Set(["ai_credit_limit_reached", "ai_credit_limit_exceeded", "ai_credit_limit_disabled"]);
const CONFIG_CODES = new Set(["plan_not_eligible", "deploy_not_found", "deploy_zip_unavailable", "prompt_required", "invalid_request"]);

/** The failure kind for an error response, or "retry" for one a later try may get past. */
export function classify(status: number, code: string): FailureKind | "retry" {
  if (status === 401) return "unauthorized";
  if (status === 429 && code === "concurrency_limit_reached") return "queue";
  if (CREDIT_CODES.has(code)) return "resting";
  if (status === 409 && code === "active_session_exists") return "busy";
  if (status === 409 && code === "follow_up_unavailable") return "no_follow_up";
  if (status >= 500 || status === 429) return "retry"; // 429 without a known code: Netlify's own rate limit
  if (CONFIG_CODES.has(code) || (status >= 400 && status < 500)) return "config";
  return "retry";
}

const text = (v: unknown, max = 2048): string | null => (typeof v === "string" && v.length > 0 ? v.slice(0, max) : null);
const RUN_ID = /^[A-Za-z0-9_-]{1,100}$/;

/** A run from the API's JSON, or null when it doesn't look like one. */
export function readRun(body: unknown): Run | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.id !== "string" || !RUN_ID.test(b.id) || typeof b.state !== "string") return null;
  return {
    id: b.id,
    state: b.state.slice(0, 40),
    currentTask: text(b.current_task),
    previewState: text(b.preview_state, 40),
    latestSessionDeployId: text(b.latest_session_deploy_id, 100),
    latestSessionDeployUrl: text(b.latest_session_deploy_url, 300),
    hasResultDiff: b.has_result_diff === true,
    createdAt: time(b.created_at),
    activeSessionCreatedAt: time(b.active_session_created_at),
  };
}

const time = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
const REF_ID = /^[A-Za-z0-9_.:-]{1,100}$/;

/** A session from the API's JSON, or null when it doesn't look like one. */
export function readSession(body: unknown): Session | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.id !== "string" || !RUN_ID.test(b.id) || typeof b.state !== "string") return null;
  const usage = b.usage as { total_credits_cost?: unknown } | null | undefined;
  const credits = typeof usage?.total_credits_cost === "number" && Number.isFinite(usage.total_credits_cost) && usage.total_credits_cost >= 0 ? usage.total_credits_cost : 0;
  const pending: string[] = [];
  if (typeof b.interactions === "object" && b.interactions !== null) {
    for (const [ref, value] of Object.entries(b.interactions as Record<string, unknown>)) {
      if (REF_ID.test(ref) && (value as { status?: unknown } | null)?.status === "pending") pending.push(ref);
    }
  }
  return {
    id: b.id,
    state: b.state.slice(0, 40),
    createdAt: time(b.created_at),
    creditsUsed: credits,
    deployId: text(b.deploy_id, 100),
    deployUrl: text(b.deploy_url, 300),
    pending,
  };
}

type Call = {
  op: string; method: "GET" | "POST" | "DELETE"; path: string; body?: unknown; giftId: string; retry: boolean;
  /** Read the answer as text of at most this many bytes, instead of JSON. */
  text?: number;
  /** A 404 is an answer (an empty one), not an error. */
  notFoundEmpty?: boolean;
};

/** The most of a run's diff the build check reads; a larger diff fails the check. */
export const DIFF_MAX_BYTES = 512 * 1024;

/** A response's body as text, or null when it is longer than `max` bytes. */
export async function readCapped(res: Response, max: number): Promise<string | null> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

export class AgentRunners {
  readonly #settings: RunnerSettings;
  readonly #env: RunnerEnv;

  constructor(settings: RunnerSettings, env: RunnerEnv = defaultEnv()) {
    this.#settings = settings;
    this.#env = env;
  }

  /**
   * createSiteAgentRunner: start a gift's run from the template's Drop deploy. Never retried: a create
   * that timed out or got a 5xx may still have started a run, and a second try could start another and
   * spend twice (REVIEW.md, rule 2). The caller treats "unavailable" as a run that may exist.
   */
  async startRun(giftId: string, prompt: string): Promise<Result<Run>> {
    const s = this.#settings;
    const body = { prompt, deploy_id: s.deployId, agent: s.agent, model: s.model, effort: s.effort };
    return this.#runCall({ op: "createSiteAgentRunner", method: "POST", path: `/sites/${encodeURIComponent(s.siteId)}/agent_runners`, body, giftId, retry: false });
  }

  /** getAgentRunner: a run's state, current task and preview. Retried at most twice. */
  async getRun(giftId: string, runId: string): Promise<Result<Run>> {
    if (!RUN_ID.test(runId)) return { ok: false, failure: { kind: "config", status: 0, code: "bad_run_id" } };
    return this.#runCall({ op: "getAgentRunner", method: "GET", path: `/agent_runners/${runId}`, giftId, retry: true });
  }

  /**
   * stopAgentRunner: stop a run that passed its time limit. 202 with no body; the sessions are
   * `cancelled` before it returns. Retried like a read: stopping twice does no harm.
   */
  async stopRun(giftId: string, runId: string): Promise<Result<null>> {
    if (!RUN_ID.test(runId)) return { ok: false, failure: { kind: "config", status: 0, code: "bad_run_id" } };
    const result = await this.#call({ op: "stopAgentRunner", method: "POST", path: `/agent_runners/${runId}/stop`, giftId, retry: true });
    return result.ok ? { ok: true, value: null } : result;
  }

  /**
   * archiveAgentRunner, for a takedown: the run is archived (`archived` from then on). Retried at most
   * twice; a 404 means it is gone already.
   */
  async archiveRun(giftId: string, runId: string): Promise<Result<null>> {
    if (!RUN_ID.test(runId)) return { ok: false, failure: { kind: "config", status: 0, code: "bad_run_id" } };
    const result = await this.#call({ op: "archiveAgentRunner", method: "POST", path: `/agent_runners/${runId}/archive`, giftId, retry: true, notFoundEmpty: true });
    return result.ok ? { ok: true, value: null } : result;
  }

  /**
   * deleteSiteDeploy, for a takedown: one of the gift's session deploys, on the template's site only, so
   * no deploy of another project can be named, and never the template deploy runs start from. Retried at most twice; a 404 means it is gone already.
   */
  async deleteDeploy(giftId: string, deployId: string): Promise<Result<null>> {
    if (!RUN_ID.test(deployId)) return { ok: false, failure: { kind: "config", status: 0, code: "bad_deploy_id" } };
    // Never the template's own deploy, which every run starts from.
    if (deployId === this.#settings.deployId) return { ok: false, failure: { kind: "config", status: 0, code: "template_deploy" } };
    const site = encodeURIComponent(this.#settings.siteId);
    const result = await this.#call({ op: "deleteSiteDeploy", method: "DELETE", path: `/sites/${site}/deploys/${deployId}`, giftId, retry: true, notFoundEmpty: true });
    return result.ok ? { ok: true, value: null } : result;
  }

  /** listAgentRunnerSessions: a run's sessions, oldest first. Retried at most twice. */
  async listSessions(giftId: string, runId: string): Promise<Result<Session[]>> {
    if (!RUN_ID.test(runId)) return { ok: false, failure: { kind: "config", status: 0, code: "bad_run_id" } };
    const result = await this.#call({ op: "listAgentRunnerSessions", method: "GET", path: `/agent_runners/${runId}/sessions?order_by=asc&per_page=20`, giftId, retry: true });
    if (!result.ok) return result;
    if (!Array.isArray(result.value)) return { ok: false, failure: { kind: "unavailable", status: 200, code: "bad_response" } };
    return { ok: true, value: result.value.map(readSession).filter((s): s is Session => s !== null) };
  }

  /**
   * answerAgentRunnerSession: skip a pending question with the fixed instruction, never the giver's
   * words. Not retried: a skip that reached Netlify answers 422 interaction_not_pending the second time.
   */
  async skipQuestion(giftId: string, runId: string, sessionId: string, refId: string): Promise<Result<null>> {
    if (!RUN_ID.test(runId) || !RUN_ID.test(sessionId) || !REF_ID.test(refId)) {
      return { ok: false, failure: { kind: "config", status: 0, code: "bad_id" } };
    }
    const result = await this.#call({
      op: "answerAgentRunnerSession", method: "POST", path: `/agent_runners/${runId}/sessions/${sessionId}/answers`,
      body: { refId, skipped: true, instruction: SKIP_INSTRUCTION }, giftId, retry: false,
    });
    return result.ok ? { ok: true, value: null } : result;
  }

  /**
   * getAgentRunnerDiff: the run's changes as a unified diff, for the build check. `""` when the run has
   * no changes (404). Retried at most twice. A diff over DIFF_MAX_BYTES fails as `diff_too_large`.
   */
  async getDiff(giftId: string, runId: string): Promise<Result<string>> {
    if (!RUN_ID.test(runId)) return { ok: false, failure: { kind: "config", status: 0, code: "bad_run_id" } };
    const result = await this.#call({
      op: "getAgentRunnerDiff", method: "GET", path: `/agent_runners/${runId}/diff?strip_binary=true`, giftId, retry: true,
      text: DIFF_MAX_BYTES, notFoundEmpty: true,
    });
    if (!result.ok) return result;
    return typeof result.value === "string" ? { ok: true, value: result.value } : { ok: false, failure: { kind: "unavailable", status: 200, code: "bad_response" } };
  }

  /**
   * createAgentRunnerSession: a follow-up session on the run (a tweak, or the build check's one fix
   * request). Never retried, like a start: a second try could start a second session and spend twice.
   */
  async followUp(giftId: string, runId: string, prompt: string): Promise<Result<Session>> {
    if (!RUN_ID.test(runId)) return { ok: false, failure: { kind: "config", status: 0, code: "bad_run_id" } };
    const s = this.#settings;
    const result = await this.#call({
      op: "createAgentRunnerSession", method: "POST", path: `/agent_runners/${runId}/sessions`,
      body: { prompt, agent: s.agent, model: s.model }, giftId, retry: false,
    });
    if (!result.ok) return result;
    const session = readSession(result.value);
    if (!session) {
      this.#env.log(`agent-runners: createAgentRunnerSession answered without a session (gift ${giftId})`);
      return { ok: false, failure: { kind: "unavailable", status: 200, code: "bad_response" } };
    }
    return { ok: true, value: session };
  }

  async #runCall(call: Call): Promise<Result<Run>> {
    const result = await this.#call(call);
    if (!result.ok) return result;
    const run = readRun(result.value);
    if (!run) {
      this.#env.log(`agent-runners: ${call.op} answered without a run (gift ${call.giftId})`);
      return { ok: false, failure: { kind: "unavailable", status: 200, code: "bad_response" } };
    }
    return { ok: true, value: run };
  }

  async #call(call: Call): Promise<Result<unknown>> {
    const { fetch, sleep, log, clock } = this.#env;
    const started = clock();
    const tries = call.retry ? RETRY_DELAYS_MS.length + 1 : 1;
    let last: Failure = { kind: "unavailable", status: 0, code: "network" };
    for (let attempt = 0; attempt < tries; attempt++) {
      if (attempt > 0) {
        const delay = RETRY_DELAYS_MS[attempt - 1]!;
        if (clock() - started + delay + 1000 > CALL_BUDGET_MS) break;
        await sleep(delay);
      }
      const timeout = Math.max(1000, Math.min(ATTEMPT_TIMEOUT_MS, CALL_BUDGET_MS - (clock() - started)));
      let res: Response;
      try {
        res = await fetch(`${NETLIFY_API}${call.path}`, {
          method: call.method,
          headers: {
            authorization: `Bearer ${this.#settings.token}`,
            accept: call.text ? "text/plain" : "application/json",
            ...(call.body === undefined ? {} : { "content-type": "application/json" }),
          },
          body: call.body === undefined ? undefined : JSON.stringify(call.body),
          signal: AbortSignal.timeout(timeout),
          redirect: "error",
        });
      } catch (err) {
        const code = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError") ? "timeout" : "network";
        last = { kind: "unavailable", status: 0, code };
        log(`agent-runners: ${call.op} ${code} (gift ${call.giftId}, try ${attempt + 1})`);
        continue;
      }
      if (call.notFoundEmpty && res.status === 404) {
        log(`agent-runners: ${call.op} 404 (gift ${call.giftId})`);
        return { ok: true, value: "" };
      }
      if (res.ok && call.text) {
        const text = await readCapped(res, call.text).catch(() => undefined);
        if (text === undefined) {
          last = { kind: "unavailable", status: res.status, code: "network" };
          continue;
        }
        if (text === null) {
          log(`agent-runners: ${call.op} too large (gift ${call.giftId})`);
          return { ok: false, failure: { kind: "config", status: res.status, code: "diff_too_large" } };
        }
        log(`agent-runners: ${call.op} ${res.status} (gift ${call.giftId})`);
        return { ok: true, value: text };
      }
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      if (res.ok) {
        log(`agent-runners: ${call.op} ${res.status} (gift ${call.giftId})`);
        return { ok: true, value: body };
      }
      const raw = (body as { error_code?: unknown } | null)?.error_code;
      const code = typeof raw === "string" && /^[a-z_]{1,60}$/.test(raw) ? raw : "none";
      const kind = classify(res.status, code);
      log(`agent-runners: ${call.op} ${res.status} ${code} (gift ${call.giftId}, try ${attempt + 1})`);
      if (kind !== "retry") return { ok: false, failure: { kind, status: res.status, code } };
      last = { kind: "unavailable", status: res.status, code };
    }
    return { ok: false, failure: last };
  }
}

const EFFORTS: readonly Effort[] = ["low", "medium", "high"];

/**
 * The module for this deploy's settings, or null while any of them is missing: then nothing can start a
 * run, and the page says Tala's bench opens soon. `get` is Netlify.env.get in a function.
 */
export function runnerFromSettings(get: (name: string) => string | undefined, env?: RunnerEnv): AgentRunners | null {
  const token = get("UNWRAP_NETLIFY_TOKEN");
  const siteId = get("TEMPLATE_SITE_ID");
  const deployId = get("TEMPLATE_DEPLOY_ID");
  if (!token || !siteId || !deployId) return null;
  const effort = (get("GIFT_EFFORT") ?? "low") as Effort;
  return new AgentRunners(
    {
      token,
      siteId,
      deployId,
      agent: get("GIFT_AGENT") || "claude",
      model: get("GIFT_MODEL") || "claude-haiku-5-5",
      effort: EFFORTS.includes(effort) ? effort : "low",
    },
    env,
  );
}
