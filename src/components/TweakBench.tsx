// The tweak bench (docs/look-and-feel.md, Preview and tweaks): the checked gift on the easel, with "Play
// the whole gift" opening its preview as its own page (no page can frame a preview), and the giver's
// changes in plain words. Each of the gift's changes is a coin; spending one sends the change to Tala
// (POST /api/gifts/{id}/tweak) and the workshop goes back to the bench. "Wrap it up" opens the wrapping table. The coins and every message come
// from the status answer and the route's answer, never from a guess on the page.

import { useState, type FormEvent } from "react";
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
              <li>✓ Only the two gift files changed</li>
              <li>✓ The preview opens</li>
              <li>✓ Every part filled in</li>
            </ul>
          </div>
        </div>
      </div>
      <div className="tw-side">
        <div className="band-head">
          <span className="kicker">The tweak bench</span>
          <h1 className="h-l">Only you can see this. Change anything.</h1>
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
            <label className="tw-label" htmlFor="tweak">Your change</label>
            <div className="row">
              <input
                id="tweak"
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
            <a className="big-btn teal" href={status.preview} target="_blank" rel="noopener noreferrer">Play the whole gift</a>
          )}
          <button type="button" className="big-btn pink" onClick={onWrap} disabled={sending}>Wrap it up →</button>
        </div>
      </div>
    </div>
  );
}
