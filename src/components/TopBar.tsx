import { useEffect, useState } from "react";
import { LogoMark } from "../art/art.tsx";
import { countdownAt, pad2 } from "../lib/countdown.ts";
import { onSoundChange, play, setSound, soundOn } from "../lib/sound.ts";
import { Link } from "../router.tsx";
import { useNow } from "./hooks.ts";

function Countdown() {
  const c = countdownAt(useNow(1000));
  if (c.mode === "pasko") {
    return (
      <div className="clock">
        <span className="pasko">Maligayang Pasko!</span>
      </div>
    );
  }
  const label = `${c.days} days, ${c.hours} hours and ${c.minutes} minutes to Noche Buena`;
  return (
    <div className="clock" role="timer" aria-label={label} title="Countdown to Noche Buena (midnight, Dec 25, Manila)">
      <span className="lbl" aria-hidden="true">Noche<br />Buena in</span>
      <span className="seg" aria-hidden="true">{pad2(c.days)}<small>days</small></span>
      <span className="seg" aria-hidden="true">{pad2(c.hours)}<small>hrs</small></span>
      <span className="seg" aria-hidden="true">{pad2(c.minutes)}<small>min</small></span>
      <span className="seg" aria-hidden="true">{pad2(c.seconds)}<small>sec</small></span>
    </div>
  );
}

function SoundButton() {
  const [on, setOn] = useState(soundOn);
  useEffect(() => onSoundChange(setOn), []);
  const toggle = () => {
    const next = setSound(!on);
    setOn(next);
    if (next) play("chime");
  };
  return (
    <button type="button" className="iconbtn teal" data-sound-toggle onClick={toggle} aria-pressed={on} aria-label="Sound" title={on ? "Sound is on" : "Sound is off"}>
      {on ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M17 9l4 6M21 9l-4 6" /></svg>
      )}
    </button>
  );
}

export function TopBar({ infoOpen, onInfo }: { infoOpen: boolean; onInfo: () => void }) {
  return (
    <header className="topbar gut">
      <Link href="/" className="logo" aria-label="Unwrap home"><LogoMark /><span>Unwrap</span></Link>
      <div className="spacer" />
      <Countdown />
      <SoundButton />
      <button type="button" className="iconbtn gold" onClick={onInfo} aria-expanded={infoOpen} aria-controls="behind-the-scenes" aria-label="Behind the scenes" title="Behind the scenes">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 11v6M12 7.2v.1" /></svg>
      </button>
    </header>
  );
}
