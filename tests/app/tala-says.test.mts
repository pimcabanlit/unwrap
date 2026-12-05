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
    ["Run command `ls -la && ls gift tools && cat gift/content.json && cat gift/game.js`", "Studying the gift's pieces before she starts."],
    ["Run command `cat tools/check-gift.mjs`", "Reading the workshop's rule book first."],
    ["Edit file `gift/content.json`", "Writing the words: the title, the photo captions and your message."],
    ["Edit file `gift/game.js`", "Building the game, one piece at a time."],
    ["Run command `node tools/check-gift.mjs --gift-id 9baabed1-ce44-484a-a9e5-c252069c41ab --photos 1`", "Playing it through to test every part."],
    ["Edit file `.netlify/results.md`", "Jotting down what she made in the workshop log."],
    ["Deploying preview", "Wrapping a test copy so you can play it."],
  ]);
  // The first lola run (Dec 5, 12:37 PM) said these too.
  assert.equal(talaSays("Environment ready"), "Bench cleared. Tools out!");
  assert.equal(talaSays("Run command `node tools/check-gift.mjs --gift-id 228c72ec-b1c0-4574-b5c4-9ecafb8487c7 --photos 1`"), "Playing it through to test every part.");
});

test("other tasks an agent reports land on a fitting line, and anything else on a friendly one", () => {
  assert.equal(talaSays("Choosing the palette"), "Picking the colours.");
  assert.equal(talaSays("Writing the oven game in gift/game.js"), "Building the game, one piece at a time.");
  assert.equal(talaSays("Drawing Lola's sprite"), "Drawing the characters.");
  assert.equal(talaSays("Read file `gift/game.js`"), "Studying the gift's pieces before she starts.");
  // The Agent Runner's own write-up of a run (Dec 5, 2:17 PM): not a gift file.
  assert.equal(talaSays("Edit file `.netlify/results.md`"), "Jotting down what she made in the workshop log.");
  assert.equal(talaSays("Thinking"), "Tala is hard at work on your gift.");
});

test("no line Tala says has a file name, a command or code in it", () => {
  for (const [, line] of TALA_SAYS) {
    assert.doesNotMatch(line, /`|\.json|\.js\b|\.mjs|\/|--|agent/i, line);
    assert.ok(line.length <= 70, `${line} is short enough for the bubble`);
  }
});
