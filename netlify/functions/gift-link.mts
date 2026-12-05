// POST /api/gifts/{id}/link: wrap a ready gift and get its private link, once (netlify/lib/links.mts, makeLink).

import type { Config, Context } from "@netlify/functions";
import { linkDepsFor } from "../lib/deps.mts";
import { makeLink } from "../lib/links.mts";

export default async (req: Request, context: Context) => makeLink(req, linkDepsFor(context), context.params.giftId ?? "");

export const config: Config = {
  path: "/api/gifts/:giftId/link",
  method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 10 },
};
