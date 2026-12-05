#!/usr/bin/env node
// Print prompts/gift.md filled with one gift's answers, for a spike run or a review.
//
//   node scripts/fill-gift-prompt.mjs prompts/examples/lola-rice-cake.json > /tmp/prompt.md
//
// The input file holds { giftId, photoCount, answers } (fictional people only).
// The app fills the prompt with the same function (prompts/fill-gift-prompt.mjs).

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { fillGiftPrompt } from "../prompts/fill-gift-prompt.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const input = process.argv[2];
if (!input) {
  console.error("Usage: node scripts/fill-gift-prompt.mjs <gift.json>");
  process.exit(2);
}
const template = await readFile(join(repo, "prompts/gift.md"), "utf8");
const gift = JSON.parse(await readFile(input, "utf8"));
process.stdout.write(fillGiftPrompt(template, gift));
