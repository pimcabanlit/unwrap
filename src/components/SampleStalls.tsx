// The tiangge's stalls (docs/look-and-feel.md, Home): the sample gifts that GET /api/samples lists, each a
// stall that opens its reveal with one tap and starts no run. The samples are ordinary gifts whose links
// are listed in SAMPLE_GIFT_TOKENS; a stall with no live sample behind it says "Opening soon".

import { useEffect, useState } from "react";
import { GiftBox, type Paper, type Ribbon } from "../art/art.tsx";
import { sampleGifts, type SampleGift } from "../lib/api.ts";
import { Link } from "../router.tsx";

/** The tiangge has two stalls; a closed one shows what it will hold. */
const PLANNED: Array<{ paper: Paper; ribbon: Ribbon; title: string; blurb: string }> = [
  { paper: "banig", ribbon: "leaf", title: "Lola's Bibingka Rescue", blurb: "For a lola who burns the bibingka every Christmas. On purpose, she says." },
  { paper: "parol", ribbon: "gold", title: "A barkada's gift", blurb: "For a group of friends, with a different game and palette." },
];
const COLOURS = ["red", "teal"] as const;

type Load = { name: "loading" } | { name: "done"; samples: SampleGift[] };

/** `compact` is for the workshop's waiting screens: smaller stalls, the same links. */
export function SampleStalls({ compact = false }: { compact?: boolean }) {
  const [load, setLoad] = useState<Load>({ name: "loading" });

  useEffect(() => {
    let alive = true;
    sampleGifts().then(
      ({ samples }) => alive && setLoad({ name: "done", samples }),
      // The stalls stay closed when the list can't be read; nothing else on the page depends on it.
      (err: unknown) => {
        console.warn("samples:", err instanceof Error ? err.message : "not read");
        if (alive) setLoad({ name: "done", samples: [] });
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  const samples = load.name === "done" ? load.samples : [];
  const closed = PLANNED.slice(samples.length);
  return (
    <div className={`stalls${compact ? " compact" : ""}`} aria-busy={load.name === "loading"}>
      {samples.map((s, i) => (
        <Link key={s.link} href={s.link} className={`stall ${COLOURS[i % 2]}`} aria-label={`Unwrap the sample gift for ${s.to}, from ${s.from}`}>
          <div className="awning" />
          <div className="stall-body">
            <div className="stall-gift"><GiftBox paper={s.wrap.paper} ribbon={s.wrap.ribbon} mini /></div>
            <div>
              <h3>Para kay {s.to}</h3>
              <p>from {s.from}. A finished gift, made by the workshop.</p>
              <span className="open-tag">Unwrap it</span>
            </div>
          </div>
        </Link>
      ))}
      {closed.map((p, i) => (
        <div key={p.title} className={`stall ${COLOURS[(samples.length + i) % 2]}${load.name === "loading" ? " waiting" : ""}`}>
          <div className="awning" />
          {load.name === "done" && <span className="closed">Opening soon</span>}
          <div className="stall-body">
            <div className="stall-gift"><GiftBox paper={p.paper} ribbon={p.ribbon} mini /></div>
            <div>
              <h3>{p.title}</h3>
              <p>{load.name === "loading" ? "Setting out the gift…" : p.blurb}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
