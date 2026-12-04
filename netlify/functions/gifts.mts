// POST /api/gifts: save Tala's interview as a new draft (netlify/lib/drafts.mts, createDraft).

import type { Config, Context } from "@netlify/functions";
import { depsFor } from "../lib/deps.mts";
import { createDraft } from "../lib/drafts.mts";

export default async (req: Request, context: Context) => createDraft(req, depsFor(context));

export const config: Config = {
  path: "/api/gifts",
  method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 10 },
};
