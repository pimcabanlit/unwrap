// The reveal (docs/look-and-feel.md, Reveal; docs/architecture.md, How one gift flows, steps 9 and 10).
// The page sends the token from its address to POST /api/reveal, in the body, and draws the box from the
// answer: the gift's palette, the paper and ribbon, the tag. Drag the ribbon (or tap, or Enter) to untie
// it, tap the paper three times to tear it, the lid pops, and the tab goes to the gift. With reduced
// motion it is one "Open" button and a fade. "Write back to …" (a thank-you note only the giver reads,
// netlify/lib/notes.mts) and "Take this gift down" sit under the box. An unknown link and a taken-down
// gift look alike.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { PALETTES } from "../../template/assets/palettes.js";
import { GiftBox } from "../art/art.tsx";
import { useReducedMotion } from "../components/hooks.ts";
import { cleanNote, isKind, NOTE_MAX } from "../../shared/note.ts";
import { ApiError, revealGift, sendNote, takeDownGift, type RevealedGift } from "../lib/api.ts";
import { play } from "../lib/sound.ts";
import { Link, useNav } from "../router.tsx";

type Phase =
  | { name: "loading" }
  | { name: "trouble"; message: string }
  | { name: "gone" }
  | { name: "takenDown" }
  | { name: "live"; gift: RevealedGift };

/** Where a gift lives: a deploy of the template (the server checks this too; the page never follows another). */
const GIFT_ORIGIN = /^https:\/\/([a-z0-9-]+--)?unwrap-gifts-pim\.netlify\.app\/$/;

/** Taps on the paper before the lid pops. */
const TEARS = 3;
const DRAG_TO_UNTIE = 90;

export function Reveal() {
  const { route } = useNav();
  const token = route.name === "reveal" ? route.token : "";
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    let alive = true;
    setPhase({ name: "loading" });
    revealGift(token)
      .then((gift) => alive && setPhase({ name: "live", gift }))
      .catch((err: unknown) => {
        if (!alive) return;
        if (err instanceof ApiError && err.status === 404) setPhase({ name: "gone" });
        else setPhase({ name: "trouble", message: err instanceof Error ? err.message : "Something went wrong. Try again." });
      });
    return () => {
      alive = false;
    };
  }, [token, round]);

  switch (phase.name) {
    case "loading":
      return (
        <div className="scene uw-scene">
          <div className="uw-stage gut" role="status">
            <h1 className="uw-sub uw-h1">A gift for you</h1>
            <div className="uw-hint">Finding your gift…</div>
          </div>
        </div>
      );
    case "trouble":
      return (
        <div className="scene uw-scene">
          <div className="uw-stage gut">
            <h1 className="uw-sub uw-h1">A gift for you</h1>
            <div className="uw-hint">Something went wrong</div>
            <p className="alt-error" role="alert">{phase.message}</p>
            <button type="button" className="big-btn" onClick={() => setRound((n) => n + 1)}>Try again</button>
          </div>
        </div>
      );
    case "gone":
      return <Gone title="This gift isn't here any more." line="The link may be mistyped, or the gift was taken down." />;
    case "takenDown":
      return <Gone title="This gift was taken down." line="Its photos, answers and any note are deleted, and the link is closed for everyone." />;
    case "live":
      return <Box gift={phase.gift} token={token} onTakenDown={() => setPhase({ name: "takenDown" })} />;
  }
}

function Gone({ title, line }: { title: string; line: string }) {
  return (
    <div className="scene gone-scene">
      <div className="gone">
        <div className="gone-mark" aria-hidden="true">?</div>
        <h1 className="gone-title">{title}</h1>
        <span>{line}</span>
        <Link href="/" className="big-btn">Visit the barrio</Link>
      </div>
    </div>
  );
}

/** The gift's palette as the scene's colours; Unwrap's own reds when it names none. */
function paletteStyle(name: string | null): CSSProperties {
  const p = name && Object.hasOwn(PALETTES, name) ? PALETTES[name as keyof typeof PALETTES] : PALETTES["noche-buena"];
  return { "--g-bg": p.background, "--g-primary": p.primary, "--g-text": p.text } as CSSProperties;
}

function Box({ gift, token, onTakenDown }: { gift: RevealedGift; token: string; onTakenDown: () => void }) {
  const still = useReducedMotion();
  // 0: tied, 1 to TEARS: untied and torn that many times, then open.
  const [stage, setStage] = useState(0);
  const [open, setOpen] = useState(false);
  const [pull, setPull] = useState(0);
  const [shards, setShards] = useState<Array<{ id: number; x: number; y: number; dx: number; dy: number; r: number }>>([]);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const untiedByDrag = useRef(false);
  const shardId = useRef(0);

  const [confetti, setConfetti] = useState<Array<{ id: number; dx: number; dy: number; r: number; c: string }>>([]);

  const openGift = useCallback(() => {
    if (open) return;
    setOpen(true);
    play("fanfare");
    if (!still) {
      const colours = ["#F2C14E", "#FF4D8D", "#22CDB8", "#FFF4E0", "#E8392F"];
      setConfetti(Array.from({ length: 40 }, (_, i) => ({
        id: i, dx: Math.random() * 700 - 350, dy: Math.random() * 500 - 420, r: Math.random() * 900 - 450, c: colours[i % colours.length]!,
      })));
    }
    // The tab goes to the gift once the lid has popped (or the fade has run).
    if (GIFT_ORIGIN.test(gift.preview)) window.setTimeout(() => window.location.assign(gift.preview), still ? 600 : 1700);
  }, [gift.preview, open, still]);

  const untie = () => {
    setStage(1);
    setPull(0);
    play("rip");
  };

  const tear = (x: number, y: number) => {
    const next = stage + 1;
    setStage(next);
    play("rip");
    const r = box.current?.getBoundingClientRect();
    if (r) {
      const made = Array.from({ length: 4 }, () => ({
        id: shardId.current++, x: x - r.left - 35, y: y - r.top - 40,
        dx: Math.random() * 500 - 250, dy: Math.random() * 300 - 380, r: Math.random() * 720 - 360,
      }));
      setShards((s) => [...s, ...made]);
      window.setTimeout(() => setShards((s) => s.filter((x) => !made.includes(x))), 1100);
    }
    if (next > TEARS) openGift();
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (stage !== 0 || open) return;
    drag.current = { x: e.clientX, id: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture isn't available: the drag still works while the pointer stays on the box.
    }
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || stage !== 0) return;
    const dx = e.clientX - drag.current.x;
    setPull(Math.max(-40, Math.min(160, dx)));
    if (Math.abs(dx) > DRAG_TO_UNTIE) {
      drag.current = null;
      untiedByDrag.current = true;
      untie();
    }
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (open) return;
    if (untiedByDrag.current) {
      untiedByDrag.current = false;
      return;
    }
    if (stage === 0) {
      drag.current = null;
      untie();
    } else if (stage <= TEARS) {
      tear(e.clientX, e.clientY);
    }
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (open) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (stage === 0) untie();
    else tear(r.left + r.width / 2, r.top + r.height / 2);
  };

  const tag = { to: `Para kay ${gift.to}`, from: `from ${gift.from}` };
  const hint = open ? "Ta-da!" : still ? "Open it when you're ready" : stage === 0 ? "Pull the ribbon" : "Now tear the paper!";
  const sub = open ? "" : still ? "" : stage === 0 ? "Drag it, or tap the box" : `Tap the box ${TEARS - stage + 1 === 1 ? "once more" : `${TEARS - stage + 1} times`}`;
  const tears = Math.min(Math.max(0, stage - 1), TEARS - 1);
  const cls = ["uw-box", stage > 0 ? "untied" : "", ...Array.from({ length: tears }, (_, i) => `t${i + 1}`), open ? `t${TEARS}` : ""]
    .filter(Boolean).join(" ");

  return (
    <div className={`scene uw-scene gift-pal${open ? " burst" : ""}${open && still ? " fading" : ""}`} style={paletteStyle(gift.palette)}>
      {!still && <div className="rays" aria-hidden="true" />}
      <div className="uw-stage gut">
        <h1 className="uw-sub uw-h1">A gift for you</h1>
        <div className="uw-hint" aria-live="polite">{hint}</div>
        {still ? (
          <>
            <GiftBox paper={gift.wrap.paper} ribbon={gift.wrap.ribbon} tag={tag} />
            <button type="button" className="big-btn" onClick={openGift} disabled={open}>{open ? "Opening…" : "Open"}</button>
          </>
        ) : (
          <div
            ref={box}
            className="uw-hold"
            role="button"
            tabIndex={0}
            aria-label={stage === 0 ? "The gift. Drag the ribbon, tap, or press Enter to untie it." : "The gift. Tap or press Enter to tear the paper."}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => { drag.current = null; setPull(0); }}
            onKeyDown={onKey}
          >
            <GiftBox paper={gift.wrap.paper} ribbon={gift.wrap.ribbon} tag={tag} className={cls}>
              {stage === 0 && <div className="pull" style={pull ? { transform: `translateX(${pull}px)`, animation: "none" } : undefined} aria-hidden="true" />}
              {shards.map((s) => (
                <div key={s.id} className={`shard paper-${gift.wrap.paper}`} aria-hidden="true"
                  style={{ left: s.x, top: s.y, "--dx": `${s.dx}px`, "--dy": `${s.dy}px`, "--r": `${s.r}deg` } as CSSProperties} />
              ))}
            </GiftBox>
          </div>
        )}
        <span className="uw-sub">{sub}</span>
        {confetti.length > 0 && (
          <div className="uw-confetti" aria-hidden="true">
            {confetti.map((c) => <i key={c.id} style={{ background: c.c, "--dx": `${c.dx}px`, "--dy": `${c.dy}px`, "--r": `${c.r}deg` } as CSSProperties} />)}
          </div>
        )}
        {!open && (gift.sample
          ? <p className="sample-note">A sample gift about people we made up. Everyone can open it, so it stays up for the next visitor.</p>
          : (
            <>
              <WriteBack token={token} from={gift.from} />
              <TakeDown token={token} onTakenDown={onTakenDown} />
            </>
          ))}
      </div>
    </div>
  );
}

/** "Write back to Mara": a short thank-you note that only the giver reads, on their own gift's page. */
function WriteBack({ token, from }: { token: string; from: string }) {
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const length = [...cleanNote(text)].length;

  useEffect(() => {
    if (writing) area.current?.focus();
  }, [writing]);

  async function send(e: { preventDefault(): void }) {
    e.preventDefault();
    const note = cleanNote(text);
    const kind = isKind(note);
    if (kind !== true) return setError(kind);
    setSending(true);
    setError(null);
    try {
      await sendNote(token, note);
      play("chime");
      setSent(true);
      setWriting(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <p className="note-sent" role="status">
        Sent. {from} will see it on the page where they made this gift. <button type="button" className="note-again" onClick={() => { setSent(false); setWriting(true); }}>Write it again</button>
      </p>
    );
  }
  if (!writing) {
    return <button type="button" className="note-btn" onClick={() => setWriting(true)}>Write back to {from}</button>;
  }
  return (
    <form className="note-card" onSubmit={(e) => void send(e)}>
      <label htmlFor="note">A note for {from}</label>
      <textarea
        id="note"
        ref={area}
        value={text}
        rows={4}
        maxLength={NOTE_MAX * 2}
        onChange={(e) => setText(e.target.value)}
        aria-describedby="note-help note-count"
        aria-invalid={length > NOTE_MAX}
        disabled={sending}
        placeholder="Salamat! I loved it."
      />
      <div className="note-meta">
        <span id="note-help">Only {from} reads this. Writing again replaces it.</span>
        <small id="note-count" className={length > NOTE_MAX ? "over" : undefined}>{length}/{NOTE_MAX}</small>
      </div>
      <div className="row">
        <button type="button" className="keep" onClick={() => { setWriting(false); setError(null); }} disabled={sending}>Not now</button>
        <button type="submit" className="send" disabled={sending || length === 0 || length > NOTE_MAX}>{sending ? "Sending…" : "Send"}</button>
      </div>
      {error && <span className="note-error" role="alert">{error}</span>}
    </form>
  );
}

function TakeDown({ token, onTakenDown }: { token: string; onTakenDown: () => void }) {
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const yes = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (asking) yes.current?.focus();
  }, [asking]);

  async function takeDown() {
    setSending(true);
    setError(null);
    try {
      await takeDownGift(token);
      play("thud");
      onTakenDown();
    } catch (err) {
      // A link that no longer opens anything was taken down already.
      if (err instanceof ApiError && err.status === 404) onTakenDown();
      else setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setSending(false);
    }
  }

  if (!asking) {
    return <button type="button" className="td-btn" onClick={() => setAsking(true)}>Take this gift down</button>;
  }
  return (
    <div className="confirm" role="group" aria-labelledby="td-q">
      <b id="td-q">Take this gift down?</b>
      <span>This deletes the photos, the answers and any note, and closes the link for everyone, for good.</span>
      <div className="row">
        <button type="button" className="keep" onClick={() => setAsking(false)} disabled={sending}>Keep it</button>
        <button type="button" className="danger" ref={yes} onClick={() => void takeDown()} disabled={sending}>
          {sending ? "Taking it down…" : "Take it down"}
        </button>
      </div>
      {error && <span className="td-error" role="alert">{error}</span>}
    </div>
  );
}
