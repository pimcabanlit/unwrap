// GET /api/samples: the sample gifts for the home page's tiangge (netlify/lib/links.mts, listSamples): each
// live sample in SAMPLE_GIFT_TOKENS with its link and the box its reveal draws. Read-only and public: the
// sample links are public by design.

import type { Config, Context } from "@netlify/functions";
import { linkDepsFor } from "../lib/deps.mts";
import { listSamples } from "../lib/links.mts";

export default async (_req: Request, context: Context) => listSamples(linkDepsFor(context));

export const config: Config = {
  path: "/api/samples",
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 60 },
};
