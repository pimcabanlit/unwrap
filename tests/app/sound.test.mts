// The home page's maracas loop (src/lib/sound.ts): our own tune, quiet, and every note where it belongs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LOOP, noteHz, soundOn } from "../../src/lib/sound.ts";

test("note names turn into the right pitches", () => {
  assert.equal(noteHz("A4"), 440);
  assert.ok(Math.abs(noteHz("C4") - 261.63) < 0.01);
  assert.ok(Math.abs(noteHz("C3") - 130.81) < 0.01);
  assert.throws(() => noteHz("H2"));
});

test("the loop's tune stays in C major pentatonic and its steps inside the loop", () => {
  const pentatonic = new Set(["C", "D", "E", "G", "A"]);
  for (const [step, note] of LOOP.tune) {
    assert.ok(pentatonic.has(note[0]!), `${note} is in the scale`);
    assert.ok(step >= 0 && step < LOOP.steps);
  }
  for (const step of [...LOOP.bells, ...LOOP.rolls, ...LOOP.bass.map(([s]) => s)]) assert.ok(step >= 0 && step < LOOP.steps);
  assert.equal(LOOP.steps % 8, 0, "whole bars of eighth notes");
});

test("the loop is quiet and nothing plays until sound is turned on", () => {
  assert.ok(LOOP.volume > 0 && LOOP.volume <= 0.2);
  assert.equal(soundOn(), false);
});
