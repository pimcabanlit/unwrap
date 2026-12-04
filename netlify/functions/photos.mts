// POST, GET and DELETE /api/photos/{giftId}/{n}: the giver's photos while the gift is a draft, behind
// its edit cookie (netlify/lib/drafts.mts: putPhoto, getDraftPhoto, deletePhoto).

import type { Config, Context } from "@netlify/functions";
import { depsFor } from "../lib/deps.mts";
import { deletePhoto, getDraftPhoto, putPhoto } from "../lib/drafts.mts";
import { methodNotAllowed } from "../lib/http.mts";

export default async (req: Request, context: Context) => {
  const giftId = context.params.giftId ?? "";
  const n = context.params.n ?? "";
  if (req.method === "POST") return putPhoto(req, depsFor(context), giftId, n);
  if (req.method === "GET") return getDraftPhoto(req, depsFor(context), giftId, n);
  if (req.method === "DELETE") return deletePhoto(req, depsFor(context), giftId, n);
  return methodNotAllowed();
};

export const config: Config = {
  path: "/api/photos/:giftId/:n",
  method: ["GET", "POST", "DELETE"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 40 },
};
