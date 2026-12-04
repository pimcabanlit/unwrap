import { MemoryBox, TalaFace } from "../art/art.tsx";

/**
 * Tell Tala (placeholder). Phase 2, task 2 brings the privacy notice first, Tala's questions one at a
 * time, the photos and the memory box filling up. Nothing here is saved yet.
 */
export function Interview() {
  return (
    <div className="scene iv-scene">
      <div className="iv-grid gut">
        <section className="chatcard" aria-labelledby="iv-title">
          <div className="chat-head">
            <div className="av"><TalaFace /></div>
            <div>
              <b id="iv-title">Tala</b>
              <small>Head elf · building gifts tonight</small>
            </div>
          </div>
          <div className="chat" aria-live="polite">
            <div className="msg tala">Hi! I'm Tala, and I'll be building the gift.</div>
            <div className="msg tala">My questions aren't ready yet. The workshop opens very soon, so come back in a little while.</div>
          </div>
          <div className="composer">
            <div className="row">
              <input disabled placeholder="Tala's questions arrive soon" aria-label="Your answer" />
              <button type="button" className="send" disabled aria-label="Send to Tala">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </button>
            </div>
            <div className="meta-row"><span>Nothing is saved yet</span><span /></div>
          </div>
        </section>
        <div className="boxcol">
          <div className="memorybox"><MemoryBox /></div>
          <div>
            <div className="boxcount">0 of 9 memories</div>
            <p className="lead" style={{ fontSize: 15 }}>Every answer goes in the box. Tala builds from what's inside.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
