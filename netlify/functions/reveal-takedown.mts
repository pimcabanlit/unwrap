// POST /api/reveal/takedown: whoever holds the link takes the gift down with one tap
// (netlify/lib/links.mts, takeDown).

import type { Config, Context } from "@netlify/functions";
import { linkDepsFor } from "../lib/deps.mts";
import { takeDown } from "../lib/links.mts";

export default async (req: Request, context: Context) => takeDown(req, linkDepsFor(context));

export const config: Config = {
  path: "/api/reveal/takedown",
  method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 10 },
};
