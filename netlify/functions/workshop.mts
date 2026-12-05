// GET /api/workshop: the home page's workshop sign (netlify/lib/workshop.mts): whether the bench is open,
// whether the elves are resting, and how many gifts wait in line. Read-only, public, counts only.

import type { Config, Context } from "@netlify/functions";
import { signDepsFor } from "../lib/deps.mts";
import { workshopSign } from "../lib/workshop.mts";

export default async (_req: Request, context: Context) => workshopSign(signDepsFor(context));

export const config: Config = {
  path: "/api/workshop",
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 60 },
};
