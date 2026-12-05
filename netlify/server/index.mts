// SPIKE 8 ONLY (docs/build-plan.md, Phase 5, task 1). Removed before the PR merges; task 2 replaces it.
// One path, GET /api/spike/stream: a few server-sent events that say, as yes or no, whether the server can
// read the environment and Blobs as the functions do. It never sends a value, a key or a token.

import type { Config, Context } from "@netlify/server";
import { openStore } from "../lib/stores.mts";

const started = Date.now();

function event(name: string, data: unknown): string {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

async function facts(context: Context) {
  const netlifyGlobal = typeof (globalThis as { Netlify?: unknown }).Netlify !== "undefined";
  const viaGlobal = netlifyGlobal ? Boolean(Netlify.env.get("UNWRAP_HASH_KEY")) : null;
  const viaProcess = Boolean(process.env.UNWRAP_HASH_KEY);
  let blobs: string;
  try {
    // A key that never exists: a null answer proves the store can be read, and reveals nothing.
    const found = await openStore("caps", context.deploy?.context).get("spike-8-never-set");
    blobs = found === null ? "read ok" : "read ok (unexpected value)";
  } catch (err) {
    blobs = `failed: ${err instanceof Error ? err.name : "error"}`;
  }
  return {
    node: process.version,
    deployContext: context.deploy?.context ?? null,
    netlifyGlobal,
    hashKeyViaNetlifyEnv: viaGlobal,
    hashKeyViaProcessEnv: viaProcess,
    blobs,
    instanceAgeMs: Date.now() - started,
  };
}

export default async (req: Request, context: Context): Promise<Response> => {
  const url = new URL(req.url);
  if (url.pathname !== "/api/spike/stream") return new Response("Not found", { status: 404 });
  const enc = new TextEncoder();
  const first = await facts(context);
  let tick = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(enc.encode(event("facts", first)));
      timer = setInterval(() => {
        tick += 1;
        controller.enqueue(enc.encode(event("tick", { n: tick, at: new Date().toISOString() })));
        if (tick === 5) {
          clearInterval(timer);
          controller.enqueue(enc.encode(event("end", { n: tick })));
          controller.close();
        }
      }, 1000);
    },
    cancel() {
      clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
};

export const config: Config = { path: "/api/spike/*" };
