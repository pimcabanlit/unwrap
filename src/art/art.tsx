// Unwrap's own flat drawings, as JSX elements, never markup strings: the logo, the parol, Tala the head elf, the
// plaza's skyline, the workshop window, the jeepney, the gift box, the memory box and the station
// icons. Ported from the mockup (docs/mockup/index.html). With reduced motion, nothing animates.

import { buildSkyline } from "../lib/skyline.ts";
import { useMemo, type ReactNode } from "react";
import type { StationId } from "../lib/stations.ts";

export function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect x="4" y="13" width="24" height="16" rx="3" fill="#FF4D8D" />
      <rect x="2" y="9" width="28" height="7" rx="2" fill="#FFC83D" />
      <rect x="14" y="9" width="4" height="20" fill="#130D33" />
      <path d="M16 9c-4-7-10-5-8-1 1 2 5 2 8 1zm0 0c4-7 10-5 8-1-1 2-5 2-8 1z" fill="#22CDB8" />
    </svg>
  );
}

const starPoints = (outer: number, inner: number): string =>
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");

/** A parol: the five-pointed Christmas lantern, with its tails. */
export function Parol({ c1, c2 }: { c1: string; c2: string }) {
  return (
    <svg viewBox="-62 -62 124 190" aria-hidden="true" style={{ display: "block", width: "100%", height: "auto" }}>
      <path d="M-20 40 q-10 30 4 52 q8 14 -2 36" stroke={c2} strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M0 46 q8 34 -2 56 q-6 14 4 28" stroke={c1} strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M20 40 q12 26 0 50 q-8 14 4 34" stroke={c2} strokeWidth="6" fill="none" strokeLinecap="round" />
      <circle r="52" fill="none" stroke={c2} strokeWidth="7" />
      <circle r="52" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="3 9" opacity=".7" />
      <polygon points={starPoints(50, 22)} fill={c1} stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
      <polygon points={starPoints(26, 11)} fill={c2} />
      <circle r="7" fill="#FFF6D6" />
    </svg>
  );
}

/** `asleep` closes her eyes (resting); `worried` lifts her brows and turns her mouth (needs a hand). */
type Mood = "glad" | "asleep" | "worried";

function TalaHead({ glow = 0.35, mood = "glad" }: { glow?: number; mood?: Mood }) {
  return (
    <>
      <path d="M58 70 L100 4 L142 70 Z" fill="#2DA45E" />
      <path d="M58 70 L100 4 L112 22 L80 70Z" fill="#3DBE6E" />
      <rect x="52" y="62" width="96" height="16" rx="8" fill="#FFC83D" />
      <g transform="translate(100 6)">
        <circle r="18" fill="#FFC83D" opacity={glow} />
        <polygon points="0,-11 3,-3 11,-3 5,2 7,10 0,5 -7,10 -5,2 -11,-3 -3,-3" fill="#FFF6D6" />
      </g>
      <path d="M62 100 l-24 -14 6 24z M138 100 l24 -14 -6 24z" fill="#E9B48A" />
      <circle cx="100" cy="108" r="40" fill="#F1C49B" />
      {mood === "asleep" ? (
        <path d="M79 104 q7 6 14 0 M107 104 q7 6 14 0" stroke="#1E1440" strokeWidth="4" fill="none" strokeLinecap="round" />
      ) : (
        <>
          <ellipse cx="86" cy="104" rx="5" ry="7" fill="#1E1440" />
          <ellipse cx="114" cy="104" rx="5" ry="7" fill="#1E1440" />
          <circle cx="88" cy="101" r="1.8" fill="#fff" />
          <circle cx="116" cy="101" r="1.8" fill="#fff" />
        </>
      )}
      {mood === "worried" && <path d="M78 90 l14 -5 M122 90 l-14 -5" stroke="#7A2A1E" strokeWidth="3.5" strokeLinecap="round" />}
      <circle cx="76" cy="120" r="7" fill="#FF8FA8" opacity=".6" />
      <circle cx="124" cy="120" r="7" fill="#FF8FA8" opacity=".6" />
      {mood === "worried" ? (
        <path d="M91 128 q9 -7 18 0" stroke="#7A2A1E" strokeWidth="4" fill="none" strokeLinecap="round" />
      ) : mood === "asleep" ? (
        <ellipse cx="100" cy="126" rx="5" ry="4" fill="#7A2A1E" />
      ) : (
        <path d="M90 124 q10 10 20 0" stroke="#7A2A1E" strokeWidth="4" fill="none" strokeLinecap="round" />
      )}
    </>
  );
}

/** Tala's face, for the chat's avatar. */
export function TalaFace() {
  return (
    <svg viewBox="30 -8 140 164" role="img" aria-label="Tala the elf" style={{ display: "block", width: "100%", height: "auto" }}>
      <TalaHead />
    </svg>
  );
}

/**
 * Tala for the workshop's three waiting states (docs/look-and-feel.md, Making), each her own picture:
 * `queued` holds up a numbered ticket (the real place in line, or none), `resting` dozes on a pillow with
 * her Zzz, `help` waves for a hand with a worried face. Nothing here moves with reduced motion.
 */
export function TalaWaiting({ pose, place }: { pose: "queued" | "resting" | "help"; place?: number | null }) {
  const label = pose === "queued" ? "Tala the elf, holding her ticket for the bench" : pose === "resting" ? "Tala the elf, asleep on a pillow" : "Tala the elf, waving for a hand";
  return (
    <svg viewBox="0 -14 240 300" role="img" aria-label={label} className={`tala-pose ${pose}`}>
      <ellipse cx="110" cy="282" rx="80" ry="10" fill="#000" opacity=".3" />
      {pose === "resting" && <rect x="34" y="246" width="152" height="30" rx="15" fill="#FFF4E0" stroke="#EAD9BD" strokeWidth="4" />}
      <path d="M60 270 q-6 -70 50 -110 q56 40 50 110 z" fill="#22CDB8" />
      <path d="M66 232 h88" stroke="#FFC83D" strokeWidth="10" />
      <path d="M78 160 q32 22 64 0 l4 18 q-36 22 -72 0z" fill="#E8392F" />
      <g transform={pose === "resting" ? "translate(10 52) rotate(-12 100 108)" : "translate(10 44)"}>
        <TalaHead mood={pose === "resting" ? "asleep" : pose === "help" ? "worried" : "glad"} glow={pose === "resting" ? 0.15 : 0.35} />
      </g>
      {pose === "queued" && (
        <g>
          <path d="M150 210 L178 150" stroke="#F1C49B" strokeWidth="14" strokeLinecap="round" />
          <g transform="rotate(8 190 120)">
            <rect x="156" y="86" width="68" height="56" rx="8" fill="#FFF4E0" stroke="#FFC83D" strokeWidth="4" />
            <path d="M156 100 h68" stroke="#E8392F" strokeWidth="3" strokeDasharray="5 5" />
            <text x="190" y="134" textAnchor="middle" fontFamily="var(--display)" fontSize="30" fill="#1E1440">{place ? `#${place}` : "#"}</text>
          </g>
        </g>
      )}
      {pose === "resting" && (
        <g className="zz" fill="#FFC83D" fontFamily="var(--display)">
          <text x="170" y="96" fontSize="34">Z</text>
          <text x="196" y="66" fontSize="26">z</text>
          <text x="214" y="42" fontSize="20">z</text>
        </g>
      )}
      {pose === "help" && (
        <g className="wave">
          <path d="M152 206 L190 140" stroke="#F1C49B" strokeWidth="14" strokeLinecap="round" />
          <circle cx="192" cy="134" r="11" fill="#F1C49B" />
          <path d="M206 112 q8 -10 2 -22 M218 124 q12 -6 12 -20" stroke="#FFC83D" strokeWidth="4" fill="none" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

/** Tala at the bench with her mallet. `working` animates her (never with reduced motion). */
export function TalaAtBench({ working, still }: { working: boolean; still: boolean }) {
  return (
    <svg viewBox="0 -14 240 300" role="img" aria-label={working ? "Tala the elf, hammering" : "Tala the elf, waiting at her bench"} className={working && !still ? "" : "tala-still"}>
      <ellipse cx="110" cy="282" rx="80" ry="10" fill="#000" opacity=".3" />
      <g className="tala-bob">
        <path d="M60 270 q-6 -70 50 -110 q56 40 50 110 z" fill="#22CDB8" />
        <path d="M66 232 h88" stroke="#FFC83D" strokeWidth="10" />
        <path d="M78 160 q32 22 64 0 l4 18 q-36 22 -72 0z" fill="#E8392F" />
        <rect x="78" y="262" width="26" height="16" rx="8" fill="#5B3A1C" />
        <rect x="118" y="262" width="26" height="16" rx="8" fill="#5B3A1C" />
        <g transform="translate(10 44)">
          <TalaHead />
        </g>
        <g className="tala-tap">
          <path d="M146 204 L190 172" stroke="#F1C49B" strokeWidth="14" strokeLinecap="round" />
          <rect x="186" y="128" width="10" height="64" rx="4" fill="#8A5A2B" />
          <rect x="172" y="116" width="40" height="26" rx="6" fill="#FF4D8D" />
        </g>
      </g>
    </svg>
  );
}

/** The plaza's skyline: bahay na bato with lit capiz windows and a bell tower. */
export function Skyline({ still }: { still: boolean }) {
  const { houses, panes, tower } = useMemo(() => buildSkyline(), []);
  return (
    <svg className="skyline" viewBox="0 0 1200 280" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {houses.map((h, i) => (
        <g key={`h${i}`}>
          <rect x={h.x} y={h.y} width={h.w} height={h.h} fill={h.fill} />
          <path d={`M${h.x - 8} ${h.y + 4} L${h.x + h.w / 2} ${h.roofPeak} L${h.x + h.w + 8} ${h.y + 4}Z`} fill="#17104A" />
          <rect x={h.x - 4} y={h.y + h.h * 0.45} width={h.w + 8} height="6" fill="#17104A" />
        </g>
      ))}
      {panes.map((p, i) => (
        <g key={`p${i}`}>
          <rect x={p.x} y={p.y} width="20" height="24" rx="2" fill={p.lit ? "#FFE3A3" : "#1B1350"} opacity={p.opacity} />
          {p.lit && <path d={`M${p.x + 10} ${p.y} v24 M${p.x} ${p.y + 12} h20`} stroke="#C99B4E" strokeWidth="1.5" opacity=".7" />}
          {p.parol && (
            <circle cx={p.x + 10} cy={p.y + 12} r="7" fill={p.parol}>
              {!still && <animate attributeName="opacity" values="1;.4;1" dur={`${p.blinkSeconds}s`} repeatCount="indefinite" />}
            </circle>
          )}
        </g>
      ))}
      <rect x={tower.x} y="40" width={tower.width} height="240" fill="#2E2475" />
      <path d={`M${tower.x - 8} 44 L${tower.x + tower.width / 2} 0 L${tower.x + tower.width + 8} 44Z`} fill="#3E3196" />
      <rect x={tower.x + 24} y="70" width="32" height="44" rx="16" fill="#FFDB8A" />
      <rect x={tower.x + 14} y="140" width="52" height="10" fill="#3E3196" />
      <rect x={tower.x + 26} y="170" width="28" height="36" rx="3" fill="#FFE3A3" opacity=".8" />
    </svg>
  );
}

const BULB_COLOURS = ["#FF4D8D", "#FFC83D", "#22CDB8", "#E8392F", "#7DFF9B"];

/** A string of bulb lights that divides the home page's districts. */
export function Bulbs({ count = 40 }: { count?: number }) {
  return (
    <div className="bulbs" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} style={{ "--c": BULB_COLOURS[i % BULB_COLOURS.length], animationDelay: `${(i % 5) * 0.35}s` } as React.CSSProperties} />
      ))}
    </div>
  );
}

/** Three elves at their benches, seen through the workshop window. */
export function WorkshopWindow({ still }: { still: boolean }) {
  const benches: Array<[number, string, number]> = [[70, "#FF4D8D", 0], [240, "#22CDB8", 0.2], [400, "#FFC83D", 0.4]];
  const lights = ["#FF4D8D", "#22CDB8", "#FFC83D", "#E8392F"];
  return (
    <svg viewBox="0 0 480 300" role="img" aria-label="Elves at their workbenches">
      <rect x="0" y="210" width="480" height="90" fill="#C97A2E" />
      <rect x="0" y="206" width="480" height="8" fill="#8A5A2B" />
      {benches.map(([cx, col, delay]) => (
        <g key={cx}>
          <rect x={cx - 60} y="180" width="120" height="14" rx="4" fill="#6B431F" />
          <rect x={cx - 46} y="152" width="40" height="28" rx="3" fill={col} />
          <rect x={cx - 29} y="152" width="6" height="28" fill="#fff" opacity=".8" />
          <g className={still ? "" : "ws-elf"} style={{ animationDelay: `${delay}s` }}>
            <path d={`M${cx} 182 q0 -40 22 -48 q22 8 22 48z`} fill="#2DA45E" />
            <circle cx={cx + 22} cy="118" r="16" fill="#F1C49B" />
            <path d={`M${cx + 6} 112 L${cx + 22} 84 L${cx + 38} 112Z`} fill="#E8392F" />
            <circle cx={cx + 22} cy="84" r="5" fill="#FFF6D6" />
            <circle cx={cx + 17} cy="118" r="2" fill="#1E1440" />
            <circle cx={cx + 27} cy="118" r="2" fill="#1E1440" />
          </g>
        </g>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <circle key={i} cx={20 + i * 40} cy="18" r="6" fill={lights[i % 4]}>
          {!still && <animate attributeName="opacity" values="1;.3;1" dur={`${1.2 + (i % 3) * 0.4}s`} repeatCount="indefinite" />}
        </circle>
      ))}
    </svg>
  );
}

/** The barrio's jeepney, painted for Unwrap. */
export function Jeep() {
  const wheel = (cx: number) => (
    <g className="wheel">
      <circle cx={cx} cy="84" r="16" fill="#130D33" />
      <circle cx={cx} cy="84" r="7" fill="#C2B8E6" />
      <path d={`M${cx} 70 v28 M${cx - 14} 84 h28`} stroke="#130D33" strokeWidth="3" />
    </g>
  );
  return (
    <svg viewBox="0 0 200 110" aria-hidden="true" style={{ display: "block", width: "100%", height: "auto" }}>
      <rect x="30" y="4" width="120" height="18" rx="4" fill="#FFC83D" />
      <text x="90" y="17" textAnchor="middle" fontFamily="Space Mono, monospace" fontWeight="700" fontSize="11" fill="#130D33">UNWRAP · BARRIO</text>
      <path d="M16 30 h150 q18 0 22 22 v26 h-182 v-34 q0 -14 10 -14z" fill="#E8392F" />
      <path d="M10 66 h178" stroke="#FFC83D" strokeWidth="6" />
      <path d="M10 74 h178" stroke="#22CDB8" strokeWidth="4" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x={24 + i * 32} y="38" width="24" height="20" rx="3" fill="#BFE9FF" />)}
      <rect x="158" y="38" width="20" height="20" rx="3" fill="#BFE9FF" />
      <circle cx="190" cy="66" r="5" fill="#FFF6D6" />
      {wheel(46)}
      {wheel(156)}
    </svg>
  );
}

export type Paper = "banig" | "parol" | "capiz";
export type Ribbon = "leaf" | "gold" | "red";

/** The gift box, shared by the stalls, the wrapping table and the reveal. Names are text only. */
export function GiftBox({ paper, ribbon, tag, mini, className, children }: {
  paper: Paper; ribbon: Ribbon; tag?: { to: string; from: string }; mini?: boolean;
  /** The reveal's stages (`untied`, `t1` to `t3`). */
  className?: string;
  /** Drawn on top: the reveal's pull handle and paper shards. */
  children?: ReactNode;
}) {
  return (
    <div className={`gbox rib-${ribbon}${mini ? " mini" : ""}${className ? ` ${className}` : ""}`}>
      <div className="inside" />
      <div className={`base paper-${paper}`} />
      <div className={`lid paper-${paper}`} />
      <div className="rh" />
      <div className="rv" />
      <svg className="bow" viewBox="0 0 130 56" aria-hidden="true">
        <path d="M65 50C46 2 2 0 10 30c4 15 36 20 55 20zm0 0c19-48 63-50 55-20-4 15-36 20-55 20z" fill="currentColor" />
        <path d="M65 50C46 2 2 0 10 30" fill="none" stroke="rgba(0,0,0,.18)" strokeWidth="4" />
        <circle cx="65" cy="47" r="10" fill="currentColor" />
        <circle cx="65" cy="47" r="10" fill="rgba(0,0,0,.18)" />
      </svg>
      {tag && (
        <div className="tag">
          <span>{tag.to}</span>
          <span style={{ fontSize: 18, marginTop: 4 }}>{tag.from}</span>
        </div>
      )}
      {children}
    </div>
  );
}

/** The memory box the interview's answers drop into. */
export function MemoryBox() {
  return (
    <svg viewBox="0 0 360 330" aria-hidden="true">
      <path d="M30 110 L180 60 L330 110 L180 160 Z" fill="#3A2B8F" />
      <path d="M30 110 L180 160 L180 320 L30 270 Z" fill="#FF4D8D" />
      <path d="M330 110 L180 160 L180 320 L330 270 Z" fill="#D63672" />
      <path d="M95 132 L115 139 L115 299 L95 292 Z" fill="#FFC83D" opacity=".9" />
      <path d="M30 110 L-10 60 L140 10 L180 60 Z" fill="#FF77A8" />
      <path d="M330 110 L370 60 L220 10 L180 60 Z" fill="#E0457F" />
    </svg>
  );
}

export type { StationId };

/** The workshop's eight stations, in order (docs/look-and-feel.md, Making). */
export const STATIONS: Array<{ id: StationId; label: string }> = [
  { id: "brief", label: "Brief" },
  { id: "palette", label: "Palette" },
  { id: "words", label: "Words" },
  { id: "message", label: "Message" },
  { id: "oven", label: "Oven" },
  { id: "sprite", label: "Sprite" },
  { id: "controls", label: "Controls" },
  { id: "check", label: "Check" },
];

export function StationIcon({ id }: { id: StationId }) {
  switch (id) {
    case "brief":
      return (
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <rect x="10" y="8" width="32" height="38" rx="4" fill="#F5EEDB" />
          <path d="M16 18h20M16 25h20M16 32h12" stroke="#36206B" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "palette":
      return (
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <rect x="6" y="20" width="12" height="22" rx="3" fill="#3A1013" />
          <rect x="20" y="16" width="12" height="26" rx="3" fill="#F2C14E" />
          <rect x="34" y="22" width="12" height="20" rx="3" fill="#2F6B47" />
          <path d="M26 16 q-4 -8 2 -10" stroke="#F2C14E" strokeWidth="3" fill="none" />
        </svg>
      );
    case "words":
      return (
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <rect x="4" y="12" width="44" height="22" rx="4" fill="#E8392F" />
          <path d="M12 23h28" stroke="#FFF5E6" strokeWidth="4" strokeLinecap="round" />
          <path d="M14 34v12M38 34v12" stroke="#8A5A2B" strokeWidth="4" />
        </svg>
      );
    case "message":
      return (
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <rect x="6" y="12" width="40" height="28" rx="4" fill="#F5EEDB" />
          <path d="M6 14l20 14 20-14" stroke="#E8392F" strokeWidth="3" fill="none" />
          <circle cx="26" cy="30" r="5" fill="#E8392F" />
        </svg>
      );
    case "oven":
      return (
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <rect x="6" y="8" width="40" height="38" rx="5" fill="#5B3A1C" />
          <rect x="11" y="18" width="30" height="22" rx="3" fill="#FF7A2F" />
          <circle cx="14" cy="13" r="2.5" fill="#FFC83D" />
          <circle cx="22" cy="13" r="2.5" fill="#FFC83D" />
        </svg>
      );
    case "sprite":
      return (
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <circle cx="26" cy="28" r="18" fill="#2F6B47" />
          <circle cx="26" cy="28" r="13" fill="#C9822E" />
          <circle cx="22" cy="25" r="3" fill="#FFF4E0" />
          <circle cx="30" cy="31" r="2.5" fill="#E8392F" />
        </svg>
      );
    case "controls":
      return (
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <rect x="4" y="16" width="44" height="22" rx="11" fill="#22CDB8" />
          <path d="M14 23v8M10 27h8" stroke="#130D33" strokeWidth="3" strokeLinecap="round" />
          <circle cx="34" cy="25" r="3" fill="#130D33" />
          <circle cx="40" cy="29" r="3" fill="#130D33" />
        </svg>
      );
    case "check":
      return (
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <circle cx="26" cy="26" r="20" fill="none" stroke="#FF4D8D" strokeWidth="5" />
          <path d="M16 27l7 7 13-15" stroke="#FF4D8D" strokeWidth="5" fill="none" strokeLinecap="round" />
        </svg>
      );
  }
}

export type MemoryTokenKind = "tag" | "heart" | "sign" | "bubble" | "pin" | "note" | "star" | "letter" | "pola";

/** One memory dropped into the box: a token per answer (docs/mockup, the interview). */
export function MemoryToken({ kind }: { kind: MemoryTokenKind }) {
  switch (kind) {
    case "tag":
      return <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 10h20l8 10-8 10H6z" fill="#FFC83D" /><circle cx="12" cy="20" r="3" fill="#130D33" /></svg>;
    case "heart":
      return <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 34S4 24 4 14a8 8 0 0 1 16-2 8 8 0 0 1 16 2c0 10-16 20-16 20z" fill="#FFF5E6" /></svg>;
    case "bubble":
      return <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 8h28v18H18l-8 7v-7H6z" fill="#F5EEDB" /><path d="M12 15h16M12 20h10" stroke="#36206B" strokeWidth="2.5" strokeLinecap="round" /></svg>;
    case "pin":
      return <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 36s-11-11-11-19a11 11 0 0 1 22 0c0 8-11 19-11 19z" fill="#22CDB8" /><circle cx="20" cy="17" r="4" fill="#130D33" /></svg>;
    case "note":
      return <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M15 28V9l16-4v19" stroke="#FFC83D" strokeWidth="3.5" fill="none" /><circle cx="11" cy="29" r="5" fill="#FFC83D" /><circle cx="27" cy="25" r="5" fill="#FFC83D" /></svg>;
    case "star":
      return <svg viewBox="0 0 40 40" aria-hidden="true"><polygon points="20,3 25,15 38,15 28,23 32,36 20,28 8,36 12,23 2,15 15,15" fill="#FF9466" /></svg>;
    case "letter":
      return <svg viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="9" width="32" height="22" rx="3" fill="#F5EEDB" /><path d="M4 11l16 11 16-11" stroke="#E8392F" strokeWidth="2.5" fill="none" /></svg>;
    case "sign":
      return <svg viewBox="0 0 40 40" aria-hidden="true"><rect x="5" y="8" width="30" height="24" rx="4" fill="#22CDB8" /><path d="M11 22 q4 -8 8 0 t8 0" stroke="#130D33" strokeWidth="3" fill="none" strokeLinecap="round" /></svg>;
    case "pola":
      return <svg viewBox="0 0 40 40" aria-hidden="true"><rect x="6" y="4" width="28" height="32" rx="2" fill="#fff" /><rect x="9" y="7" width="22" height="20" fill="#C98E64" /><circle cx="20" cy="15" r="5" fill="#F3E3C3" /></svg>;
  }
}
