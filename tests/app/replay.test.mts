// "Watch a gift being made" (src/lib/replay.ts): a replay of the real run that made the lola sample, with
// nothing invented. The workshop part is the recording in order, and the chat is Tala's own fixed lines.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkAnswers } from "../../shared/interview.ts";
import {
  asStatus, beltAfter, chatGap, clock, RECORDED_RUN, REPLAY_ANSWERS, REPLAY_PHOTO, REPLAY_SPEED, replayChat, RUN_SECONDS, stepTimes,
} from "../../src/lib/replay.ts";
import { STATION_ORDER } from "../../src/lib/stations.ts";
import { LINES, PHOTO_QUESTION, QUESTIONS } from "../../src/lib/talk.ts";

const steps = RECORDED_RUN.steps;

test("the recording runs in order from the first answer to ready, as the status route gave it", () => {
  assert.equal(steps[0]!.ms, 0);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i]!.ms > steps[i - 1]!.ms, `step ${i} comes after step ${i - 1}`);
  assert.equal(steps.at(-1)!.state, "ready");
  assert.equal(steps.at(-1)!.tweaksLeft, 2, "a fresh gift has its two tweaks");
  assert.ok(steps.some((s) => s.state === "checking"), "the build check ran before ready");
  for (const s of steps.filter((s) => s.state === "building")) {
    assert.equal(s.runState, "running");
    assert.ok(s.line && s.line.length > 0, "every building step has the agent's own task");
  }
  // The agent touched only the two editable files.
  for (const s of steps) for (const file of s.line?.match(/gift\/[\w.]+/g) ?? []) assert.ok(["gift/content.json", "gift/game.js"].includes(file), file);
  assert.equal(RUN_SECONDS, 86);
  assert.ok(!Number.isNaN(Date.parse(RECORDED_RUN.at)));
});

test("the replay plays the real spacing, faster by exactly the speed it says", () => {
  const times = stepTimes();
  assert.equal(times.length, steps.length);
  assert.equal(times[0], 0);
  steps.forEach((s, i) => assert.equal(times[i], Math.round(s.ms / REPLAY_SPEED)));
  assert.deepEqual(stepTimes(1), steps.map((s) => s.ms));
  assert.ok(REPLAY_SPEED >= 1 && REPLAY_SPEED <= 5, "fast enough to watch, slow enough to read");
});

test("each step reads as a status answer, and the belt lights by the live rules", () => {
  for (const s of steps) {
    const status = asStatus(s);
    assert.equal(status.state, s.state);
    assert.equal(status.line, s.line);
    assert.equal(status.wrapped, false);
    assert.equal(status.preview, null, "the replay never links a preview of its own");
  }
  assert.deepEqual(beltAfter(0), { lit: [], current: null });
  assert.deepEqual(beltAfter(1).lit, ["brief"]);
  // "Edit file `gift/content.json`" is the words station, "Edit file `gift/game.js`" the oven.
  const edits = steps.findIndex((s) => s.line === "Edit file `gift/content.json`");
  assert.equal(beltAfter(edits + 1).current, "words");
  assert.equal(beltAfter(edits + 2).current, "oven");
  const end = beltAfter(steps.length);
  assert.equal(end.current, null);
  assert.ok(end.lit.includes("check"));
  for (const id of end.lit) assert.ok(STATION_ORDER.includes(id));
  // Lit stations never go back out.
  for (let n = 1; n <= steps.length; n++) for (const id of beltAfter(n - 1).lit) assert.ok(beltAfter(n).lit.includes(id));
});

test("the chat is Tala's fixed lines with the sample's answers, question by question, then the photo", () => {
  assert.ok("answers" in checkAnswers(REPLAY_ANSWERS), "the answers pass the interview's own rules");
  const chat = replayChat();
  assert.equal(chat.length, QUESTIONS.length * 3 + 3);
  QUESTIONS.forEach((_q, i) => {
    assert.equal(chat[i * 3]!.from, "tala");
    assert.equal(chat[i * 3 + 1]!.from, "me");
    assert.equal(chat[i * 3 + 2]!.from, "tala");
  });
  assert.equal(chat[0]!.text, QUESTIONS[0]!.ask({}));
  assert.equal(chat[1]!.text, "Lola Ising");
  assert.equal(chat.at(-3)!.text, PHOTO_QUESTION(REPLAY_ANSWERS));
  assert.equal(chat.at(-2)!.photo, true);
  assert.equal(chat.at(-1)!.text, LINES.photosDone);
  assert.ok(chat.some((l) => l.text.includes("rice cake")), "the joke the gift is about");
  assert.ok(!chat.some((l) => /bibingka/i.test(l.text)));
  assert.match(REPLAY_PHOTO, /^\/replay\/.+\.svg$/);
  assert.ok(readFileSync(`public${REPLAY_PHOTO}`, "utf8").includes("<svg"), "the drawing ships with the app");
});

test("the chat's pace and the log's clock", () => {
  assert.equal(chatGap({ from: "me", text: "x" }), 900);
  assert.ok(chatGap({ from: "tala", text: "a".repeat(500) }) <= 2200);
  assert.ok(chatGap({ from: "tala", text: "Hi" }) >= 500);
  assert.equal(clock(0), "0:00");
  assert.equal(clock(5096), "0:05");
  assert.equal(clock(65092), "1:05");
});
