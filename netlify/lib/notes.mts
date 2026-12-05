// Thank-you notes (docs/build-plan.md, Phase 5, task 4; docs/architecture.md, Thank-you notes).
//
//   POST /api/reveal/note        the recipient writes a short note back from the reveal page, with the
//                                link's token in the body as for the takedown. One note a gift: a second
//                                replaces the first. At most NOTE_MAX characters, through the interview's
//                                word list. A sample gift takes none (no one would read it), and a gift
//                                that isn't live answers 404 like the reveal.
//   GET  /api/gifts/{id}/note    the giver reads it on their own gift's page; only the edit cookie opens it.
//
// The note goes to the `notes` store by gift ID, through the app's own route, not Netlify Forms (Pim,
// Dec 5). A takedown deletes it with the photos and answers (links.mts). Its words are never logged.

import { cleanNote, isKind, NOTE_MAX } from "../../shared/note.ts";
import { ownGift } from "./drafts.mts";
import { crossSite, crossSiteProblem, json, problem, readJson } from "./http.mts";
import { gone, liveGift, type LinkDeps } from "./links.mts";
import type { GiftRecord } from "./gift-record.mts";

/** The stored note: its words and when it was written (the last one, if it was written again). */
export type Note = { text: string; at: string };

export const NOTE_MESSAGES = {
  empty: "Write a few words first.",
  long: `That's over ${NOTE_MAX} characters.`,
  sample: "This is a sample gift about people we made up, so there's no one to read a note.",
} as const;

// A note at its longest, as UTF-8 in JSON, with the token and room to spare.
const BODY_MAX_BYTES = 4096;

function serverError(where: string, err: unknown, giftId?: string): Response {
  console.error(`${where}: ${err instanceof Error ? err.message : "failed"}${giftId ? ` (gift ${giftId})` : ""}`);
  return problem(500, "server", "Something went wrong in the workshop. Try again.");
}

/** A stored note as written, or null when there is none or it isn't one. */
function asNote(value: unknown): Note | null {
  const v = value as Partial<Note> | null;
  return v && typeof v.text === "string" && typeof v.at === "string" ? { text: v.text, at: v.at } : null;
}

/** POST /api/reveal/note: the recipient's note to the giver. 201 { sent: true }. */
export async function sendNote(req: Request, deps: LinkDeps): Promise<Response> {
  if (crossSite(req)) return crossSiteProblem();
  let giftId: string | undefined;
  try {
    const body = await readJson(req, BODY_MAX_BYTES);
    if ("response" in body) return body.response;
    const value = (typeof body.value === "object" && body.value !== null ? body.value : {}) as { token?: unknown; note?: unknown };
    if (typeof value.token === "string" && deps.sampleTokens.includes(value.token)) return problem(403, "sample", NOTE_MESSAGES.sample);
    const found = await liveGift(deps, value.token);
    if (!found) return gone();
    const gift: GiftRecord = found.gift;
    giftId = gift.id;

    const text = cleanNote(value.note);
    if (!text) return problem(400, "bad_note", NOTE_MESSAGES.empty);
    if ([...text].length > NOTE_MAX) return problem(400, "bad_note", NOTE_MESSAGES.long);
    const kind = isKind(text);
    if (kind !== true) return problem(400, "unkind", kind);

    const note: Note = { text, at: deps.now.toISOString() };
    await deps.notes.setJSON(gift.id, note);
    console.log(`note: saved (gift ${gift.id})`);
    return json(201, { sent: true });
  } catch (err) {
    return serverError("note", err, giftId);
  }
}

/** GET /api/gifts/{id}/note: the note, for the browser that made the gift. 200 { note } (null when none). */
export async function readNote(req: Request, deps: Pick<LinkDeps, "gifts" | "notes">, giftId: string): Promise<Response> {
  try {
    const own = await ownGift(req, deps, giftId);
    if ("response" in own) return own.response;
    return json(200, { note: asNote(await deps.notes.get(giftId, { type: "json" })) });
  } catch (err) {
    return serverError("note read", err, giftId);
  }
}
