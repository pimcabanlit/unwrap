// Tala's lines in the interview: fixed text written for Unwrap and picked by code, never by a model, so
// the interview costs nothing (docs/architecture.md, How one gift flows, step 1). Names the giver typed
// are put into her lines as plain text; React shows them as text, never as markup.

import { FIELDS, type AnswerField, type Answers } from "../../shared/interview.ts";

export type TokenKind = "tag" | "heart" | "sign" | "bubble" | "pin" | "note" | "star" | "letter" | "pola";

export type Question = {
  field: AnswerField;
  kind: "text" | "area" | "chips";
  ask: (a: Partial<Answers>) => string;
  /** For chips: the label shown and the value stored. "other" opens a short text box. */
  options?: Array<{ label: string; value: string }>;
  token: TokenKind;
  react: (value: string, a: Partial<Answers>) => string;
};

const them = (a: Partial<Answers>): string => a.recipientName || "them";

export const QUESTIONS: Question[] = [
  {
    field: "recipientName", kind: "text", token: "tag",
    ask: () => "Hi! I'm Tala, and I'll be building the gift. First things first: what do you call them?",
    react: (v) => `${v}. Love it. I'm writing that on the tag.`,
  },
  {
    field: "relationship", kind: "chips", token: "heart",
    ask: (a) => `Who is ${them(a)} to you?`,
    options: [
      { label: "Lola", value: "lola" }, { label: "Best friend", value: "best friend" }, { label: "Partner", value: "partner" },
      { label: "Kuya", value: "kuya" }, { label: "Other", value: "other" },
    ],
    react: (v) => ({
      lola: "A lola gift. My favourite kind to make.",
      "best friend": "Best friends get the best gifts.",
      partner: "A gift for your partner. I'll make it special.",
      kuya: "A gift for Kuya. Coming right up.",
    })[v] ?? "Got it. Thanks for telling me.",
  },
  {
    field: "giverName", kind: "text", token: "sign",
    ask: () => "And how should the gift sign off from you?",
    react: (v) => `Hi, ${v}!`,
  },
  {
    field: "insideJoke", kind: "area", token: "bubble",
    ask: () => "Now the good part. Tell me a story or an inside joke only you two get.",
    react: () => "Oh, I can work with that.",
  },
  {
    field: "place", kind: "text", token: "pin",
    ask: () => "A place that matters to you both? You can skip this one.",
    react: (v) => (v ? "Noted. I'll put it in." : "No problem."),
  },
  {
    field: "songTitle", kind: "text", token: "note",
    ask: (a) => `A song that reminds you of ${them(a)}? Just the title. The gift shows the name and never plays it.`,
    react: (v) => (v ? "Good pick." : "We'll go without."),
  },
  {
    field: "feel", kind: "chips", token: "star",
    ask: () => "How should the gift feel?",
    options: [
      { label: "Cozy", value: "cozy" }, { label: "Funny", value: "funny" },
      { label: "Sentimental", value: "sentimental" }, { label: "Festive", value: "festive" },
    ],
    react: (v) => ({
      cozy: "Cozy it is. Warm lights and soft colours.",
      funny: "Funny it is. I'm already thinking of a game.",
      sentimental: "Sentimental. I'll handle it gently.",
      festive: "Festive! Parols everywhere.",
    })[v] ?? "Got it.",
  },
  {
    field: "message", kind: "area", token: "letter",
    ask: (a) => `Anything you want to say to ${them(a)} at the end? I'll keep it word for word.`,
    react: (v) => (v ? "That goes at the very end." : "No problem. I'll write a short one from you, and you can change it later."),
  },
];

export const OTHER_RELATIONSHIP = { ask: "Tell me in a few words.", max: FIELDS.relationship.max };

export const PHOTO_QUESTION = (a: Partial<Answers>): string =>
  `Last one: up to three photos of ${them(a)}. They stay with Unwrap. The AI agent never sees them; the gift loads them itself.`;

export const LINES = {
  unkind: "Let's keep this one kind. Could you say it another way?",
  saving: "Putting your answers in the box…",
  saved: "Saved. Your answers are in the box.",
  photoAdded: (count: number): string => (count >= 3 ? "Three photos. The box is full!" : "Got it. Another one, or is that all?"),
  photosDone: "Here's everything, so you can check it.",
  welcomeBack: "Welcome back! Your answers are still in the box. Here they are.",
};

/** The memory box holds nine memories: the eight answers and the photos. */
export const MEMORY_COUNT = 9;

/** Where each memory lands in the box (percent of the box's opening) and how it tilts. */
export const TOKEN_SLOTS: Array<{ left: number; top: number; rotate: number }> = [
  { left: 2, top: 8, rotate: -8 }, { left: 38, top: 0, rotate: 6 }, { left: 72, top: 6, rotate: -4 },
  { left: 8, top: 46, rotate: 10 }, { left: 42, top: 40, rotate: -12 }, { left: 76, top: 48, rotate: 5 },
  { left: 22, top: 78, rotate: -6 }, { left: 58, top: 80, rotate: 12 }, { left: 40, top: 64, rotate: -3 },
];

/** The giver's answer as it appears in the review step. */
export function shownAnswer(field: AnswerField, value: string): string {
  if (!value) return "Skipped";
  const q = QUESTIONS.find((x) => x.field === field);
  return q?.options?.find((o) => o.value === value)?.label ?? value;
}
