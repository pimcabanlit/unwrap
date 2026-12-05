// GET /api/gifts/{giftId}/note: the giver reads the recipient's thank-you note on their own gift's page;
// only the edit cookie opens it (netlify/lib/notes.mts, readNote).

import type { Config, Context } from "@netlify/functions";
import { linkDepsFor } from "../lib/deps.mts";
import { readNote } from "../lib/notes.mts";

export default async (req: Request, context: Context) => readNote(req, linkDepsFor(context), context.params.giftId ?? "");

export const config: Config = {
  path: "/api/gifts/:giftId/note",
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 60 },
};
