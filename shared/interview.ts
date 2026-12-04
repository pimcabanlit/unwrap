// Tala's interview: the answers' fields, their caps and lists (docs/data-dictionary.md, The interview),
// and the rules that clean and check an answer. Shared by the page, which shows each cap as the giver
// types, and the functions, which refuse anything over it. prompts/fill-gift-prompt.mjs applies the same
// caps again when the answers go into the prompt; a test holds the two together.

export const RELATIONSHIPS = ["lola", "best friend", "partner", "kuya"] as const;
export const FEELS = ["cozy", "funny", "sentimental", "festive"] as const;
export type Feel = (typeof FEELS)[number];

export type AnswerField =
  | "recipientName" | "giverName" | "relationship" | "insideJoke" | "place" | "songTitle" | "feel" | "message";

export type Answers = Record<AnswerField, string>;

type FieldRule = { required: boolean; max: number; multiline: boolean; label: string };

/**
 * Every answer, in the order Tala asks. `relationship` is one of RELATIONSHIPS or, when the giver picks
 * "other", their own words (at most 30 characters). `feel` is one of FEELS. Caps count characters
 * (code points) after cleaning.
 */
export const FIELDS: Record<AnswerField, FieldRule> = {
  recipientName: { required: true, max: 40, multiline: false, label: "What you call them" },
  relationship: { required: true, max: 30, multiline: false, label: "Who they are to you" },
  giverName: { required: true, max: 40, multiline: false, label: "How the gift signs off" },
  insideJoke: { required: true, max: 300, multiline: true, label: "A story or inside joke" },
  place: { required: false, max: 120, multiline: false, label: "A place that matters" },
  songTitle: { required: false, max: 80, multiline: false, label: "A song" },
  feel: { required: true, max: 11, multiline: false, label: "How it should feel" },
  message: { required: false, max: 400, multiline: true, label: "Your message at the end" },
};

export const FIELD_ORDER = Object.keys(FIELDS) as AnswerField[];

/** At most three photos a gift, each at most 4 MB and 1,600 pixels on its long side, as JPEG. */
export const PHOTO_LIMITS = { count: 3, bytes: 4 * 1024 * 1024, longSide: 1600 } as const;

// C0 and C1 control characters except tab and line feed; carriage returns are normalised first.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

/** Characters as the caps count them (code points, so an emoji is one). */
export function length(text: string): number {
  return [...text].length;
}

/** An answer as stored: trimmed, control characters removed, one line unless the field allows more. */
export function clean(field: AnswerField, value: unknown): string {
  if (typeof value !== "string") return "";
  let text = value.replace(/\r\n?/g, "\n").replace(CONTROL, "");
  text = FIELDS[field].multiline ? text.replace(/\t/g, " ").replace(/\n{3,}/g, "\n\n") : text.replace(/\s+/g, " ");
  return text.trim();
}

export type AnswerProblem = { field: AnswerField; reason: string };

/** Why one cleaned answer is refused, in words for the giver, or null. */
export function answerProblem(field: AnswerField, text: string): string | null {
  const rule = FIELDS[field];
  if (!text) return rule.required ? "Tala needs this one." : null;
  if (field === "feel" && !(FEELS as readonly string[]).includes(text)) return "Pick one of the four.";
  if (length(text) > rule.max) return `That's over ${rule.max} characters.`;
  return null;
}

/**
 * Clean a whole set of answers from an untrusted body. Unknown keys are dropped. Returns the answers,
 * or every problem found (so the page can point at each field).
 */
export function checkAnswers(body: unknown): { answers: Answers } | { problems: AnswerProblem[] } {
  const source = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const answers = {} as Answers;
  const problems: AnswerProblem[] = [];
  for (const field of FIELD_ORDER) {
    const text = clean(field, source[field]);
    const reason = answerProblem(field, text);
    if (reason) problems.push({ field, reason });
    answers[field] = text;
  }
  return problems.length ? { problems } : { answers };
}
