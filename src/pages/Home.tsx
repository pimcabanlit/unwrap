import { Bulbs, GiftBox, Jeep, Parol, Skyline, WorkshopWindow } from "../art/art.tsx";
import { useReducedMotion } from "../components/hooks.ts";
import { Link } from "../router.tsx";

const arrow = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** The plaza at night, the tiangge, the workshop window, the jeepney route and the promise. */
export function Home() {
  const still = useReducedMotion();
  return (
    <div className="scene">
      <section className="plaza gut" aria-labelledby="home-title">
        <div className="sky" />
        <div className="float-parol one"><Parol c1="#FF4D8D" c2="#22CDB8" /></div>
        <div className="float-parol two"><Parol c1="#22CDB8" c2="#FFC83D" /></div>
        <div className="plaza-copy">
          <span className="kicker">A gift that's a tiny game, made about one person</span>
          <h1 className="h-xl" id="home-title">Give a gift built <span className="wig">just for them.</span></h1>
          <p className="lead">Tell Tala a few memories. Watch the workshop build a one-of-a-kind game about them. Wrap it, send a link, and let them unwrap it on their phone.</p>
          <div className="btn-row">
            <Link href="/make" className="big-btn pink">Make a gift {arrow}</Link>
            <Link href="/#tiangge" className="big-btn">Unwrap a sample</Link>
          </div>
          <div>
            <div className="parol-string" />
            <div className="big-parol"><Parol c1="#FFC83D" c2="#FF4D8D" /></div>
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
            <p className="lead">Two finished gifts will sit on these stalls. Opening one won't start the workshop.</p>
          </div>
          <div className="stalls">
            <SampleStall colour="red" paper="banig" ribbon="leaf" title="Lola's Bibingka Rescue" blurb="For a lola who burns the bibingka every Christmas. On purpose, she says." />
            <SampleStall colour="teal" paper="parol" ribbon="gold" title="A barkada's gift" blurb="For a group of friends, with a different game and palette." />
          </div>
        </div>
      </section>

      <section className="band workshop-band gut" aria-labelledby="workshop-title">
        <div className="band-inner window">
          <div className="win-frame"><WorkshopWindow still={still} /></div>
          <div className="band-head">
            <span className="kicker">The workshop</span>
            <h2 className="h-l" id="workshop-title">A real AI agent builds every gift. You watch.</h2>
            <p className="lead">Tala's speech bubble shows what the agent is doing right now, step by step. When the benches are full, your gift waits in line instead of failing.</p>
            {/* The sign's "benches free" and "in line" counts arrive with the queue (Phase 2, task 3); no number is shown until it is real. */}
            <div className="bench-sign"><span>A gift takes a few minutes</span></div>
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

function SampleStall(props: { colour: "red" | "teal"; paper: "banig" | "parol"; ribbon: "leaf" | "gold"; title: string; blurb: string }) {
  // The samples are made by real runs in Phase 4; until SAMPLE_GIFT_TOKENS lists them, the stalls are closed.
  return (
    <div className={`stall ${props.colour}`}>
      <div className="awning" />
      <span className="closed">Opening soon</span>
      <div className="stall-body">
        <div className="stall-gift"><GiftBox paper={props.paper} ribbon={props.ribbon} mini /></div>
        <div>
          <h3>{props.title}</h3>
          <p>{props.blurb}</p>
        </div>
      </div>
    </div>
  );
}
