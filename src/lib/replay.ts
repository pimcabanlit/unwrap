// "Watch a gift being made" (docs/look-and-feel.md, Replay): the whole trip for the lola sample, played
// back from what really happened, so a judge sees Tala at work without starting a run or spending credits.
//
// Nothing here is invented. The chat is Tala's own fixed lines (src/lib/talk.ts) with the answers the
// sample was made from, and the workshop is the status answers of the real run that built it, recorded on
// production on Dec 5, 2026 (2:37 PM Manila) every time they changed, asked every 3 seconds, so each
// line is shown within 3 seconds of when it really changed. The page
// says it is a replay and plays the workshop part faster than it ran. Pure: no clock, no DOM.

import type { Answers } from "../../shared/interview.ts";
import type { GiftStatus } from "./api.ts";
import { lightStations, type Belt } from "./stations.ts";
import { LINES, PHOTO_QUESTION, QUESTIONS, shownAnswer } from "./talk.ts";

/** The answers the lola sample was made from (fictional, as prompts/examples/lola-rice-cake.json). */
export const REPLAY_ANSWERS: Answers = {
  recipientName: "Lola Ising",
  relationship: "lola",
  giverName: "Mara",
  insideJoke: "Every Christmas she burns the rice cake and says it's the smoky kind on purpose.",
  place: "Her kitchen in Malolos",
  songTitle: "Silent Night",
  feel: "funny",
  message: "Salamat, La, for every smoky rice cake. Miss you. See you on Noche Buena.",
};

/** One status answer of the real run, `ms` after the first one. */
export type RecordedStep = Pick<GiftStatus, "state" | "runState" | "previewState" | "line" | "message" | "tweaksLeft"> & { ms: number };

/**
 * The run that made the lola sample: agent `claude`, model `claude-haiku-5-5`, from "Build it, Tala!" to
 * ready in about 99 seconds, with the build check passing first time. Mara then asked for two changes
 * (tweaks) before wrapping it; the replay shows the build, and its end says so. Each line is the Agent Runner's own
 * current task as the status route gave it.
 */
export const RECORDED_RUN: { at: string; agent: string; model: string; steps: RecordedStep[] } = {
  at: "2026-12-05T06:37:30.135Z",
  agent: "claude",
  model: "claude-haiku-5-5",
  steps: [
    { ms: 0, state: "building", runState: "running", previewState: null, line: "Configuring environment", message: null, tweaksLeft: 0 },
    { ms: 9270, state: "building", runState: "running", previewState: null, line: "Using Claude Code with claude-haiku-5-5", message: null, tweaksLeft: 0 },
    { ms: 12367, state: "building", runState: "running", previewState: null, line: "Run command `ls -la && ls gift tools && cat gift/content.json && cat gift/game.js`", message: null, tweaksLeft: 0 },
    { ms: 18083, state: "building", runState: "running", previewState: null, line: "Run command `cat tools/check-gift.mjs`", message: null, tweaksLeft: 0 },
    { ms: 73365, state: "building", runState: "running", previewState: null, line: "Edit file `gift/content.json`", message: null, tweaksLeft: 0 },
    { ms: 84088, state: "building", runState: "running", previewState: null, line: "Edit file `gift/game.js`", message: null, tweaksLeft: 0 },
    { ms: 87162, state: "building", runState: "running", previewState: null, line: "Run command `node tools/check-gift.mjs --gift-id 9baabed1-ce44-484a-a9e5-c252069c41ab --photos 1`", message: null, tweaksLeft: 0 },
    { ms: 90233, state: "building", runState: "running", previewState: null, line: "Edit file `.netlify/results.md`", message: null, tweaksLeft: 0 },
    { ms: 92999, state: "building", runState: "running", previewState: null, line: "Deploying preview", message: null, tweaksLeft: 0 },
    { ms: 96376, state: "checking", runState: "done", previewState: "ready", line: "", message: "Done! Unwrap is checking the gift before you see it.", tweaksLeft: 0 },
    { ms: 99141, state: "ready", runState: "done", previewState: "ready", line: "", message: null, tweaksLeft: 2 },
  ],
};

/** The workshop part plays this many times faster than the run did. The page says so. */
export const REPLAY_SPEED = 3;

/** A recorded step as the workshop's components read it. */
export function asStatus(step: RecordedStep): GiftStatus {
  return {
    state: step.state, line: step.line, runState: step.runState, previewState: step.previewState,
    startedAt: RECORDED_RUN.at, preview: null, place: null, message: step.message, tweaksLeft: step.tweaksLeft, wrapped: false,
  };
}

/** When each recorded step shows in the replay, in ms from the workshop part's start. */
export function stepTimes(speed = REPLAY_SPEED): number[] {
  return RECORDED_RUN.steps.map((s) => Math.round(s.ms / speed));
}

/** The run's real length, in whole seconds. */
export const RUN_SECONDS = Math.round((RECORDED_RUN.steps.at(-1)?.ms ?? 0) / 1000);

export type ChatLine = { from: "tala" | "me"; text: string; photo?: true };

/** The sample's one photo: a drawing of the fictional Lola Ising, no real person. */
export const REPLAY_PHOTO = "/replay/lola-ising.svg";

/** The interview as the giver saw it: Tala's question, the answer and her reply for each question in order, then the photo. */
export function replayChat(answers: Answers = REPLAY_ANSWERS): ChatLine[] {
  const lines: ChatLine[] = [];
  const known: Partial<Answers> = {};
  for (const q of QUESTIONS) {
    const value = answers[q.field];
    lines.push({ from: "tala", text: q.ask(known) });
    lines.push({ from: "me", text: shownAnswer(q.field, value) });
    known[q.field] = value;
    lines.push({ from: "tala", text: q.react(value, known) });
  }
  lines.push({ from: "tala", text: PHOTO_QUESTION(answers) });
  lines.push({ from: "me", text: `A drawing of ${answers.recipientName}`, photo: true });
  lines.push({ from: "tala", text: LINES.photosDone });
  return lines;
}

/** The belt after the first `shown` recorded steps, lit by the same rules as a live gift (src/lib/stations.ts). */
export function beltAfter(shown: number): Belt {
  let belt: Belt = { lit: [], current: null };
  for (const step of RECORDED_RUN.steps.slice(0, shown)) belt = lightStations(belt.lit, step);
  return belt;
}

/** How long the replay waits before showing a chat line: a beat for the giver's answers, longer for Tala's longer lines. */
export function chatGap(line: ChatLine): number {
  return line.from === "me" ? 900 : Math.min(2200, 500 + line.text.length * 12);
}

/** A time in the run as the log shows it: 0:05, 1:05. */
export function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
