// POST /api/reveal/note: the recipient's thank-you note to the giver, with the link's token in the body
// (netlify/lib/notes.mts, sendNote). The token travels in the body, never in this function's URL.

import type { Config, Context } from "@netlify/functions";
import { linkDepsFor } from "../lib/deps.mts";
import { sendNote } from "../lib/notes.mts";

export default async (req: Request, context: Context) => sendNote(req, linkDepsFor(context));

export const config: Config = {
  path: "/api/reveal/note",
  method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 10 },
};
