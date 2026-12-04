#!/usr/bin/env node
// Check this gift's two files against the template's rules, the same rules
// Unwrap's build check uses (assets/content-rules.js). Run it from the
// template's root before finishing:
//
//   node tools/check-gift.mjs --gift-id <the gift ID> --photos <number of photos>
//
// It prints each problem and exits 1, or prints "OK" and exits 0.
// It reads files only: no network, no installs.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { checkContent, checkGameSource } from "../assets/content-rules.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};

const expect = {};
if (arg("--gift-id") !== undefined) expect.giftId = arg("--gift-id");
if (arg("--photos") !== undefined) {
  const n = Number(arg("--photos"));
  if (!Number.isInteger(n) || n < 0 || n > 3) {
    console.error("--photos must be a whole number from 0 to 3");
    process.exit(2);
  }
  expect.photoCount = n;
}

const problems = [];
let content;
try {
  content = JSON.parse(await readFile(join(root, "gift/content.json"), "utf8"));
} catch (err) {
  problems.push(`gift/content.json: ${err.code === "ENOENT" ? "is missing" : `isn't valid JSON (${err.message})`}`);
}
if (content !== undefined) {
  for (const f of checkContent(content, expect).failures) problems.push(`gift/content.json: ${f.path} ${f.message}`);
}
let source;
try {
  source = await readFile(join(root, "gift/game.js"), "utf8");
} catch {
  problems.push("gift/game.js: is missing");
}
if (source !== undefined) {
  const game = checkGameSource(source);
  for (const f of game.failures) problems.push(`gift/game.js: ${f.message}`);
  if (game.ok) console.log(`gift/game.js: ${game.bytes} bytes`);
}

if (problems.length) {
  console.log(`${problems.length} problem${problems.length === 1 ? "" : "s"}:`);
  for (const p of problems) console.log(`- ${p}`);
  process.exit(1);
}
console.log("OK: both gift files follow the rules.");
