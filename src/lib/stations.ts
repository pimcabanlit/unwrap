// The workshop's eight stations, lit only from real signals (docs/look-and-feel.md, Making):
//
//   Brief                 the run has started (its state is past `new`)
//   Palette to Controls   the agent's current task mentions that station's work (the keyword list below)
//   Check                 the gift is being checked (`checking`, `fixing`), done once it is `ready`
//
// A station never goes back out, and Tala's bubble stays the source of truth. Pure: no clock, no DOM.

export type StationId = "brief" | "palette" | "words" | "message" | "oven" | "sprite" | "controls" | "check";

export const STATION_ORDER: readonly StationId[] = ["brief", "palette", "words", "message", "oven", "sprite", "controls", "check"];

/** What the agent's current task says when it is at each station's work. Matched on lower-case text. */
export const STATION_WORDS: ReadonlyArray<[StationId, RegExp]> = [
  ["palette", /\bpalettes?\b|\bcolou?rs?\b/],
  ["words", /content\.json|\btitles?\b|\bcaptions?\b|\bwords?\b|\bwording\b|\bslots?\b/],
  ["message", /\bmessages?\b|\bletters?\b|\bclosing\b|\bnote\b/],
  ["oven", /game\.js|\bgames?\b|\bovens?\b|\blevels?\b|\bscenes?\b|\bgameplay\b/],
  ["sprite", /\bsprites?\b|\bdraw(s|ing)?\b|\bcharacters?\b|\bplayers?\b|\bartwork\b/],
  ["controls", /\bcontrols?\b|\btaps?\b|\bkeyboard\b|\barrow keys\b|\btouch\b|\bclicks?\b/],
];

/** The values from the status answer that light stations. */
export type StationSignal = { state: string; runState: string | null; line: string | null };

export type Belt = {
  /** Every station lit so far, in order. */
  lit: StationId[];
  /** The station Tala is at now, or null. */
  current: StationId | null;
};

const BENCH_STATES = new Set(["building", "fixing", "checking", "ready"]);

/** The stations the agent's current task names, in order. */
export function stationsIn(line: string | null): StationId[] {
  if (!line) return [];
  const text = line.toLowerCase();
  return STATION_WORDS.filter(([, words]) => words.test(text)).map(([id]) => id);
}

/** The belt after one status answer: `before` is what was lit already, which stays lit. */
export function lightStations(before: readonly StationId[], signal: StationSignal): Belt {
  const lit = new Set<StationId>(before.filter((id) => STATION_ORDER.includes(id)));
  const onBench = BENCH_STATES.has(signal.state);
  if (onBench && signal.runState !== null && signal.runState !== "new") lit.add("brief");
  let current: StationId | null = null;
  if (signal.state === "building" || signal.state === "fixing") {
    const named = signal.runState === "new" ? [] : stationsIn(signal.line);
    for (const id of named) lit.add(id);
    current = named.at(-1) ?? null;
  }
  if (signal.state === "checking" || signal.state === "fixing") {
    lit.add("check");
    current = "check";
  }
  if (signal.state === "ready") lit.add("check");
  return { lit: STATION_ORDER.filter((id) => lit.has(id)), current };
}
