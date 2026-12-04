// Short sounds made in the browser with the Web Audio API: no audio files, no music.
// Off by default; nothing plays until the visitor turns sound on (docs/look-and-feel.md, Sound).

export type SoundName = "chime" | "pop" | "blip" | "thud" | "rip" | "fanfare";

type Tone = [freq: number, at: number, dur: number, type: OscillatorType, gain: number];

const SOUNDS: Record<SoundName, Tone[]> = {
  chime: [784, 988, 1175, 1568].map((f, i): Tone => [f, i * 0.08, 0.35, "triangle", 0.12]),
  pop: [[660, 0, 0.08, "square", 0.05], [990, 0.05, 0.1, "triangle", 0.08]],
  blip: [[520, 0, 0.07, "sine", 0.08]],
  thud: [[110, 0, 0.25, "sine", 0.2]],
  rip: [220, 380, 300, 520, 260, 450].map((f, i): Tone => [f, i * 0.02, 0.05, "sawtooth", 0.04]),
  fanfare: [523, 659, 784, 1047, 784, 1047].map((f, i): Tone => [f, i * 0.11, 0.3, "square", 0.06]),
};

let ctx: AudioContext | null = null;
let on = false;

export function soundOn(): boolean {
  return on;
}

/** Turn sound on or off. Must be called from a tap or key press, so the browser allows audio. */
export function setSound(next: boolean): boolean {
  if (next && !ctx) {
    try {
      ctx = new AudioContext();
    } catch (err) {
      console.warn("Sound is not available in this browser", err);
      on = false;
      return on;
    }
  }
  on = next;
  return on;
}

export function play(name: SoundName): void {
  if (!on || !ctx) return;
  const start = ctx.currentTime;
  for (const [freq, at, dur, type, gain] of SOUNDS[name]) {
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    const t = start + at;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    vol.gain.setValueAtTime(0, t);
    vol.gain.linearRampToValueAtTime(gain, t + 0.01);
    vol.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(vol).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}
