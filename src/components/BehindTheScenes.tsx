import { useEffect, useRef } from "react";
import { NOTES } from "../lib/notes.ts";
import type { ScreenName } from "../lib/routes.ts";

/** The ⓘ drawer: what runs behind the screen you are on, and which Netlify primitive does it. */
export function BehindTheScenes({ screen, open, onClose }: { screen: ScreenName; open: boolean; onClose: () => void }) {
  const note = NOTES[screen];
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); opener?.focus(); };
  }, [open, onClose]);
  return (
    <>
      {open && <button type="button" className="scrim" aria-label="Close behind the scenes" tabIndex={-1} onClick={onClose} />}
      <aside id="behind-the-scenes" className={`drawer${open ? " open" : ""}`} aria-label="Behind the scenes" aria-hidden={!open} inert={!open}>
        <button ref={closeRef} type="button" className="iconbtn close" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <h2>{note.title}</h2>
        <p>{note.what}</p>
        {note.status && <p className="status"><b>Today:</b> {note.status}</p>}
        <h3>Behind the scenes</h3>
        <ul>{note.behind.map((line) => <li key={line}>{line}</li>)}</ul>
        <h3>Netlify primitives here</h3>
        <ul className="prims">
          {note.primitives.map(([name, job]) => <li key={name} className="prim"><b>{name}</b> · {job}</li>)}
        </ul>
      </aside>
    </>
  );
}
