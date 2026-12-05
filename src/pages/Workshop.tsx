import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { STATIONS, StationIcon, TalaAtBench, TalaFace, TalaWaiting } from "../art/art.tsx";
import { CatchParols } from "../components/CatchParols.tsx";
import { SampleStalls } from "../components/SampleStalls.tsx";
import { TweakBench } from "../components/TweakBench.tsx";
import { WrapTable } from "../components/WrapTable.tsx";
import { useNow, useReducedMotion } from "../components/hooks.ts";
import { ApiError, giftStatus, readNote, startGift, type GiftStatus, type Note } from "../lib/api.ts";
import { play } from "../lib/sound.ts";
import { lightStations, STATION_ORDER, type Belt, type StationId } from "../lib/stations.ts";
import { talaSays } from "../lib/tala-says.ts";
import { Link, useNav } from "../router.tsx";

/**
 * The workshop (docs/architecture.md, How one gift flows, step 4; docs/look-and-feel.md, Making). The page
 * opens GET /api/gifts/{id}/stream, held by Netlify Server, which sends the same answer as the status route
 * each time it changes (Phase 5, task 2). If the stream fails or ends, the page asks
 * GET /api/gifts/{id}/status every 5 seconds, every 15 after two minutes, as before. Neither runs while
 * the tab is hidden. Everything it shows comes from that answer: Tala's bubble is the agent's current task
 * as text, a station lights only from a real signal (src/lib/stations.ts), and nothing moves on a timer.
 */
export function Workshop() {
  const { route } = useNav();
  const giftId = route.name === "workshop" ? route.giftId : null;
  return giftId ? <GiftWorkshop key={giftId} giftId={giftId} /> : <EmptyBench />;
}

const FAST_MS = 5000;
const SLOW_MS = 15000;
const SLOW_AFTER_MS = 120_000;
/** States the page stops asking in: nothing changes them without the giver. */
const SETTLED = new Set(["draft", "resting", "failed", "needs_help", "ready", "taken_down"]);
const ON_BENCH = new Set(["building", "fixing", "checking"]);
const streamUrl = (giftId: string) => `/api/gifts/${encodeURIComponent(giftId)}/stream`;

/**
 * The gift's status, streamed while the stream works and asked for again and again after, until it
 * settles. `round` starts it over.
 */
function useGiftStatus(giftId: string, round: number) {
  const [status, setStatus] = useState<GiftStatus | null>(null);
  const [lost, setLost] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let asking = true;
    let busy = false;
    let timer = 0;
    // The stream is tried once per round; any error or end hands over to polling for the rest of it.
    let streaming = typeof EventSource !== "undefined";
    let source: EventSource | null = null;
    const opened = Date.now();
    const take = (next: GiftStatus) => {
      setStatus(next);
      setTrouble(null);
      if (SETTLED.has(next.state)) {
        asking = false;
        closeStream();
      }
    };
    function closeStream() {
      source?.close();
      source = null;
    }
    function handOver() {
      streaming = false;
      closeStream();
      window.clearTimeout(timer);
      void ask();
    }
    function openStream(): boolean {
      if (!streaming || !alive || !asking || document.hidden) return false;
      if (source) return true;
      const es = new EventSource(streamUrl(giftId));
      source = es;
      es.addEventListener("status", (e) => {
        if (!alive || source !== es) return;
        try {
          take(JSON.parse((e as MessageEvent<string>).data) as GiftStatus);
        } catch {
          handOver();
        }
      });
      // "end" (the gift settled, the stream's time is up, or the server hit an error) and any failure,
      // a 403 or 404 included, go back to polling, which shows what the status route says.
      es.addEventListener("end", () => source === es && handOver());
      es.onerror = () => source === es && handOver();
      return true;
    }
    const later = () => {
      window.clearTimeout(timer);
      if (alive && asking) timer = window.setTimeout(ask, Date.now() - opened > SLOW_AFTER_MS ? SLOW_MS : FAST_MS);
    };
    async function ask() {
      if (!alive || !asking || busy || document.hidden) return; // a hidden tab asks again when it shows
      busy = true;
      try {
        const next = await giftStatus(giftId);
        if (!alive) return;
        take(next);
      } catch (err) {
        if (!alive) return;
        if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
          asking = false;
          setLost(err.message);
        } else {
          setTrouble(err instanceof Error ? err.message : "Tala can't reach the workshop. Check your connection.");
        }
      } finally {
        busy = false;
      }
      later();
    }
    const onShow = () => {
      if (document.hidden) return closeStream(); // a hidden tab neither streams nor asks
      window.clearTimeout(timer);
      if (!openStream()) void ask();
    };
    document.addEventListener("visibilitychange", onShow);
    if (!openStream()) void ask();
    return () => {
      alive = false;
      window.clearTimeout(timer);
      closeStream();
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [giftId, round]);

  return { status, setStatus, lost, trouble };
}

// The stations lit so far are kept for this tab, so a reload doesn't put out what real signals lit.
const litKey = (giftId: string) => `unwrap.stations.${giftId}`;
function readLit(giftId: string): StationId[] {
  try {
    const kept = JSON.parse(sessionStorage.getItem(litKey(giftId)) ?? "[]") as unknown;
    return Array.isArray(kept) ? STATION_ORDER.filter((id) => kept.includes(id)) : [];
  } catch {
    return [];
  }
}
function keepLit(giftId: string, lit: StationId[]): void {
  try {
    sessionStorage.setItem(litKey(giftId), JSON.stringify(lit));
  } catch {
    // Storage off: a reload starts the belt from the next answer.
  }
}

function GiftWorkshop({ giftId }: { giftId: string }) {
  const still = useReducedMotion();
  const [round, setRound] = useState(0);
  const { status, setStatus, lost, trouble } = useGiftStatus(giftId, round);
  const [belt, setBelt] = useState<Belt>(() => ({ lit: readLit(giftId), current: null }));
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [wrapping, setWrapping] = useState(false);
  const was = useRef<string | null>(null);

  useEffect(() => {
    if (!status) return;
    setBelt((before) => lightStations(before.lit, status));
    if (status.state === "checking" && was.current !== null && was.current !== "checking") play("chime");
    was.current = status.state;
  }, [status]);
  useEffect(() => keepLit(giftId, belt.lit), [giftId, belt.lit]);

  const tryAgain = useCallback(async () => {
    setRetrying(true);
    setRetryError(null);
    try {
      const started = await startGift(giftId);
      setStatus({ state: started.state, line: null, runState: null, previewState: null, startedAt: null, preview: null, place: started.place ?? null, message: null, tweaksLeft: 0, wrapped: false });
      setBelt({ lit: [], current: null });
      setRound((n) => n + 1);
    } catch (err) {
      if (err instanceof ApiError && err.code === "already_started") setRound((n) => n + 1);
      else setRetryError(err instanceof Error ? err.message : "Something went wrong in the workshop. Try again.");
    } finally {
      setRetrying(false);
    }
  }, [giftId, setStatus]);

  if (lost) {
    return (
      <Scene>
        <div className="altstate">
          <div className="alt-face"><TalaFace /></div>
          <h1 className="h-m">This gift isn't on this browser's bench</h1>
          <p className="lead">{lost} Gifts are followed from the browser that made them.</p>
          <Link href="/make" className="big-btn pink">Make a gift</Link>
        </div>
      </Scene>
    );
  }

  if (!status) {
    return (
      <Scene>
        <Bench still={still} working={false} lab="The workshop" now="Tala is finding your gift on the bench." trouble={trouble} />
      </Scene>
    );
  }

  const retry = (
    <>
      <button type="button" className="big-btn pink" onClick={() => void tryAgain()} disabled={retrying}>
        {retrying ? "Asking Tala…" : "Try again"}
      </button>
      {retryError && <p className="alt-error" role="alert">{retryError}</p>}
    </>
  );

  switch (status.state) {
    case "queued":
      return (
        <Scene>
          <div className="altstate" role="status">
            <div className="alt-pose"><TalaWaiting pose="queued" place={status.place} /></div>
            <span className="kicker">Your place in line</span>
            <span className="num">{status.place ?? "…"}</span>
            <h1 className="h-m">{status.place === 1 ? "Your gift is next on the bench" : "Your gift is in line for the bench"}</h1>
            <p className="lead">
              Another gift is being built. Yours starts as soon as a bench is free. Nothing is spent while you wait,
              and your answers are saved. Keep this page open: a place in line is let go after 30 minutes without it.
            </p>
            <span className="kicker">Unwrap a sample while you wait</span>
            <SampleStalls compact />
          </div>
          {trouble && <p className="alt-error" role="status">{trouble}</p>}
          <CatchParols still={still} />
        </Scene>
      );
    case "resting":
      return (
        <Scene>
          <div className="altstate">
            <div className="alt-pose"><TalaWaiting pose="resting" /></div>
            <h1 className="h-m">The elves are resting</h1>
            <p className="lead">{status.message ?? "Tala's elves are resting for a bit. Your draft is saved, so try again later."}</p>
            {retry}
            <span className="kicker">The sample gifts are open</span>
            <SampleStalls compact />
          </div>
        </Scene>
      );
    case "failed":
    case "needs_help":
      return (
        <Scene>
          <div className="altstate">
            <div className="alt-pose"><TalaWaiting pose="help" /></div>
            <h1 className="h-m">Tala needs a hand</h1>
            <p className="lead">{status.message ?? "The elf tripped while building. Try again."}</p>
            {retry}
          </div>
          {/* What the run reached stays lit; Check never shows a tick for a gift that didn't pass it. */}
          <StationBelt belt={{ lit: belt.lit.filter((id) => id !== "check"), current: null }} />
        </Scene>
      );
    case "draft":
      return (
        <Scene>
          <div className="altstate">
            <div className="alt-face"><TalaFace /></div>
            <h1 className="h-m">Your gift isn't on the bench</h1>
            <p className="lead">{status.message ?? "Your answers are saved."}</p>
            <Link href="/make" className="big-btn pink">Back to your answers</Link>
          </div>
        </Scene>
      );
    case "ready":
      if (status.wrapped) {
        return (
          <Scene>
            <div className="altstate">
              <div className="alt-face"><TalaFace /></div>
              <h1 className="h-m">Your gift is wrapped</h1>
              <p className="lead">
                Its link was shown once, when you wrapped it: Unwrap keeps only a scrambled version, so it can't show it
                again. Whoever has the link can open the gift, take it down with one tap, or write back with a note, which shows here.
              </p>
              <div className="btn-row">
                {status.preview && <a className="big-btn teal" href={status.preview} target="_blank" rel="noopener noreferrer">Play the whole gift</a>}
                <Link href="/make" className="big-btn">Make another gift</Link>
              </div>
              <NoteBack giftId={giftId} />
            </div>
          </Scene>
        );
      }
      if (wrapping) {
        return (
          <Scene>
            <WrapTable giftId={giftId} onBack={() => setWrapping(false)} onLost={() => { setWrapping(false); setRound((n) => n + 1); }} />
          </Scene>
        );
      }
      return (
        <Scene>
          <TweakBench
            onWrap={() => setWrapping(true)}
            giftId={giftId}
            status={status}
            onTweaked={(left) => {
              setStatus({ ...status, state: "building", line: null, runState: null, startedAt: null, preview: null, message: null, tweaksLeft: left });
              setRound((n) => n + 1);
            }}
            onRefresh={() => setRound((n) => n + 1)}
          />
          <StationBelt belt={belt} />
        </Scene>
      );
    case "taken_down":
      return (
        <Scene>
          <div className="altstate">
            <h1 className="h-m">This gift was taken down</h1>
            <p className="lead">Its answers and photos are deleted. You can make a new one.</p>
            <Link href="/make" className="big-btn pink">Make a gift</Link>
          </div>
        </Scene>
      );
    default:
      return <OnBench status={status} belt={belt} still={still} trouble={trouble} />;
  }
}

function OnBench({ status, belt, still, trouble }: { status: GiftStatus; belt: Belt; still: boolean; trouble: string | null }) {
  const now = useNow(10_000);
  const checking = status.state === "checking";
  const working = ON_BENCH.has(status.state) && !checking;
  // Tala's line is picked from the agent's own current task (src/lib/tala-says.ts), whose words stay one tap away.
  const raw = checking ? null : status.line;
  const line = checking
    ? status.message ?? "Done! Unwrap is checking the gift before you see it."
    : raw ? talaSays(raw) : status.runState === null || status.runState === "new" ? "Tala is setting up the bench." : "Tala is between tasks.";
  return (
    <Scene>
      <Bench
        still={still}
        working={working}
        lab={checking ? "The last check" : "Tala's current task"}
        now={line}
        raw={raw}
        started={status.startedAt}
        nowMs={now}
        trouble={trouble}
        play={!checking}
      />
      <StationBelt belt={belt} still={still} working={working} />
      <CatchParols still={still} />
    </Scene>
  );
}

function ranFor(startedAt: string | null | undefined, nowMs: number): string | null {
  const started = startedAt ? Date.parse(startedAt) : Number.NaN;
  if (!Number.isFinite(started)) return null;
  const minutes = Math.floor(Math.max(0, nowMs - started) / 60_000);
  return minutes < 1 ? "Started just now" : `Working for ${minutes} min`;
}

/** Tala at the bench with her bubble. The replay passes `aside` in place of the usual time note, and its own heading. */
export function Bench({ still, working, lab, now, raw, started, nowMs = Date.now(), trouble, aside, titled = true, play = false, children }: {
  still: boolean; working: boolean; lab: string; now: string; started?: string | null; nowMs?: number; trouble: string | null;
  aside?: string; titled?: boolean;
  /** The agent's own words for its current task, behind "Peek at Tala's techy notes". */
  raw?: string | null;
  /** Offer the waiting game under the belt. */
  play?: boolean;
  /** More in the bubble, under the rest (the replay's way on once it ends). */
  children?: ReactNode;
}) {
  const ran = ranFor(started, nowMs);
  return (
    <div className="mk-top">
      {titled && <h1 className="sr-only">The workshop: {lab.toLowerCase()}</h1>}
      <div className="tala-big"><TalaAtBench working={working} still={still} /></div>
      <div className="task-bubble">
        <span className="lab">{lab}</span>
        <span className="now" role="status" aria-live="polite">{now}</span>
        <div className="meta">
          {ran && <span>{ran}</span>}
          <span>{aside ?? "A gift usually takes a few minutes"}</span>
        </div>
        {trouble && <span className="bubble-trouble" role="status">{trouble} Tala keeps trying.</span>}
        {raw && (
          <details className="raw-task">
            <summary>Peek at Tala's techy notes</summary>
            <code>{raw}</code>
          </details>
        )}
        {play && (
          <button type="button" className="play-wait" onClick={() => {
            const game = document.getElementById("waitgame");
            game?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
            game?.querySelector("canvas")?.focus({ preventScroll: true });
          }}>Play while you wait ↓</button>
        )}
        {children}
      </div>
    </div>
  );
}

/**
 * The stations, with a small Tala on the conveyor under the one she's at: she walks there when a real
 * signal lights it (src/lib/stations.ts), or stands by the last one lit between tasks.
 */
export function StationBelt({ belt, still = false, working = false }: { belt: Belt; still?: boolean; working?: boolean }) {
  const lit = new Set(belt.lit);
  const at = belt.current ?? belt.lit.at(-1) ?? null;
  const index = at ? STATIONS.findIndex((s) => s.id === at) : 0;
  const done = STATIONS.filter((s) => lit.has(s.id) && s.id !== belt.current).map((s) => s.label);
  const now = STATIONS.find((s) => s.id === belt.current)?.label;
  const label = lit.size === 0 ? "The workshop's stations. None has started." :
    `The workshop's stations. ${done.length ? `Done: ${done.join(", ")}.` : ""}${now ? ` Now: ${now}.` : ""}`;
  return (
    <section className="belt" aria-label={label.trim()}>
      <ol className="stations">
        {STATIONS.map((s) => {
          const cls = s.id === belt.current ? "station cur" : lit.has(s.id) ? "station done" : "station";
          return (
            <li key={s.id} className={cls}>
              <div className="ic"><StationIcon id={s.id} /></div>
              {s.label}
            </li>
          );
        })}
      </ol>
      <div className={`belt-walker${working && !still ? " walking" : ""}`} aria-hidden="true"
        style={{ "--i": Math.max(0, index), "--col4": Math.max(0, index) % 4 } as CSSProperties}>
        <TalaAtBench working={working} still={still || !working} />
      </div>
    </section>
  );
}

/** The recipient's thank-you note on the giver's own page, if they wrote one (netlify/lib/notes.mts). */
function NoteBack({ giftId }: { giftId: string }) {
  const [note, setNote] = useState<Note | null>(null);
  useEffect(() => {
    let alive = true;
    // No note, or one that can't be read now, shows nothing: the page is about the gift.
    readNote(giftId).then((r) => alive && setNote(r.note)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [giftId]);
  if (!note) return null;
  const day = new Date(note.at).toLocaleDateString(undefined, { month: "long", day: "numeric" });
  return (
    <figure className="note-back">
      <figcaption>A note back, {day}</figcaption>
      <blockquote>{note.text}</blockquote>
    </figure>
  );
}

export function Scene({ children }: { children: ReactNode }) {
  return (
    <div className="scene mk-scene">
      <div className="mk-wrap gut">{children}</div>
    </div>
  );
}

function EmptyBench() {
  const still = useReducedMotion();
  return (
    <Scene>
      <Bench still={still} working={false} lab="Tala's current task" now="No gift on the bench yet." trouble={null} />
      <StationBelt belt={{ lit: [], current: null }} />
      <div className="btn-row">
        <Link href="/make" className="big-btn pink">Make a gift</Link>
      </div>
    </Scene>
  );
}
