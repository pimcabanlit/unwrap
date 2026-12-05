import { useEffect, useMemo, useRef, useState } from "react";
import { TalaFace } from "../art/art.tsx";
import { useReducedMotion } from "../components/hooks.ts";
import { sampleGifts, type SampleGift } from "../lib/api.ts";
import {
  asStatus, beltAfter, chatGap, clock, RECORDED_RUN, REPLAY_ANSWERS, REPLAY_PHOTO, REPLAY_SPEED, replayChat, RUN_SECONDS, stepTimes,
} from "../lib/replay.ts";
import { holdMusic, play } from "../lib/sound.ts";
import { talaSays } from "../lib/tala-says.ts";
import { Link } from "../router.tsx";
import { Bench, Scene, StationBelt } from "./Workshop.tsx";

/**
 * "Watch a gift being made" (docs/look-and-feel.md, Replay): the lola sample's whole trip, played back from
 * src/lib/replay.ts. Act one is Tala's chat with the sample's answers; act two is the workshop, each bubble
 * line and station from the recorded status answers of the real run, at their real spacing played
 * REPLAY_SPEED times faster; act three opens the real sample. Nothing here calls the workshop, so no run
 * starts and nothing is spent. With reduced motion everything shows at once.
 */
type Act = { name: "chat"; shown: number } | { name: "bench"; shown: number } | { name: "done" };

const ACTS = [["chat", "Tell Tala"], ["bench", "The workshop"], ["done", "Ready to wrap"]] as const;
const BEAT_MS = 1600;

export function Replay() {
  const still = useReducedMotion();
  const chat = useMemo(() => replayChat(), []);
  const times = useMemo(() => stepTimes(), []);
  const steps = RECORDED_RUN.steps;
  const [act, setAct] = useState<Act>({ name: "chat", shown: 0 });
  const chatRef = useRef<HTMLDivElement>(null);
  // "See entire trace" ends the replay, then brings the run's whole log into view.
  const [toTrace, setToTrace] = useState(false);

  useEffect(() => holdMusic(), []);

  // The replay's clock. Each act moves on by itself; reduced motion skips straight to the whole story.
  useEffect(() => {
    if (still) return;
    let wait: number;
    let next: Act;
    if (act.name === "chat") {
      const line = chat[act.shown];
      if (line) {
        wait = act.shown === 0 ? 700 : chatGap(line);
        next = { name: "chat", shown: act.shown + 1 };
      } else {
        wait = BEAT_MS;
        next = { name: "bench", shown: 1 };
      }
    } else if (act.name === "bench") {
      if (act.shown < steps.length) {
        wait = times[act.shown]! - times[act.shown - 1]!;
        next = { name: "bench", shown: act.shown + 1 };
      } else {
        wait = BEAT_MS;
        next = { name: "done" };
      }
    } else {
      return;
    }
    const timer = window.setTimeout(() => setAct(next), wait);
    return () => window.clearTimeout(timer);
  }, [act, still, chat, steps.length, times]);

  // A sound for each new line, as on the live pages: a pop for the giver's answers, a chime when the check starts.
  useEffect(() => {
    if (still) return;
    if (act.name === "chat" && act.shown > 0 && chat[act.shown - 1]?.from === "me") play("pop");
    if (act.name === "bench" && steps[act.shown - 1]?.state === "checking") play("chime");
  }, [act, still, chat, steps]);

  useEffect(() => {
    const el = chatRef.current;
    if (el && act.name === "chat") el.scrollTop = el.scrollHeight;
  }, [act]);

  useEffect(() => {
    if (!toTrace) return;
    document.getElementById("run-trace")?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    setToTrace(false);
  }, [toTrace, act, still]);

  const view: Act = still ? { name: "done" } : act;
  const linesShown = view.name === "chat" ? view.shown : chat.length;
  const stepsShown = view.name === "chat" ? 0 : view.name === "bench" ? view.shown : steps.length;
  const typing = view.name === "chat" && chat[view.shown]?.from === "tala" && view.shown > 0;

  return (
    <Scene>
      <header className="replay-head">
        <h1 className="h-m">Watch a gift being made</h1>
        <p className="lead">
          The gift for {REPLAY_ANSWERS.recipientName}, a lola we made up, from the first question to the ribbon. Every
          step in the workshop is one Tala really took on Dec 5, in order. Nothing starts and nothing is spent.
        </p>
        <ol className="replay-acts">
          {ACTS.map(([name, label], i) => (
            <li key={name} className={view.name === name ? "cur" : undefined} aria-current={view.name === name ? "step" : undefined}>
              <span aria-hidden="true">{i + 1}</span>{label}
            </li>
          ))}
        </ol>
        <div className="replay-controls">
          {view.name === "chat" && <button type="button" className="link-btn" onClick={() => setAct({ name: "bench", shown: 1 })}>Skip to the workshop</button>}
          {view.name === "bench" && (
            <>
              <button type="button" className="link-btn" onClick={() => setAct({ name: "done" })}>Skip to the end</button>
              <button type="button" className="link-btn" onClick={() => { setAct({ name: "done" }); setToTrace(true); }}>See entire trace</button>
            </>
          )}
          {view.name === "done" && !still && <button type="button" className="link-btn" onClick={() => setAct({ name: "chat", shown: 0 })}>Watch again</button>}
        </div>
      </header>

      {(view.name === "chat" || still) && (
        <section className="chatcard replay-chat" aria-labelledby="rp-chat">
          <div className="chat-head">
            <div className="av"><TalaFace /></div>
            <div>
              <b id="rp-chat">Tala</b>
              <small>Head elf · the interview, replayed</small>
            </div>
          </div>
          <div className="chat" ref={chatRef} aria-live={still ? undefined : "polite"}>
            {chat.slice(0, linesShown).map((m, i) => (
              <div key={i} className={`msg ${m.from}`}>
                {m.photo ? <span className="pola"><img src={REPLAY_PHOTO} alt={m.text} /></span> : m.text}
              </div>
            ))}
            {typing && <div className="msg tala typing" aria-label="Tala is typing"><i /><i /><i /></div>}
          </div>
        </section>
      )}

      {view.name !== "chat" && <Workbench still={still} shown={stepsShown} done={view.name === "done"} times={times} />}

    </Scene>
  );
}

function Workbench({ still, shown, done, times }: { still: boolean; shown: number; done: boolean; times: number[] }) {
  const steps = RECORDED_RUN.steps.slice(0, shown);
  const last = steps.at(-1);
  const status = last ? asStatus(last) : null;
  const checking = status?.state === "checking";
  const ready = status?.state === "ready";
  const lab = checking || ready ? "The last check" : "Tala's task";
  const raw = !checking && !ready ? status?.line || null : null;
  const now = ready ? "Checked and ready." : checking ? status.message ?? "" : raw ? talaSays(raw) : "Tala is setting up the bench.";
  const aside = done
    ? `The real run took ${RUN_SECONDS} seconds`
    : `${clock(last?.ms ?? 0)} into the real run · playing ${REPLAY_SPEED}× faster`;
  return (
    <>
      <Bench still={still || done} working={!done && status?.state === "building"} lab={lab} now={now} raw={raw} trouble={null} aside={aside} titled={false}>
        {done && <Finished />}
      </Bench>
      <StationBelt belt={done ? beltAfter(RECORDED_RUN.steps.length) : beltAfter(shown)} still={still} working={!done && status?.state === "building"} />
      <section className="run-log" id="run-trace" aria-label="The run's recorded steps">
        <span className="kicker">Every step of the real run, recorded Dec 5</span>
        <ol>
          {steps.map((s, i) => (
            <li key={s.ms} className={i === steps.length - 1 && !done ? "cur" : undefined}>
              <time>{clock(s.ms)}</time>
              <span>
                {s.line ? talaSays(s.line) : s.state === "ready" ? "Checked and ready" : s.message}
                {s.line && <small>{s.line}</small>}
              </span>
            </li>
          ))}
        </ol>
        {/* `times` is the replay's own schedule; it says nothing the log doesn't, so it only sets the pace. */}
        <span className="sr-only">{times.length} steps in all.</span>
      </section>
    </>
  );
}

/** The end, in Tala's bubble so it is seen at once: the gift the run built is the real sample, so its stall's link opens it. */
function Finished() {
  const [sample, setSample] = useState<SampleGift | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    sampleGifts().then(
      ({ samples }) => alive && setSample(samples.find((s) => s.to === REPLAY_ANSWERS.recipientName) ?? samples[0] ?? null),
      () => alive && setSample(null),
    );
    return () => {
      alive = false;
    };
  }, []);
  return (
    <div className="replay-done">
      <p>
        Then {REPLAY_ANSWERS.giverName} asked for two small changes in plain words, wrapped it and sent one private link. That gift is the sample in the tiangge:
        open it the way {REPLAY_ANSWERS.recipientName} would.
      </p>
      <div className="btn-row">
        {sample ? (
          <Link href={sample.link} className="big-btn pink">Pull the ribbon</Link>
        ) : (
          <Link href="/#tiangge" className="big-btn pink" aria-busy={sample === undefined}>Unwrap a sample</Link>
        )}
        <Link href="/make" className="big-btn">Make your own</Link>
      </div>
    </div>
  );
}
