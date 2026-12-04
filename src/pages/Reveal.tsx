import { GiftBox } from "../art/art.tsx";
import { Link } from "../router.tsx";

/**
 * The reveal (placeholder). Phase 3 serves this page from a function that finds the gift by the
 * link's hash; then the ribbon pulls, the paper tears and the tab opens the gift. No link opens a
 * gift yet, so this page never looks one up.
 */
export function Reveal() {
  return (
    <div className="scene uw-scene">
      <div className="uw-stage gut">
        <span className="uw-sub">A gift for you</span>
        <div className="uw-hint">Pull the ribbon</div>
        <GiftBox paper="banig" ribbon="leaf" />
        <p className="soon-note"><b>Not quite yet.</b> Gifts open here once the workshop is ready. This box is a placeholder.</p>
        <Link href="/" className="big-btn">Visit the barrio</Link>
      </div>
    </div>
  );
}
