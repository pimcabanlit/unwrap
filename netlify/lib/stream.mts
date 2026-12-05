// GET /api/gifts/{id}/stream on Netlify Server (docs/build-plan.md, Phase 5, task 2; docs/architecture.md,
// Netlify Server for the elf): the making page's status as server-sent events, so Tala's bubble changes
// as the run does instead of on the page's next ask.
//
// Every few seconds the stream runs the same status code the polling function runs (status.mts,
// giftStatus), so a stream keeps the gift's place in line, starts it when it is first, skips questions,
// runs the build check and sends the fix request exactly as polling does, and the run is still read at
// most once every 3 seconds per gift, since that limit is kept on the gift record in Blobs. It sends an
// event only when the answer changes, a comment line when nothing has changed for a while, and ends when
// the gift settles, after STREAM_FOR_MS, on an error, or when the page goes. The page falls back to
// polling whenever a stream fails or ends, so a stream is a speed-up, never a dependency.

import type { Status } from "./status.mts";

/** How often a stream asks for the gift's status: the run's own read limit (status.mts, READ_EVERY_MS). */
export const STREAM_EVERY_MS = 3000;
/** A comment line after this long with nothing new, so the connection stays open. */
export const KEEPALIVE_MS = 15_000;
/** A stream ends after this long; the page goes on by polling, which slows down after two minutes. */
export const STREAM_FOR_MS = 15 * 60_000;
/** States in which nothing changes without the giver: the page's polling stops in these too. */
export const SETTLED: ReadonlySet<string> = new Set(["draft", "resting", "failed", "needs_help", "ready", "taken_down"]);

export type StreamDeps = {
  /** One status answer for the gift, exactly as GET /api/gifts/{id}/status gives it, with a fresh clock. */
  ask: () => Promise<Response>;
  /** Waits `ms`, or less when `signal` aborts. */
  wait: (ms: number, signal: AbortSignal) => Promise<void>;
  /** Milliseconds, for the stream's own limits. */
  clock: () => number;
};

export type StreamEnd = { reason: "settled" | "time" | "error" };

/** A real wait: a timer that the signal cuts short. */
export function waitFor(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

/** One server-sent event. `data` is JSON on one line, so it needs no splitting. */
function sse(name: "status" | "end", data: string): string {
  return `event: ${name}\ndata: ${data}\n\n`;
}

function stateOf(body: string): string {
  try {
    return String((JSON.parse(body) as Partial<Status>).state ?? "");
  } catch {
    return "";
  }
}

/**
 * The stream for one gift. The first answer decides: anything but a 200 (another browser's gift, a
 * missing one, a server error) goes back as it is, JSON, so the page's fallback poll shows it as
 * polling would.
 */
export async function giftStream(deps: StreamDeps, signal?: AbortSignal): Promise<Response> {
  const first = await deps.ask();
  if (first.status !== 200) return first;
  const firstBody = await first.text();

  const stop = new AbortController();
  if (signal) {
    if (signal.aborted) stop.abort();
    else signal.addEventListener("abort", () => stop.abort(), { once: true });
  }
  const enc = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => {
        if (!stop.signal.aborted) controller.enqueue(enc.encode(text));
      };
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Already cancelled by the page.
        }
      };
      const finish = (end: StreamEnd) => {
        send(sse("end", JSON.stringify(end)));
        close();
        stop.abort();
      };
      const run = async () => {
        const opened = deps.clock();
        let last = firstBody;
        let sentAt = opened;
        send(sse("status", firstBody));
        let state = stateOf(firstBody);
        try {
          while (!stop.signal.aborted) {
            // (Each pass: the gift settled or the time is up, else wait, ask, and send what changed.)
            if (SETTLED.has(state)) return finish({ reason: "settled" });
            if (deps.clock() - opened >= STREAM_FOR_MS) return finish({ reason: "time" });
            await deps.wait(STREAM_EVERY_MS, stop.signal);
            if (stop.signal.aborted) return close();
            const res = await deps.ask();
            if (res.status !== 200) return finish({ reason: "error" });
            const text = await res.text();
            state = stateOf(text);
            if (text !== last) {
              send(sse("status", text));
              last = text;
              sentAt = deps.clock();
            } else if (deps.clock() - sentAt >= KEEPALIVE_MS) {
              send(": still at the bench\n\n");
              sentAt = deps.clock();
            }
          }
        } catch (err) {
          console.error(`stream: ${err instanceof Error ? err.message : "failed"}`);
          if (!stop.signal.aborted) finish({ reason: "error" });
        }
        close();
      };
      void run();
    },
    cancel() {
      stop.abort();
    },
  });

  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
