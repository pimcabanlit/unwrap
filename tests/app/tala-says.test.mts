// Tala's bubble in plain words (src/lib/tala-says.ts): picked by code from the agent's real current task.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RECORDED_RUN } from "../../src/lib/replay.ts";
import { TALA_SAYS, talaSays } from "../../src/lib/tala-says.ts";

test("every task of the real lola run reads in plain words", () => {
  const said = RECORDED_RUN.steps.filter((s) => s.line).map((s) => [s.line!, talaSays(s.line!)]);
  assert.deepEqual(said, [
    ["Configuring environment", "Tala is rolling up her sleeves and clearing the bench."],
    ["Using Claude Code with claude-haiku-5-5", "The AI behind Tala just clocked in."],
    ["Read file `gift/content.json`", "Studying the gift's pieces before she starts."],
    ["Edit file `gift/content.json`", "Writing the words: the title, the photo captions and your message."],
    ["Edit file `gift/game.js`", "Building the game, one piece at a time."],
    ["Run command `node tools/check-gift.mjs --gift-id 23b05e60-5d2b-4ddc-afd7-5b29d6c7b2f4 --photos 1`", "Playing it through to test every part."],
    ["Edit file `.netlify/results.md`", "Jotting down what she made in the workshop log."],
    ["Deploying preview", "Wrapping a test copy so you can play it."],
  ]);
});

test("other tasks an agent reports land on a fitting line, and anything else on a friendly one", () => {
  assert.equal(talaSays("Choosing the palette"), "Picking the colours.");
  assert.equal(talaSays("Writing the oven game in gift/game.js"), "Building the game, one piece at a time.");
  assert.equal(talaSays("Drawing Lola's sprite"), "Drawing the characters.");
  assert.equal(talaSays("Read file `gift/game.js`"), "Studying the gift's pieces before she starts.");
  // The first lola run's (Dec 5, 12:37 PM).
  assert.equal(talaSays("Environment ready"), "Bench cleared. Tools out!");
  assert.equal(talaSays("Run command `cat tools/check-gift.mjs`"), "Reading the workshop's rule book first.");
  assert.equal(talaSays("Thinking"), "Tala is hard at work on your gift.");
});

test("no line Tala says has a file name, a command or code in it", () => {
  for (const [, line] of TALA_SAYS) {
    assert.doesNotMatch(line, /`|\.json|\.js\b|\.mjs|\/|--|agent/i, line);
    assert.ok(line.length <= 70, `${line} is short enough for the bubble`);
  }
});
