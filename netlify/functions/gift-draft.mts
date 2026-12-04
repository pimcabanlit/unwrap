// GET, PUT and DELETE /api/gifts/{giftId}/draft: the giver's draft, behind its edit cookie
// (netlify/lib/drafts.mts: readDraft, updateDraft, deleteDraft).

import type { Config, Context } from "@netlify/functions";
import { depsFor } from "../lib/deps.mts";
import { deleteDraft, readDraft, updateDraft } from "../lib/drafts.mts";
import { methodNotAllowed } from "../lib/http.mts";

export default async (req: Request, context: Context) => {
  const giftId = context.params.giftId ?? "";
  if (req.method === "GET") return readDraft(req, depsFor(context), giftId);
  if (req.method === "PUT") return updateDraft(req, depsFor(context), giftId);
  if (req.method === "DELETE") return deleteDraft(req, depsFor(context), giftId);
  return methodNotAllowed();
};

export const config: Config = {
  path: "/api/gifts/:giftId/draft",
  method: ["GET", "PUT", "DELETE"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 40 },
};
