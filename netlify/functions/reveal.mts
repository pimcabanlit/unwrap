// POST /api/reveal: the reveal page sends the token from its address and gets what the box needs
// (netlify/lib/links.mts, revealGift). The token travels in the body, never in this function's URL.

import type { Config, Context } from "@netlify/functions";
import { linkDepsFor } from "../lib/deps.mts";
import { revealGift } from "../lib/links.mts";

export default async (req: Request, context: Context) => revealGift(req, linkDepsFor(context));

export const config: Config = {
  path: "/api/reveal",
  method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 30 },
};
