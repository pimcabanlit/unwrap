// Netlify Server (docs/build-plan.md, Phase 5, task 2): one path, GET /api/gifts/{id}/stream, the live
// elf. Everything else stays with the functions, the rewrites and the static files, which Netlify
// routes before the server. The stream runs the polling function's own status code
// (netlify/lib/stream.mts), so the Agent Runners token is still read only by netlify/lib/agent-runners.mts.

import type { Config, Context } from "@netlify/server";
import { statusDepsFor } from "../lib/deps.mts";
import { problem } from "../lib/http.mts";
import { giftStatus } from "../lib/status.mts";
import { giftStream, waitFor } from "../lib/stream.mts";

const STREAM_PATH = /^\/api\/gifts\/([^/]+)\/stream$/;

export default async (req: Request, context: Context): Promise<Response> => {
  const match = STREAM_PATH.exec(new URL(req.url).pathname);
  if (!match || req.method !== "GET") return problem(404, "not_found", "Nothing here.");
  const giftId = match[1]!;
  // Fresh settings and clock for every ask, as each poll of the status function gets.
  return giftStream({ ask: () => giftStatus(req, statusDepsFor(context), giftId), wait: waitFor, clock: Date.now }, req.signal);
};

export const config: Config = { path: "/api/gifts/:giftId/stream" };
