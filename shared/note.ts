// A thank-you note's rules (docs/data-dictionary.md, Thank-you notes): shared by the reveal page, which
// counts as the recipient types, and the note route, which refuses anything over them.

import { isUnkind, KIND_MESSAGE } from "./content-check.ts";

/** At most this many characters (code points, so an emoji is one). */
export const NOTE_MAX = 500;

// C0 and C1 control characters except tab and line feed; carriage returns are normalised first.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

/** A note as stored: trimmed, control characters removed, tabs as spaces, at most one blank line in a row. */
export function cleanNote(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").replace(CONTROL, "").replace(/\t/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** true, or the reason a note is refused by the word list, in the interview's words. */
export function isKind(text: string): true | string {
  return isUnkind(text) ? KIND_MESSAGE : true;
}
