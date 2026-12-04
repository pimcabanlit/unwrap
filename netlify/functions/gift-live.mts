// GET /api/gifts/{giftId}/live: the gift template asks whether it may open (netlify/lib/drafts.mts,
// giftLive). Read-only, with CORS for the template's own origins only.

import type { Config, Context } from "@netlify/functions";
import { depsFor } from "../lib/deps.mts";
import { giftLive } from "../lib/drafts.mts";

export default async (req: Request, context: Context) => giftLive(req, depsFor(context), context.params.giftId ?? "");

export const config: Config = {
  path: "/api/gifts/:giftId/live",
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 120 },
};
