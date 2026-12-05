// A stand-in for Netlify's Agent Runners API (the operations the module calls, as the OpenAPI spec
// describes them), so the module and the start function are tested without a token, a run or a credit.
// It answers the module's fetch calls from a script of responses and records every request it got.

import type { RunnerEnv } from "../../../netlify/lib/agent-runners.mts";

export type FakeRequest = { method: string; url: string; headers: Record<string, string>; body: unknown };
/** One scripted answer: a status and JSON body, a status and plain text (the diff), or a thrown network error. */
export type FakeAnswer = { status: number; body?: unknown; text?: string } | { network: "fail" | "timeout" };

export const RUN_ID = "6b13a0c1d2e3f4a5b6c7d8e9";

/** A run as createSiteAgentRunner and getAgentRunner return it, with the fields the spec lists. */
export function fakeRun(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: RUN_ID,
    site_id: "template-site-id",
    state: "new",
    created_at: "2026-12-05T09:30:01.000Z",
    updated_at: "2026-12-05T09:30:01.000Z",
    title: "Build one gift",
    branch: "main",
    current_task: null,
    base_deploy_id: "template-deploy-id",
    has_result_diff: false,
    latest_session_deploy_id: null,
    latest_session_deploy_url: null,
    preview_state: null,
    user: { id: "u1", full_name: "Pim", email: "someone@example.com" },
    ...overrides,
  };
}

export const apiError = (status: number, code: string): FakeAnswer => ({ status, body: { code: status, message: code, error_code: code } });

export class FakeAgentRunners {
  requests: FakeRequest[] = [];
  sleeps: number[] = [];
  logs: string[] = [];
  answers: FakeAnswer[] = [];
  /** Answers by request before the script: return undefined to fall through to it. */
  route: ((req: FakeRequest) => FakeAnswer | undefined) | null = null;
  /** Answer used when the script is empty. */
  fallback: FakeAnswer = { status: 200, body: fakeRun() };
  time = 0;
  /** Milliseconds each request takes on the fake clock. */
  latency = 100;

  /** Script the next answers, in order. */
  then(...answers: FakeAnswer[]): this {
    this.answers.push(...answers);
    return this;
  }

  env(): RunnerEnv {
    return {
      fetch: async (input, init) => {
        const headers: Record<string, string> = {};
        new Headers(init?.headers).forEach((v, k) => (headers[k] = v));
        const raw = init?.body;
        this.requests.push({ method: init?.method ?? "GET", url: String(input), headers, body: typeof raw === "string" ? JSON.parse(raw) : raw ?? null });
        this.time += this.latency;
        const answer = this.route?.(this.requests.at(-1)!) ?? this.answers.shift() ?? this.fallback;
        if ("network" in answer) {
          const err = new Error(answer.network === "timeout" ? "The operation timed out." : "fetch failed");
          if (answer.network === "timeout") err.name = "TimeoutError";
          throw err;
        }
        if (answer.text !== undefined) return new Response(answer.text, { status: answer.status, headers: { "content-type": "text/plain" } });
        return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
          status: answer.status, headers: { "content-type": "application/json" },
        });
      },
      sleep: async (ms) => {
        this.sleeps.push(ms);
        this.time += ms;
      },
      log: (line) => this.logs.push(line),
      clock: () => this.time,
    };
  }
}

/** A session as listAgentRunnerSessions returns it. */
export function fakeSession(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "6b13a0c1d2e3f4a5b6c7d8f0",
    agent_runner_id: RUN_ID,
    state: "running",
    created_at: "2026-12-05T09:30:01.000Z",
    prompt: "# Build one gift",
    deploy_id: null,
    deploy_url: null,
    usage: { total_credits_cost: 0 },
    interactions: {},
    ...overrides,
  };
}

/** A run's diff that touches only the two gift files. */
export const GOOD_DIFF = [
  "diff --git a/gift/content.json b/gift/content.json",
  "--- a/gift/content.json",
  "+++ b/gift/content.json",
  "@@ -1 +1 @@",
  "-{}",
  "+{\"version\": 1}",
  "diff --git a/gift/game.js b/gift/game.js",
  "--- a/gift/game.js",
  "+++ b/gift/game.js",
  "@@ -1 +1 @@",
  "-export function start() {}",
  "+export function start(stage, api) {}",
  "",
].join("\n");
