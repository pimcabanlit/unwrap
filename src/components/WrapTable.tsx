// The wrapping table (docs/look-and-feel.md, Send): the giver picks the paper and the ribbon, the tag
// shows the names from the answers, and "Wrap it and get the link" asks POST /api/gifts/{id}/link. The
// link comes back this once: only its hash is kept, so the page says to copy it now.

import { useEffect, useRef, useState } from "react";
import { GiftBox, type Paper, type Ribbon } from "../art/art.tsx";
import { ApiError, readDraft, wrapGift } from "../lib/api.ts";
import { play } from "../lib/sound.ts";

const PAPERS: Array<{ id: Paper; label: string }> = [
  { id: "banig", label: "Banig" },
  { id: "parol", label: "Parol night" },
  { id: "capiz", label: "Capiz" },
];
const RIBBONS: Array<{ id: Ribbon; label: string }> = [
  { id: "leaf", label: "Green ribbon" },
  { id: "gold", label: "Gold ribbon" },
  { id: "red", label: "Red ribbon" },
];

export function WrapTable({ giftId, onBack, onLost }: {
  giftId: string;
  onBack: () => void;
  /** The gift was wrapped elsewhere, or isn't ready: ask for the status again. */
  onLost: () => void;
}) {
  const [paper, setPaper] = useState<Paper>("banig");
  const [ribbon, setRibbon] = useState<Ribbon>("leaf");
  const [names, setNames] = useState<{ to: string; from: string } | null>(null);
  const [wrapping, setWrapping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<"copied" | "selected" | null>(null);
  const code = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    readDraft(giftId)
      .then((d) => alive && setNames({ to: d.answers.recipientName, from: d.answers.giverName }))
      .catch(() => alive && setNames({ to: "", from: "" }));
    return () => {
      alive = false;
    };
  }, [giftId]);

  async function wrap() {
    if (wrapping || link) return;
    setWrapping(true);
    setError(null);
    try {
      const made = await wrapGift(giftId, { paper, ribbon });
      setLink(`${window.location.origin}${made.link}`);
      play("fanfare");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong in the workshop. Try again.");
      if (err instanceof ApiError && (err.code === "wrapped" || err.code === "not_ready")) onLost();
    } finally {
      setWrapping(false);
    }
  }

  // The button that was pressed is gone: the card takes the focus, so it is in view and read out.
  useEffect(() => {
    if (link) card.current?.focus();
  }, [link]);

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied("copied");
    } catch {
      // No clipboard (an insecure page, or the browser said no): select the link so it can be copied by hand.
      if (code.current) {
        const range = document.createRange();
        range.selectNodeContents(code.current);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      setCopied("selected");
    }
  }

  const to = names?.to ?? "";
  const tag = names && names.to && names.from ? { to: `Para kay ${names.to}`, from: `from ${names.from}` } : undefined;
  const chosen = link !== null;

  return (
    <div className="wr-grid">
      <div className="wr-box">
        <GiftBox paper={paper} ribbon={ribbon} tag={tag} />
      </div>
      <div className="choose">
        <div className="band-head">
          <span className="kicker">The wrapping table</span>
          <h1 className="h-l">{to ? `Wrap it for ${to}.` : "Wrap it up."}</h1>
        </div>
        <fieldset className="wr-set" disabled={chosen || wrapping}>
          <legend>Paper</legend>
          <div className="swatches">
            {PAPERS.map((p) => (
              <button key={p.id} type="button" className={`swatch paper-${p.id}`} aria-pressed={paper === p.id}
                onClick={() => { setPaper(p.id); play("pop"); }}>
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="wr-set" disabled={chosen || wrapping}>
          <legend>Ribbon</legend>
          <div className="swatches ribbons">
            {RIBBONS.map((r) => (
              <button key={r.id} type="button" className={`swatch rib-${r.id}`} aria-pressed={ribbon === r.id} aria-label={r.label}
                onClick={() => { setRibbon(r.id); play("pop"); }} />
            ))}
          </div>
        </fieldset>
        {link ? (
          <div className="linkcard" role="status" tabIndex={-1} ref={card}>
            <b className="lc-head">Wrapped! Here's {to ? `${to}'s` : "their"} link.</b>
            <div className="lk">
              <code ref={code}>{link}</code>
              <button type="button" className="copy" onClick={() => void copy()}>{copied === "copied" ? "Copied" : copied === "selected" ? "Selected" : "Copy"}</button>
            </div>
            <small>
              {copied === "selected" ? "The link is selected: copy it from here. " : ""}
              Copy it now. For privacy Unwrap keeps only a scrambled version, so it can't show the link again.
              Send it only to {to || "them"}: anyone with the link can open the gift, and take it down.
            </small>
            <div className="btn-row">
              <a className="big-btn" href={link} target="_blank" rel="noopener noreferrer">Open it as they will →</a>
            </div>
          </div>
        ) : (
          <div className="btn-row">
            <button type="button" className="big-btn pink" onClick={() => void wrap()} disabled={wrapping}>
              {wrapping ? "Wrapping…" : "Wrap it and get the link"}
            </button>
            <button type="button" className="big-btn" onClick={onBack} disabled={wrapping}>← Back to the bench</button>
          </div>
        )}
        {!link && <p className="wr-note">Once it's wrapped, the gift can't take more changes.</p>}
        {error && <p className="alt-error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
