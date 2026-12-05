import { useEffect, useState } from "react";
import { Bulbs, Jeep, Parol, Skyline, WorkshopWindow } from "../art/art.tsx";
import { useReducedMotion } from "../components/hooks.ts";
import { holdMusic } from "../lib/sound.ts";
import { SampleStalls } from "../components/SampleStalls.tsx";
import { workshopSign, type WorkshopSign } from "../lib/api.ts";
import { Link } from "../router.tsx";

const arrow = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** The plaza at night, the tiangge, the workshop window, the jeepney route and the promise. */
export function Home() {
  const still = useReducedMotion();
  // The Christmas loop plays on the plaza while sound is on, and stops when the visitor mutes it or leaves.
  useEffect(() => holdMusic(), []);
  return (
    <div className="scene home">
      <section className="plaza gut" aria-labelledby="home-title">
        <div className="sky" />
        <div className="sky far" />
        <NightSky />
        <div className="plaza-copy">
          <h1 className="h-xl" id="home-title">Give a gift built <span className="wig">for someone you love</span></h1>
          <div className="btn-row">
            <Link href="/make" className="big-btn pink">Make a gift {arrow}</Link>
            <Link href="/#tiangge" className="big-btn">Unwrap a sample</Link>
          </div>
          <Link href="/workshop/replay" className="watch-link">Watch a gift being made, in a minute</Link>
          <div className="parol-hang">
            <WireLights side="left" />
            <WireLights side="right" />
            <div className="big-parol">
              <span className="parol-hook" />
              <Parol c1="#FFC83D" c2="#FF4D8D" />
            </div>
          </div>
        </div>
        <Skyline still={still} />
        <div className="street" />
      </section>
      <Bulbs />

      <section className="band tiangge gut" id="tiangge" aria-labelledby="tiangge-title">
        <div className="band-inner">
          <div className="band-head">
            <span className="kicker">The tiangge</span>
            <h2 className="h-l" id="tiangge-title">Unwrap one first. No waiting.</h2>
            <p className="lead">Finished gifts the workshop made for people we made up. Opening one doesn't start the workshop.</p>
          </div>
          <SampleStalls />
        </div>
      </section>

      <section className="band workshop-band gut" aria-labelledby="workshop-title">
        <div className="band-inner window">
          <div className="win-frame"><WorkshopWindow still={still} /></div>
          <div className="band-head">
            <span className="kicker">The workshop</span>
            <h2 className="h-l" id="workshop-title">A real AI agent builds every gift. You watch.</h2>
            <p className="lead">Tala's speech bubble shows what the agent is doing right now, step by step. When the benches are full, your gift waits in line instead of failing.</p>
            <BenchSign />
            <Link href="/workshop/replay" className="big-btn teal">Watch a gift being made</Link>
          </div>
        </div>
      </section>

      <section className="band route-band gut" aria-labelledby="route-title">
        <div className="band-inner">
          <div className="band-head">
            <span className="kicker">The route</span>
            <h2 className="h-l" id="route-title">Three stops to a gift.</h2>
          </div>
          <div className="road" aria-hidden="true"><div className="jeep"><Jeep /></div></div>
          <ol className="stops">
            <li className="stop"><span className="sign" aria-hidden="true">1</span><b>Tell Tala</b><p>A few quick questions and a photo. No prompts to write, just memories.</p></li>
            <li className="stop"><span className="sign" aria-hidden="true">2</span><b>Watch it get built</b><p>The workshop turns them into a game. Then ask for changes in your own words.</p></li>
            <li className="stop"><span className="sign" aria-hidden="true">3</span><b>Wrap and send</b><p>Pick the paper, send one private link. They pull the ribbon.</p></li>
          </ol>
        </div>
      </section>

      <section className="band promise-band gut" aria-labelledby="promise-title">
        <div className="band-inner">
          <div className="capiz-panel">
            <span className="kicker">The promise</span>
            <h2 className="h-l" id="promise-title">Private by default.</h2>
            <div className="pledges">
              <div className="pledge"><b>Only for this gift</b><span>Your answers are used to build this one gift. An AI agent reads them; your photos never leave Unwrap.</span></div>
              <div className="pledge"><b>Only by link</b><span>No listing, no search, no account. Only someone with the link can open it.</span></div>
              <div className="pledge"><b>One-tap takedown</b><span>The person you gave it to can take it down, which deletes the photos and answers.</span></div>
            </div>
          </div>
        </div>
      </section>
      <p className="home-foot gut">Made for Netlify Unwrapped. The sample gifts are about fictional people, drawn, never photographed.</p>
    </div>
  );
}

const WIRE_COLOURS = ["#FF4D8D", "#FFC83D", "#22CDB8", "#E8392F", "#7DFF9B"];

/** One side of the string of bulb lights the parol hangs from, like the bulbs that divide the page. */
function WireLights({ side }: { side: "left" | "right" }) {
  return (
    <div className={`parol-wire ${side}`} aria-hidden="true">
      {Array.from({ length: 40 }, (_, i) => (
        <i key={i} style={{ "--c": WIRE_COLOURS[(i + (side === "left" ? 2 : 0)) % WIRE_COLOURS.length], animationDelay: `${(i % 5) * 0.35}s` } as React.CSSProperties} />
      ))}
    </div>
  );
}

/** Four-point sparkles, a crescent moon, two shooting stars and drifting fireflies over the plaza; all still with reduced motion. */
const SPARKLES: Array<[left: number, top: number, size: number, delay: number]> = [
  [5, 40, 18, 0], [16, 30, 12, 1.4], [9, 60, 10, 2.2], [24, 52, 14, 0.7], [3, 78, 12, 3.1],
  [92, 14, 20, 0.4], [84, 30, 12, 1.8], [96, 44, 14, 2.6], [78, 50, 10, 1.1], [88, 66, 16, 3.4], [73, 18, 10, 2.9],
];
const FIREFLIES: Array<[left: number, delay: number, seconds: number]> = [[12, 0, 14], [28, 5, 17], [70, 2, 15], [86, 8, 19], [46, 11, 16], [60, 6, 18]];

function NightSky() {
  return (
    <div className="nightsky" aria-hidden="true">
      <div className="moon" />
      {SPARKLES.map(([left, top, size, delay], i) => (
        <svg key={i} className="sparkle" viewBox="-10 -10 20 20" style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, animationDelay: `${delay}s` }}>
          <path d="M0 -10 Q1.2 -1.2 10 0 Q1.2 1.2 0 10 Q-1.2 1.2 -10 0 Q-1.2 -1.2 0 -10Z" fill="#FFF1C2" />
        </svg>
      ))}
      <i className="shoot one" />
      <i className="shoot two" />
      {FIREFLIES.map(([left, delay, seconds], i) => (
        <i key={i} className="firefly" style={{ left: `${left}%`, animationDelay: `${delay}s`, animationDuration: `${seconds}s` }} />
      ))}
    </div>
  );
}

/**
 * The workshop's sign, from GET /api/workshop: whether the bench is open, the credit pause and the real
 * number of gifts in line. It shows no count until the answer arrives, and none it doesn't have (Netlify
 * gives no count of free benches, so the sign never claims one).
 */
function BenchSign() {
  const [sign, setSign] = useState<WorkshopSign | null>(null);
  useEffect(() => {
    let alive = true;
    workshopSign().then(
      (s) => alive && setSign(s),
      (err: unknown) => console.warn("workshop sign:", err instanceof Error ? err.message : "not read"),
    );
    return () => {
      alive = false;
    };
  }, []);
  let state: string | null = null;
  if (sign && !sign.open) state = "The bench opens soon";
  else if (sign?.resting) state = "The elves are resting";
  else if (sign) state = sign.inLine === 0 ? "No one in line" : `${sign.inLine} ${sign.inLine === 1 ? "gift" : "gifts"} in line`;
  return (
    <div className="bench-sign" role="status">
      {state && <span className="open-sign">{state}</span>}
      <span>A gift takes a few minutes</span>
    </div>
  );
}
