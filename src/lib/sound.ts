// Short sounds and the home page's maracas loop, made in the browser with the Web Audio API: no audio
// files, no recorded or third-party music. Off by default; nothing plays until the visitor turns sound on
// (docs/look-and-feel.md, Sound).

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
const listeners = new Set<(on: boolean) => void>();

export function soundOn(): boolean {
  return on;
}

/** Hear when sound is turned on or off; returns the unsubscribe. */
export function onSoundChange(listener: (on: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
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
  if (next) void ctx?.resume();
  on = next;
  for (const listener of listeners) listener(on);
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

/**
 * The home page's loop, our own: maracas on every eighth note (the offbeats louder, a quick roll before
 * each bar's end), sleigh bells on beats two and four, a soft bass and a plucked tune in C major
 * pentatonic over C, G, A minor and F. Four bars at 112 beats a minute, about 8.6 seconds, then again.
 */
export const LOOP = {
  bpm: 112,
  steps: 32,
  /** Eighth-note steps: [step, note]. */
  bass: [[0, "C3"], [8, "G2"], [16, "A2"], [24, "F2"]] as Array<[number, string]>,
  tune: [
    [0, "E5"], [2, "G5"], [3, "A5"], [4, "G5"], [6, "E5"],
    [8, "D5"], [10, "G5"], [12, "D5"], [13, "E5"],
    [16, "C5"], [18, "E5"], [20, "A5"], [22, "G5"],
    [24, "A4"], [26, "C5"], [28, "D5"], [30, "C5"],
  ] as Array<[number, string]>,
  bells: [2, 6, 10, 14, 18, 22, 26, 30],
  rolls: [7, 15, 23, 31],
  volume: 0.16,
};

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** A note name such as "A4" as a frequency in hertz (A4 = 440). */
export function noteHz(name: string): number {
  const m = /^([A-G])(\d)$/.exec(name);
  if (!m) throw new Error(`not a note: ${name}`);
  const semis = NOTE_INDEX[m[1]!]! + (Number(m[2]) + 1) * 12 - 69;
  return 440 * 2 ** (semis / 12);
}

let music: { timer: ReturnType<typeof setInterval>; out: GainNode } | null = null;
let noise: AudioBuffer | null = null;

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

function burst(c: AudioContext, out: AudioNode, t: number, filter: BiquadFilterType, hz: number, gain: number, dur: number): void {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.value = hz;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

function tone(c: AudioContext, out: AudioNode, t: number, hz: number, type: OscillatorType, gain: number, dur: number): void {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.value = hz;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function playStep(c: AudioContext, out: AudioNode, step: number, t: number, eighth: number): void {
  burst(c, out, t, "bandpass", 6500, step % 2 ? 0.5 : 0.28, 0.07);
  if (LOOP.rolls.includes(step)) burst(c, out, t + eighth / 2, "bandpass", 7000, 0.35, 0.05);
  if (LOOP.bells.includes(step)) {
    burst(c, out, t, "highpass", 8000, 0.3, 0.16);
    for (const hz of [2637, 3520, 4186]) tone(c, out, t, hz, "sine", 0.04, 0.12);
  }
  for (const [s, note] of LOOP.bass) if (s === step) tone(c, out, t, noteHz(note), "sine", 0.55, eighth * 3);
  for (const [s, note] of LOOP.tune) if (s === step) tone(c, out, t, noteHz(note), "triangle", 0.3, 0.4);
}

/** Start the loop (only while sound is on); a second call does nothing. */
export function startMusic(): void {
  if (!on || !ctx || music) return;
  const c = ctx;
  const out = c.createGain();
  out.gain.setValueAtTime(0, c.currentTime);
  out.gain.linearRampToValueAtTime(LOOP.volume, c.currentTime + 1.5);
  out.connect(c.destination);
  const eighth = 60 / LOOP.bpm / 2;
  let step = 0;
  let next = c.currentTime + 0.1;
  const timer = setInterval(() => {
    while (next < c.currentTime + 0.25) {
      playStep(c, out, step, next, eighth);
      step = (step + 1) % LOOP.steps;
      next += eighth;
    }
  }, 60);
  music = { timer, out };
}

/** Fade the loop out and stop it. */
export function stopMusic(): void {
  if (!music || !ctx) return;
  const { timer, out } = music;
  music = null;
  clearInterval(timer);
  out.gain.cancelScheduledValues(ctx.currentTime);
  out.gain.setValueAtTime(out.gain.value, ctx.currentTime);
  out.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
  setTimeout(() => out.disconnect(), 600);
}
