// The tweak bench (docs/look-and-feel.md, Preview and tweaks): the checked gift on the easel, with "Play
// the whole gift" opening its preview as its own page (no page can frame a preview), and the giver's
// changes in plain words. Each of the gift's changes is a coin; spending one sends the change to Tala
// (POST /api/gifts/{id}/tweak) and the workshop goes back to the bench. "Wrap it up" opens the wrapping table. The coins and every message come
// from the status answer and the route's answer, never from a guess on the page.

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, tweakGift, type GiftStatus } from "../lib/api.ts";
import { play } from "../lib/sound.ts";

/** The changes a gift can take (CAP_TWEAKS_PER_GIFT's default), drawn as coins. */
const COINS = 2;
const MAX = 200;
const IDEAS = ["make it snow", "use her nickname", "make the game a little slower"];

export function TweakBench({ giftId, status, onTweaked, onRefresh, onWrap }: {
  giftId: string;
  status: GiftStatus;
  /** The change went to Tala: the workshop goes back to the bench. */
  onTweaked: (tweaksLeft: number) => void;
  /** Ask for the status again, so the coins and the message come from the server. */
  onRefresh: () => void;
  /** "Wrap it up": the wrapping table. */
  onWrap: () => void;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = Math.max(0, Math.min(COINS, status.tweaksLeft));
  const length = [...text].length;
  const open = left > 0 && status.message === null;
  const [asking, setAsking] = useState(false);
  const [played, setPlayed] = useState(() => hasPlayed(giftId, status.preview));
  useEffect(() => setPlayed(hasPlayed(giftId, status.preview)), [giftId, status.preview]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const tweak = text.trim();
    if (!tweak || sending) return;
    if (length > MAX) {
      setError(`That's over ${MAX} characters.`);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const answer = await tweakGift(giftId, tweak);
      play("blip");
      onTweaked(answer.tweaksLeft);
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : "Something went wrong in the workshop. Try again.");
      if (err instanceof ApiError && (err.code === "tweak_cap" || err.code === "closed" || err.code === "no_more" || err.code === "not_ready")) {
        onRefresh();
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="tw-grid">
      <div className="easel">
        <div className="canvas-frame">
          <div className="stamp tw-stamp">
            <div className="ink">Checked!</div>
            <ul>
              <li>✓ Nothing outside the gift was touched</li>
              <li>✓ It opens and plays</li>
              <li>✓ Every part is filled in</li>
            </ul>
          </div>
        </div>
      </div>
      <div className="tw-side">
        <div className="band-head">
          <h1 className="h-l">Change anything</h1>
          <p className="lead">Say it like you'd say it to a friend. Tala does the rest, and the workshop checks it again.</p>
        </div>
        <div className="coins" role="img" aria-label={`${left} of ${COINS} changes left`}>
          {Array.from({ length: COINS }, (_, i) => (
            <span key={i} className={i < left ? "coin" : "coin spent"} aria-hidden="true">✦</span>
          ))}
          <span className="coins-left" aria-hidden="true">{left === 1 ? "1 change left" : `${left} changes left`}</span>
        </div>
        {status.message && <p className="tw-note" role="status">{status.message}</p>}
        {open ? (
          <form className="wishbox" onSubmit={(e) => void send(e)}>
            <div className="chips" aria-label="Ideas">
              {IDEAS.map((idea) => (
                <button key={idea} type="button" className="chip" onClick={() => setText(idea)} disabled={sending}>{idea}</button>
              ))}
            </div>
            <div className="row">
              <input
                id="tweak"
                aria-label="Your change, in your own words"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={MAX * 2}
                autoComplete="off"
                aria-describedby="tweak-count"
                aria-invalid={length > MAX}
                disabled={sending}
                placeholder="make it snow"
              />
              <button className="send" type="submit" aria-label="Send to Tala" disabled={sending || !text.trim() || length > MAX}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </button>
            </div>
            <small id="tweak-count" className={length > MAX ? "tw-count over" : "tw-count"}>{length}/{MAX}</small>
            {sending && <p className="runner" role="status">Sending your change to Tala…</p>}
            {error && <p className="alt-error" role="alert">{error}</p>}
          </form>
        ) : (
          !status.message && <p className="tw-note" role="status">No changes left for this gift. It's ready to wrap.</p>
        )}
        <div className="btn-row">
          {status.preview && (
            <button type="button" className="big-btn teal" onClick={() => setAsking(true)}>Play the whole gift</button>
          )}
          <button type="button" className="big-btn pink" onClick={onWrap} disabled={sending || !played} aria-describedby={played ? undefined : "wrap-lock"}>Wrap it up →</button>
        </div>
        {!played && <p className="tw-lock" id="wrap-lock">Play the whole gift first. Then you can wrap it.</p>}
      </div>
      {status.preview && asking && (
        <PlayNote preview={status.preview} onOpen={() => { markPlayed(giftId, status.preview!); setPlayed(true); }} onClose={() => setAsking(false)} />
      )}
    </div>
  );
}

// "Wrap it up" opens once the giver has opened this version of the gift: a tweak makes a new preview, so
// it asks again. Kept per gift in this browser; with storage off it opens after this visit's first play.
const playedKey = (giftId: string) => `unwrap.played.${giftId}`;
function hasPlayed(giftId: string, preview: string | null): boolean {
  if (!preview) return true;
  try {
    return localStorage.getItem(playedKey(giftId)) === preview;
  } catch {
    return false;
  }
}
function markPlayed(giftId: string, preview: string): void {
  try {
    localStorage.setItem(playedKey(giftId), preview);
  } catch {
    /* storage is off: this visit remembers it */
  }
}

/** Before the gift opens in a new tab: what to do there, and to come back here to wrap it. */
function PlayNote({ preview, onOpen, onClose }: { preview: string; onOpen: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal?.();
    const onCancel = () => onClose();
    dialog.addEventListener("close", onCancel);
    return () => dialog.removeEventListener("close", onCancel);
  }, [onClose]);
  return (
    <dialog ref={ref} className="play-note" aria-labelledby="play-note-title">
      <h2 id="play-note-title">Your gift opens in a new tab</h2>
      <p>Play it all the way through, the way they will. Nobody else can see it yet.</p>
      <p><b>Then come back to this tab</b> and press <b>Wrap it up</b>. Wrapping makes the private link you send.</p>
      <div className="btn-row">
        <a className="big-btn teal" href={preview} target="_blank" rel="noopener noreferrer" onClick={() => { onOpen(); ref.current?.close(); }}>Open the gift</a>
        <button type="button" className="link-btn" onClick={() => ref.current?.close()}>Not now</button>
      </div>
    </dialog>
  );
}
