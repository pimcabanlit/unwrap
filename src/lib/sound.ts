// Short sounds and the Christmas loop of the home page and Tala's chat, made in the browser with the Web
// Audio API: no audio files, no recorded or third-party music. On by default (Pim, Dec 5), but browsers
// only allow sound after the visitor's first tap or key press, so nothing plays before one; the sound
// button mutes it (docs/look-and-feel.md, Sound).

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
let on = true;
const listeners = new Set<(on: boolean) => void>();

export function soundOn(): boolean {
  return on;
}

/** Hear when sound is turned on or off; returns the unsubscribe. */
export function onSoundChange(listener: (on: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Make the audio context. Only works from a tap or key press, which browsers require before any sound. */
function wake(): boolean {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch (err) {
      console.warn("Sound is not available in this browser", err);
      return false;
    }
  }
  void ctx.resume();
  return true;
}

/** Turn sound on or off. Must be called from a tap or key press, so the browser allows audio. */
export function setSound(next: boolean): boolean {
  if (next && !wake()) next = false;
  on = next;
  for (const listener of listeners) listener(on);
  return on;
}

/**
 * Sound is on from the start, but the browser holds it until the visitor first taps or presses a key:
 * that first gesture anywhere wakes it (except on the sound button itself, which decides on its own).
 */
export function armSound(): void {
  if (typeof window === "undefined") return;
  const first = (e: Event) => {
    if (e.target instanceof Element && e.target.closest("[data-sound-toggle]")) return;
    window.removeEventListener("pointerdown", first, true);
    window.removeEventListener("keydown", first, true);
    if (on && !ctx && wake()) for (const listener of listeners) listener(on);
  };
  window.addEventListener("pointerdown", first, true);
  window.addEventListener("keydown", first, true);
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
 * The home page's loop, our own: a Christmas carol feel with the maracas kept in. Sleigh bells on every
 * eighth note, maracas on the offbeats with a roll every second bar, warm pad chords, a soft bass and a
 * glockenspiel tune in G major over G, E minor, C and D, all in a little reverb. Eight bars at 96 beats a
 * minute, 20 seconds, then again.
 */
export const LOOP = {
  bpm: 96,
  steps: 64,
  /** Each bar's chord (eight eighth-note steps a bar; bar 7 splits C and D). */
  chords: [
    [0, ["G3", "B3", "D4"]], [8, ["E3", "G3", "B3"]], [16, ["C3", "E3", "G3"]], [24, ["D3", "F#3", "A3"]],
    [32, ["G3", "B3", "D4"]], [40, ["E3", "G3", "B3"]], [48, ["C3", "E3", "G3"]], [52, ["D3", "F#3", "A3"]],
    [56, ["G3", "B3", "D4"]],
  ] as Array<[number, string[]]>,
  /** [step, note]: the bass on beats one and three. */
  bass: [
    [0, "G2"], [4, "D2"], [8, "E2"], [12, "B1"], [16, "C2"], [20, "G2"], [24, "D2"], [28, "A2"],
    [32, "G2"], [36, "D2"], [40, "E2"], [44, "B1"], [48, "C2"], [52, "D2"], [56, "G2"], [60, "D2"],
  ] as Array<[number, string]>,
  /** [step, note, length in steps]: the glockenspiel tune. */
  tune: [
    [0, "B4", 2], [2, "D5", 2], [4, "G5", 3], [7, "F#5", 1],
    [8, "E5", 2], [10, "G5", 2], [12, "B4", 4],
    [16, "C5", 2], [18, "E5", 2], [20, "G5", 2], [22, "E5", 2],
    [24, "F#5", 4], [28, "A5", 2], [30, "F#5", 2],
    [32, "G5", 2], [34, "D5", 2], [36, "B4", 2], [38, "D5", 2],
    [40, "E5", 3], [43, "D5", 1], [44, "B4", 4],
    [48, "C5", 2], [50, "E5", 2], [52, "D5", 2], [54, "F#5", 2],
    [56, "G5", 6],
  ] as Array<[number, string, number]>,
  rolls: [15, 31, 47, 63],
  volume: 0.18,
};

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** A note name such as "A4" or "F#3" as a frequency in hertz (A4 = 440). */
export function noteHz(name: string): number {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  if (!m) throw new Error(`not a note: ${name}`);
  const semis = NOTE_INDEX[m[1]!]! + (m[2] ? 1 : 0) + (Number(m[3]) + 1) * 12 - 69;
  return 440 * 2 ** (semis / 12);
}

let music: { timer: ReturnType<typeof setInterval>; out: GainNode } | null = null;
let noise: AudioBuffer | null = null;

function noiseBuffer(c: BaseAudioContext): AudioBuffer {
  if (noise) return noise;
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** A small room: a decaying noise impulse, mixed in quietly so the loop sounds warm, not like a game. */
function reverb(c: BaseAudioContext): ConvolverNode {
  const seconds = 2.2;
  const ir = c.createBuffer(2, Math.floor(c.sampleRate * seconds), c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  }
  const conv = c.createConvolver();
  conv.buffer = ir;
  return conv;
}

function burst(c: BaseAudioContext, out: AudioNode, t: number, filter: BiquadFilterType, hz: number, q: number, gain: number, dur: number): void {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.value = hz;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

function partial(c: BaseAudioContext, out: AudioNode, t: number, hz: number, gain: number, attack: number, dur: number, type: OscillatorType = "sine"): void {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.value = hz;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** A glockenspiel note: a bright fundamental and two inharmonic overtones that die away first. */
function glock(c: BaseAudioContext, out: AudioNode, t: number, hz: number, held: number): void {
  partial(c, out, t, hz, 0.22, 0.004, 0.9 + held);
  partial(c, out, t, hz * 2.756, 0.06, 0.003, 0.45);
  partial(c, out, t, hz * 5.404, 0.025, 0.002, 0.2);
}

/** Sleigh bells: a jingle of high bells, each a little different, over a breath of noise. */
function jingle(c: BaseAudioContext, out: AudioNode, t: number, gain: number): void {
  burst(c, out, t, "highpass", 9000, 0.7, gain * 0.5, 0.12);
  for (let i = 0; i < 4; i++) partial(c, out, t + i * 0.006, 5200 + Math.random() * 3200, gain * 0.06, 0.002, 0.09 + Math.random() * 0.08);
}

/** One eighth-note step of the loop at time `t`, into the loop's input (from `loopInput`). */
export function playStep(c: BaseAudioContext, out: AudioNode, step: number, t: number, eighth: number): void {
  const beat = step % 2 === 0;
  jingle(c, out, t, beat && (step / 2) % 2 === 1 ? 0.5 : 0.3);
  burst(c, out, t, "bandpass", 5200, 1.2, beat ? 0.14 : 0.32, 0.09);
  if (LOOP.rolls.includes(step)) for (const d of [0.33, 0.66]) burst(c, out, t + eighth * d, "bandpass", 5600, 1.2, 0.2, 0.06);
  for (const [s, notes] of LOOP.chords) {
    if (s !== step) continue;
    const next = LOOP.chords.find(([n]) => n > s)?.[0] ?? LOOP.steps;
    for (const n of notes) partial(c, out, t, noteHz(n), 0.04, 0.25, (next - s) * eighth + 0.4, "triangle");
  }
  for (const [s, note] of LOOP.bass) if (s === step) partial(c, out, t, noteHz(note), 0.14, 0.02, eighth * 3.5);
  for (const [s, note, len] of LOOP.tune) if (s === step) glock(c, out, t, noteHz(note), len * eighth * 0.5);
}

/** The loop's input: what it plays goes straight to `out` and through the small room. */
export function loopInput(c: BaseAudioContext, out: AudioNode): GainNode {
  const dry = c.createGain();
  const wet = c.createGain();
  wet.gain.value = 0.3;
  dry.connect(out);
  dry.connect(reverb(c)).connect(wet).connect(out);
  return dry;
}

/** Start the loop (only while sound is on); a second call does nothing. */
export function startMusic(): void {
  if (!on || !ctx || music) return;
  const c = ctx;
  const out = c.createGain();
  out.gain.setValueAtTime(0, c.currentTime);
  out.gain.linearRampToValueAtTime(LOOP.volume, c.currentTime + 1.5);
  const dry = loopInput(c, out);
  out.connect(c.destination);
  const eighth = 60 / LOOP.bpm / 2;
  let step = 0;
  let next = c.currentTime + 0.1;
  const timer = setInterval(() => {
    while (next < c.currentTime + 0.25) {
      playStep(c, dry, step, next, eighth);
      step = (step + 1) % LOOP.steps;
      next += eighth;
    }
  }, 60);
  music = { timer, out };
}
let holders = 0;

/**
 * Keep the loop playing while a page needs it; returns the release. A page that hands over to another
 * that also holds it (the home page to Tala's chat) keeps it going without a restart.
 */
export function holdMusic(): () => void {
  holders++;
  startMusic();
  const off = onSoundChange((now) => (now ? startMusic() : stopMusic()));
  return () => {
    off();
    holders--;
    setTimeout(() => { if (holders === 0) stopMusic(); }, 300);
  };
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
