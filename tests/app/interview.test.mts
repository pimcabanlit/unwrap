// The interview's fields, caps and lists, held to docs/data-dictionary.md and to the prompt's own caps,
// and the content check's word list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkAnswers, clean, FEELS, FIELD_ORDER, FIELDS, length, PHOTO_LIMITS, RELATIONSHIPS } from "../../shared/interview.ts";
import { isUnkind, KIND_MESSAGE, unkindField } from "../../shared/content-check.ts";
import { ANSWER_FIELDS } from "../../prompts/fill-gift-prompt.mjs";

const dictionary = readFileSync(new URL("../../docs/data-dictionary.md", import.meta.url), "utf8");
const interview = dictionary.slice(dictionary.indexOf("## The interview\n"), dictionary.indexOf("\n## Settings"));
const rows = interview.split("\n").filter((l) => l.startsWith("| `")).map((l) => l.split("|").map((c) => c.trim()));

const lola = {
  recipientName: "Lola Ising",
  giverName: "Mara",
  relationship: "lola",
  insideJoke: "Every Christmas she burns the rice cake and says it's the smoky kind on purpose.",
  place: "Her kitchen in Malolos",
  songTitle: "Silent Night",
  feel: "funny",
  message: "Salamat, La, for every smoky rice cake. Miss you. See you on Noche Buena.",
};

test("the fields, required flags and caps are the data dictionary's", () => {
  const documented = rows.map((r) => r[1]!.replace(/`/g, "")).filter((f) => f !== "photos");
  assert.deepEqual([...FIELD_ORDER].sort(), documented.sort());
  for (const r of rows) {
    const field = r[1]!.replace(/`/g, "");
    if (field === "photos") continue;
    const rule = FIELDS[field as keyof typeof FIELDS];
    assert.equal(rule.required, r[3] === "Yes", `${field} required`);
    const cap = r[4]!.match(/^(\d+)$/)?.[1] ?? r[4]!.match(/or (\d+) if other/)?.[1];
    if (cap) assert.equal(rule.max, Number(cap), `${field} cap`);
  }
  assert.match(interview, /3 photos, 4 MB each/);
  assert.equal(PHOTO_LIMITS.count, 3);
  assert.equal(PHOTO_LIMITS.bytes, 4 * 1024 * 1024);
  assert.match(interview, /1,600 pixels/);
  assert.equal(PHOTO_LIMITS.longSide, 1600);
});

test("the lists are the data dictionary's, and the caps match the prompt's", () => {
  const rel = rows.find((r) => r[1] === "`relationship`")![2]!;
  for (const r of RELATIONSHIPS) assert.ok(rel.includes(r), r);
  const feel = rows.find((r) => r[1] === "`feel`")![2]!;
  for (const f of FEELS) assert.ok(feel.includes(f), f);
  assert.deepEqual(ANSWER_FIELDS.feel.oneOf, [...FEELS]);
  for (const field of FIELD_ORDER) {
    const prompt = ANSWER_FIELDS[field as keyof typeof ANSWER_FIELDS] as { required: boolean; max?: number };
    assert.equal(prompt.required, FIELDS[field].required, field);
    if (field !== "feel") assert.equal(prompt.max, FIELDS[field].max, field);
  }
});

test("answers are trimmed, lose control characters, and stay on one line unless the field allows more", () => {
  assert.equal(clean("recipientName", "  Lola\u0000 Ising \n"), "Lola Ising");
  assert.equal(clean("giverName", "Ma\nra"), "Ma ra");
  assert.equal(clean("insideJoke", " line one\r\nline two\n\n\n\nthree "), "line one\nline two\n\nthree");
  assert.equal(clean("message", 42), "");
  assert.equal(length("Lola 🎄"), 6);
});

test("a full set of answers passes, and every problem names its field", () => {
  const ok = checkAnswers(lola);
  assert.ok("answers" in ok);
  assert.deepEqual(ok.answers, lola);
  const bad = checkAnswers({ ...lola, recipientName: " ", feel: "spooky", insideJoke: "x".repeat(301), extra: "dropped" });
  assert.ok("problems" in bad);
  assert.deepEqual(bad.problems.map((p) => p.field), ["recipientName", "insideJoke", "feel"]);
  const optional = checkAnswers({ ...lola, place: "", songTitle: undefined, message: null });
  assert.ok("answers" in optional);
  assert.equal(optional.answers.songTitle, "");
  assert.ok("problems" in checkAnswers({ ...lola, relationship: "my favourite cousin from Batangas" }));
  assert.ok("answers" in checkAnswers({ ...lola, relationship: "tita" }));
  assert.ok("problems" in checkAnswers(null));
  assert.ok("problems" in checkAnswers([lola]));
});

test("the content check catches the word list, disguised or not, and leaves ordinary words alone", () => {
  for (const s of ["you're such a FUCKING legend", "sh1t happens", "Putang ina mo talaga", "gagooo ka", "kys lol", "Kill   yourself!", "Fúck"]) {
    assert.ok(isUnkind(s), s);
  }
  for (const s of [lola.insideJoke, lola.message, "Leche flan every Noche Buena", "Our trip to Pass Christian", "Shitake mushrooms", "Dick's diner in Cubao", "Bobo the cat", "Malolos", "assessment day"]) {
    assert.equal(isUnkind(s), false, s);
  }
  assert.equal(unkindField(lola), null);
  assert.equal(unkindField({ ...lola, place: "shit town", message: "puta" }), "place");
  assert.equal(KIND_MESSAGE, "Let's keep this one kind.");
});
