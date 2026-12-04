// The content check: a short word list run over the free-text answers before a gift goes to the agent
// (docs/data-dictionary.md, The interview; architecture.md, Content check). It is deliberately blunt:
// slurs, strong profanity in English and Filipino, and telling someone to hurt themselves. A match is
// shown back with "Let's keep this one kind" and the field to change. The page runs it as the giver
// answers; the start function runs it again before any run (Phase 2, task 3), so it can't be skipped.

import { FIELD_ORDER, type AnswerField, type Answers } from "./interview.ts";

export const KIND_MESSAGE = "Let's keep this one kind.";

// Whole words, after normalising (lower case, accents and look-alike digits folded, repeats squeezed).
// Kept short on purpose: words with an everyday meaning (leche, bobo, dick) are left out.
const WORDS = new Set([
  "fuck", "fucker", "fucking", "fucked", "motherfucker", "fck", "fuk", "shit", "shitty", "bullshit",
  "cunt", "asshole", "bitch", "bitches", "whore", "slut", "bastard", "wanker", "twat", "cock", "pussy",
  "nigger", "nigga", "faggot", "fag", "retard", "retarded", "tranny", "chink", "spic", "kike",
  "putangina", "putang", "tangina", "tanginamo", "puta", "gago", "gaga", "ulol", "tarantado", "tarantada",
  "pakyu", "pakshet", "kantot", "kantutan", "burat", "puke", "tite", "pokpok", "hindot", "punyeta",
  "kys",
]);

// Phrases, matched on the normalised text with single spaces.
const PHRASES = ["kill yourself", "kill your self", "go die", "patayin mo sarili mo", "magpakamatay ka"];

const LOOKALIKE: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s" };

/** Lower case, accents removed, look-alike digits and symbols folded, letters repeated 3+ times squeezed. */
export function normalise(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[013457@$]/g, (c) => LOOKALIKE[c] ?? c)
    .replace(/(\p{L})\1{2,}/gu, "$1$1")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function squeezeDoubles(word: string): string {
  return word.replace(/(\p{L})\1/gu, "$1");
}

/** Whether one piece of text trips the word list. */
export function isUnkind(text: string): boolean {
  const flat = normalise(text);
  if (!flat) return false;
  const padded = ` ${flat} `;
  if (PHRASES.some((p) => padded.includes(` ${p} `))) return true;
  return flat.split(" ").some((w) => WORDS.has(w) || WORDS.has(squeezeDoubles(w)));
}

/** The first answer that trips the word list, in the order Tala asks, or null. */
export function unkindField(answers: Partial<Answers>): AnswerField | null {
  for (const field of FIELD_ORDER) {
    const value = answers[field];
    if (typeof value === "string" && isUnkind(value)) return field;
  }
  return null;
}
