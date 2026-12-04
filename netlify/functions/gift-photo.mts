// GET /api/gifts/{giftId}/photos/{n}?w= and /original: a live gift's photo for the template, resized
// through the Image CDN (netlify/lib/drafts.mts, giftPhoto). Read-only; 404 unless the gift is live.

import type { Config, Context } from "@netlify/functions";
import { depsFor } from "../lib/deps.mts";
import { giftPhoto } from "../lib/drafts.mts";

export default async (req: Request, context: Context) => {
  const original = new URL(req.url).pathname.endsWith("/original");
  return giftPhoto(req, depsFor(context), context.params.giftId ?? "", context.params.n ?? "", original);
};

export const config: Config = {
  path: ["/api/gifts/:giftId/photos/:n", "/api/gifts/:giftId/photos/:n/original"],
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 240 },
};
