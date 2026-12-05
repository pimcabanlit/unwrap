// POST /api/gifts/{id}/start: "Build it, Tala!" (netlify/lib/start.mts, startGift).

import type { Config, Context } from "@netlify/functions";
import { startDepsFor } from "../lib/deps.mts";
import { startGift } from "../lib/start.mts";

export default async (req: Request, context: Context) => startGift(req, startDepsFor(context), context.params.giftId ?? "");

export const config: Config = {
  path: "/api/gifts/:giftId/start",
  method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 10 },
};
