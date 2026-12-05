// The home page's Christmas loop with maracas (src/lib/sound.ts): our own tune, quiet, every note where it belongs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { armSound, holdMusic, LOOP, noteHz, soundOn } from "../../src/lib/sound.ts";

test("note names turn into the right pitches", () => {
  assert.equal(noteHz("A4"), 440);
  assert.ok(Math.abs(noteHz("C4") - 261.63) < 0.01);
  assert.ok(Math.abs(noteHz("C3") - 130.81) < 0.01);
  assert.ok(Math.abs(noteHz("F#3") - 185.0) < 0.01);
  assert.throws(() => noteHz("H2"));
});

test("the loop stays in G major, every note inside the loop and the tune never overlapping itself", () => {
  const gMajor = new Set(["G", "A", "B", "C", "D", "E", "F#"]);
  const name = (n: string) => n.replace(/\d$/, "");
  const all = [...LOOP.tune.map(([, n]) => n), ...LOOP.bass.map(([, n]) => n), ...LOOP.chords.flatMap(([, ns]) => ns)];
  for (const n of all) assert.ok(gMajor.has(name(n)), `${n} is in G major`);
  for (const step of [...LOOP.rolls, ...LOOP.bass.map(([s]) => s), ...LOOP.chords.map(([s]) => s)]) assert.ok(step >= 0 && step < LOOP.steps);
  let end = 0;
  for (const [step, , len] of LOOP.tune) {
    assert.ok(step >= end, `the note at step ${step} starts after the one before ends`);
    end = step + len;
  }
  assert.ok(end <= LOOP.steps, "the tune ends inside the loop");
  assert.equal(LOOP.steps % 8, 0, "whole bars of eighth notes");
});

test("the loop is quiet, and sound starts on but waits for the browser", () => {
  assert.ok(LOOP.volume > 0 && LOOP.volume <= 0.2);
  assert.equal(soundOn(), true, "on by default (Pim, Dec 5)");
  // With no tap yet there is no audio context, so arming and holding the loop play nothing and throw nothing.
  armSound();
  const release = holdMusic();
  release();
});
