// POST /api/gifts/{id}/tweak: the giver's change in plain words (netlify/lib/tweak.mts, tweakGift).

import type { Config, Context } from "@netlify/functions";
import { tweakDepsFor } from "../lib/deps.mts";
import { tweakGift } from "../lib/tweak.mts";

export default async (req: Request, context: Context) => tweakGift(req, tweakDepsFor(context), context.params.giftId ?? "");

export const config: Config = {
  path: "/api/gifts/:giftId/tweak",
  method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 10 },
};
