// The gift record: store `gifts`, key `{giftId}`, JSON (docs/data-dictionary.md, The gift record).
// It holds no answers, photos, names or link token. Every function that reads or writes a gift goes
// through readGift and writeGift, so a malformed record is refused in one place.

export const GIFT_STATES = [
  "draft", "queued", "resting", "building", "checking", "fixing", "ready", "needs_help", "failed", "taken_down",
] as const;
export type GiftState = (typeof GIFT_STATES)[number];

export const PAPERS = ["banig", "parol", "capiz"] as const;
export const RIBBONS = ["leaf", "gold", "red"] as const;
export const PALETTES = ["parol", "noche-buena", "snowfall", "sunny", "midnight"] as const;
export const SESSION_KINDS = ["build", "tweak", "fix"] as const;

export type GiftSession = {
  id: string;
  kind: (typeof SESSION_KINDS)[number];
  startedAt: string;
  state: string;
  creditsUsed: number;
  deployId: string | null;
  deployUrl: string | null;
};

export type GiftRecord = {
  version: 1;
  id: string;
  createdAt: string;
  updatedAt: string;
  state: GiftState;
  editKeyHash: string;
  visitorKeys: [string, string];
  runId: string | null;
  /** The runs a retry left behind, oldest first, so a takedown archives them and deletes their deploys too. */
  earlierRuns: string[];
  sessions: GiftSession[];
  lastRead: { at: string; runState: string; previewState: string | null; currentTask: string | null } | null;
  buildCheck: { at: string; sessionId: string; passed: boolean; failures: string[] } | null;
  palette: (typeof PALETTES)[number] | null;
  /** The preview that last passed the build check, `https://{origin}/` on the template's own origin. */
  preview: string | null;
  /** When the latest tweak or fix request was sent, so the status route waits for its session. */
  followUpAt: string | null;
  questionsSkipped: number;
  creditsUsed: number;
  linkCreatedAt: string | null;
  wrap: { paper: (typeof PAPERS)[number]; ribbon: (typeof RIBBONS)[number] } | null;
  takenDownAt: string | null;
  error: { at: string; code: string; message: string } | null;
};

/** crypto.randomUUID() (docs/data-dictionary.md, Conventions). */
export const GIFT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;
const VISITOR_KEY = /^(ip-[0-9a-f]{32}|c-[A-Za-z0-9_-]{16,64})$/;
/** A gift's preview as the record keeps it: the origin of a deploy of the template, and `/`. */
export const PREVIEW_URL = /^https:\/\/([a-z0-9-]+--)?unwrap-gifts-pim\.netlify\.app\/$/;

export function isGiftId(value: unknown): value is string {
  return typeof value === "string" && GIFT_ID.test(value);
}

export function newGiftRecord(input: { id: string; editKeyHash: string; visitorKeys: [string, string]; now: Date }): GiftRecord {
  const at = input.now.toISOString();
  const record: GiftRecord = {
    version: 1,
    id: input.id,
    createdAt: at,
    updatedAt: at,
    state: "draft",
    editKeyHash: input.editKeyHash,
    visitorKeys: input.visitorKeys,
    runId: null,
    earlierRuns: [],
    sessions: [],
    lastRead: null,
    buildCheck: null,
    palette: null,
    preview: null,
    followUpAt: null,
    questionsSkipped: 0,
    creditsUsed: 0,
    linkCreatedAt: null,
    wrap: null,
    takenDownAt: null,
    error: null,
  };
  const problem = giftRecordProblem(record);
  if (problem) throw new Error(`newGiftRecord: ${problem}`);
  return record;
}

const isTime = (v: unknown): boolean => typeof v === "string" && !Number.isNaN(Date.parse(v)) && v.endsWith("Z");
const isNullable = (v: unknown, check: (x: unknown) => boolean): boolean => v === null || check(v);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const oneOf = <T extends readonly string[]>(list: T) => (v: unknown): boolean => typeof v === "string" && list.includes(v);

/** Why a value is not a valid gift record, or null when it is. Never echoes the record's contents. */
export function giftRecordProblem(value: unknown): string | null {
  if (!isObject(value)) return "not an object";
  const r = value;
  if (r.version !== 1) return "unknown version";
  if (!isGiftId(r.id)) return "bad id";
  if (!isTime(r.createdAt) || !isTime(r.updatedAt)) return "bad times";
  if (!oneOf(GIFT_STATES)(r.state)) return "bad state";
  if (typeof r.editKeyHash !== "string" || !SHA256_HEX.test(r.editKeyHash)) return "bad editKeyHash";
  if (!Array.isArray(r.visitorKeys) || r.visitorKeys.length !== 2 || !r.visitorKeys.every((k) => typeof k === "string" && VISITOR_KEY.test(k))) return "bad visitorKeys";
  if (!isNullable(r.runId, (v) => typeof v === "string" && v.length > 0 && v.length <= 100)) return "bad runId";
  const earlier = r.earlierRuns ?? [];
  if (!Array.isArray(earlier) || earlier.length > 10 || !earlier.every((v) => typeof v === "string" && v.length > 0 && v.length <= 100)) return "bad earlierRuns";
  if (!Array.isArray(r.sessions) || !r.sessions.every((s) => isObject(s) && typeof s.id === "string" && oneOf(SESSION_KINDS)(s.kind))) return "bad sessions";
  if (!isNullable(r.lastRead, isObject)) return "bad lastRead";
  if (!isNullable(r.buildCheck, isObject)) return "bad buildCheck";
  if (!isNullable(r.palette, oneOf(PALETTES))) return "bad palette";
  if (!isNullable(r.preview ?? null, (v) => typeof v === "string" && PREVIEW_URL.test(v))) return "bad preview";
  if (!isNullable(r.followUpAt ?? null, isTime)) return "bad followUpAt";
  if (!Number.isInteger(r.questionsSkipped) || (r.questionsSkipped as number) < 0) return "bad questionsSkipped";
  if (typeof r.creditsUsed !== "number" || !Number.isFinite(r.creditsUsed) || r.creditsUsed < 0) return "bad creditsUsed";
  if (!isNullable(r.linkCreatedAt, isTime)) return "bad linkCreatedAt";
  if (!isNullable(r.wrap, (w) => isObject(w) && oneOf(PAPERS)(w.paper) && oneOf(RIBBONS)(w.ribbon))) return "bad wrap";
  if (!isNullable(r.takenDownAt, isTime)) return "bad takenDownAt";
  if (!isNullable(r.error, (e) => isObject(e) && typeof e.code === "string" && typeof e.message === "string")) return "bad error";
  return null;
}

/** The part of a Blobs store the gift functions use, so tests can pass an in-memory one. */
export type JsonStore = {
  get(key: string, options: { type: "json" }): Promise<unknown>;
  setJSON(key: string, value: unknown, options?: { onlyIfNew?: boolean }): Promise<{ modified: boolean }>;
};

export async function readGift(store: JsonStore, id: string): Promise<GiftRecord | null> {
  if (!isGiftId(id)) return null;
  const value = await store.get(id, { type: "json" });
  if (value === null || value === undefined) return null;
  const problem = giftRecordProblem(value);
  if (problem) throw new Error(`Gift record ${id} is malformed: ${problem}`);
  // Records written before `preview`, `followUpAt` and `earlierRuns` existed (Dec 5) read as having none.
  const record = value as Omit<GiftRecord, "preview" | "followUpAt" | "earlierRuns"> & { preview?: string | null; followUpAt?: string | null; earlierRuns?: string[] };
  return { ...record, preview: record.preview ?? null, followUpAt: record.followUpAt ?? null, earlierRuns: record.earlierRuns ?? [] };
}

/** Write a gift record. `create` refuses to overwrite an existing gift. Returns false when refused. */
export async function writeGift(store: JsonStore, record: GiftRecord, options: { create?: boolean } = {}): Promise<boolean> {
  const problem = giftRecordProblem(record);
  if (problem) throw new Error(`Refusing to write gift ${isGiftId(record.id) ? record.id : "(bad id)"}: ${problem}`);
  const result = await store.setJSON(record.id, record, options.create ? { onlyIfNew: true } : undefined);
  return result.modified;
}
