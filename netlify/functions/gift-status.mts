// GET /api/gifts/{id}/status: the making page's poll (netlify/lib/status.mts, giftStatus).

import type { Config, Context } from "@netlify/functions";
import { statusDepsFor } from "../lib/deps.mts";
import { giftStatus } from "../lib/status.mts";

export default async (req: Request, context: Context) => giftStatus(req, statusDepsFor(context), context.params.giftId ?? "");

export const config: Config = {
  path: "/api/gifts/:giftId/status",
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 60 },
};
