// The page's calls to Unwrap's own functions (same origin, so the edit cookie goes with them). Every
// failure becomes an ApiError with a message in the giver's words.

import type { AnswerField, Answers } from "../../shared/interview.ts";
import type { Paper, Ribbon } from "../art/art.tsx";

export type DraftPhoto = { n: number; width: number; height: number };
export type Draft = { giftId: string; state: string; answers: Answers; photos: DraftPhoto[] };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field: AnswerField | null;
  constructor(status: number, code: string, message: string, field: AnswerField | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

const OFFLINE = "Tala can't reach the workshop. Check your connection and try again.";

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { credentials: "same-origin", ...init });
  } catch {
    throw new ApiError(0, "offline", OFFLINE);
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const err = (body as { error?: { code?: string; message?: string; field?: AnswerField } } | null)?.error;
    const message = res.status === 429 && !err?.message ? "Tala needs a moment. Try again in a minute." : err?.message;
    throw new ApiError(res.status, err?.code ?? "error", message ?? "Something went wrong in the workshop. Try again.", err?.field ?? null);
  }
  return body as T;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});

export const createDraft = (answers: Answers) => call<{ giftId: string }>("/api/gifts", jsonInit("POST", answers));
export const readDraft = (giftId: string) => call<Draft>(`/api/gifts/${giftId}/draft`);
export const updateDraft = (giftId: string, answers: Answers) =>
  call<{ answers: Answers }>(`/api/gifts/${giftId}/draft`, jsonInit("PUT", answers));
export const deleteDraft = (giftId: string) => call<{ deleted: true }>(`/api/gifts/${giftId}/draft`, { method: "DELETE" });
/** "Build it, Tala!": the gift goes to the bench (`building`) or waits in line (`queued`, with its place). */
export const startGift = (giftId: string) =>
  call<{ state: "building" | "queued"; place?: number }>(`/api/gifts/${giftId}/start`, { method: "POST" });

/** GET /api/gifts/{id}/status (netlify/lib/status.mts): the gift's state and its run's real state. */
export type GiftStatus = {
  state: string;
  /** The agent's current task, as text (at most 140 characters). */
  line: string | null;
  runState: string | null;
  previewState: string | null;
  /** When the active session started. */
  startedAt: string | null;
  /** The preview that passed the build check, once the gift is ready (on the template's own origin only). */
  preview: string | null;
  /** 1 is next, while queued. */
  place: number | null;
  /** A plain message for a state that needs one (and on a ready gift whose last change didn't make it). */
  message: string | null;
  /** Changes the giver may still ask for (0 unless ready and not yet wrapped). */
  tweaksLeft: number;
  /** The gift is wrapped: its link was shown once, and it takes no more changes. */
  wrapped: boolean;
};
export const giftStatus = (giftId: string) => call<GiftStatus>(`/api/gifts/${giftId}/status`);

/** A change in plain words (netlify/lib/tweak.mts): Tala goes back to the bench with it. */
export const tweakGift = (giftId: string, tweak: string) =>
  call<{ state: "building"; tweaksLeft: number }>(`/api/gifts/${giftId}/tweak`, jsonInit("POST", { tweak }));

export type Wrap = { paper: Paper; ribbon: Ribbon };

/** "Wrap it and get the link" (netlify/lib/links.mts): the link, `/g/{token}`, comes back this once. */
export const wrapGift = (giftId: string, wrap: Wrap) =>
  call<{ link: string; wrap: Wrap }>(`/api/gifts/${giftId}/link`, jsonInit("POST", wrap));

/** What the reveal page needs for a live gift. Every other answer is a 404: the gift isn't here. */
export type RevealedGift = {
  live: true; palette: string | null; wrap: Wrap; to: string; from: string; preview: string;
  /** A sample gift from the home page's tiangge: everyone can open it, so its link can't take it down. */
  sample: boolean;
};
/** The token goes in the body, never in a function's URL. */
export const revealGift = (token: string) => call<RevealedGift>("/api/reveal", jsonInit("POST", { token }));
export const takeDownGift = (token: string) => call<{ takenDown: true }>("/api/reveal/takedown", jsonInit("POST", { token }));
/** The recipient's thank-you note (netlify/lib/notes.mts): one a gift, the token in the body. */
export const sendNote = (token: string, note: string) => call<{ sent: true }>("/api/reveal/note", jsonInit("POST", { token, note }));
export type Note = { text: string; at: string };
/** The note on the giver's own gift's page: only the edit cookie opens it. */
export const readNote = (giftId: string) => call<{ note: Note | null }>(`/api/gifts/${giftId}/note`);

/** The sample gifts on the home page's tiangge (GET /api/samples): each live one with its link and box. */
export type SampleGift = RevealedGift & { link: string };
export const sampleGifts = () => call<{ samples: SampleGift[] }>("/api/samples");

/** The home page's workshop sign (GET /api/workshop), from the real queue and credit pause. */
export type WorkshopSign = { open: boolean; resting: boolean; inLine: number };
export const workshopSign = () => call<WorkshopSign>("/api/workshop");

/** A blob as base64 text, without the data URL's prefix. */
function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(new ApiError(0, "read", "Tala couldn't read that photo. Try another one."));
    reader.readAsDataURL(blob);
  });
}

/** One photo, sent as base64 text (netlify/lib/drafts.mts, putPhoto, says why). */
export const uploadPhoto = async (giftId: string, n: number, jpeg: Blob) =>
  call<DraftPhoto>(`/api/photos/${giftId}/${n}`, { method: "POST", headers: { "content-type": "text/plain" }, body: await base64(jpeg) });
export const removePhoto = (giftId: string, n: number) =>
  call<{ photos: DraftPhoto[] }>(`/api/photos/${giftId}/${n}`, { method: "DELETE" });
/** The giver's own photo; `v` busts the browser's memory of an older photo in the same slot. */
export const draftPhotoUrl = (giftId: string, n: number, v: string | number) => `/api/photos/${giftId}/${n}?v=${encodeURIComponent(String(v))}`;

// The draft's ID is kept in this browser so a reload finds it again. Storage can be off; then a
// reload starts over, and nothing breaks.
const KEY = "unwrap.draft";
export function rememberDraft(giftId: string | null): void {
  try {
    if (giftId) localStorage.setItem(KEY, giftId);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage is off */
  }
}
export function rememberedDraft(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

// A gift this browser wrapped stays reachable from the interview's notice once a new gift starts: its
// page shows the recipient's note. Only the ID is kept, as for the draft.
const WRAPPED_KEY = "unwrap.wrapped";
export function rememberWrapped(giftId: string | null): void {
  try {
    if (giftId) localStorage.setItem(WRAPPED_KEY, giftId);
    else localStorage.removeItem(WRAPPED_KEY);
  } catch {
    /* storage is off */
  }
}
export function rememberedWrapped(): string | null {
  try {
    return localStorage.getItem(WRAPPED_KEY);
  } catch {
    return null;
  }
}
