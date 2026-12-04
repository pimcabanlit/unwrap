// GET /api/health: whether this deploy's functions run and its Blobs stores answer. Read-only: it
// reads one key that never exists, writes nothing and returns no gift data.

import type { Config, Context } from "@netlify/functions";
import { openStore, storeSuffix } from "../lib/stores.mts";

export default async (_req: Request, context: Context) => {
  const stores = storeSuffix(context.deploy?.context);
  const headers = { "cache-control": "no-store", "x-robots-tag": "noindex" };
  try {
    await openStore("gifts", context.deploy?.context).get("health-probe", { type: "json" });
    return Response.json({ ok: true, stores, blobs: "ok" }, { headers });
  } catch (err) {
    console.error("health: Blobs did not answer", err instanceof Error ? err.message : String(err));
    return Response.json({ ok: false, stores, blobs: "unreachable" }, { status: 503, headers });
  }
};

export const config: Config = {
  path: "/api/health",
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 30 },
};
