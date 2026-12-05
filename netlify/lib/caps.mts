// The caps and the queue (docs/architecture.md, Caps and the queue). Blobs has no transactions and the
// last write wins, so no cap is a counter: each is a set of claim keys written with `onlyIfNew`, which
// succeeds for exactly one writer. A start takes the first free `n`; when every `n` up to the cap is
// taken, the cap is reached. The cap values are settings, never constants here.

import type { JsonStore } from "./gift-record.mts";

export type ClaimStore = JsonStore & { delete(key: string): Promise<void> };
/** A store that can also list its keys (the queue). */
export type ListStore = ClaimStore & { keys(prefix: string): Promise<string[]> };

export const utcDate = (now: Date): string => now.toISOString().slice(0, 10);

/** Claim `{prefix}-{n}` for the first free n from 1 to `cap`. The key claimed, or null when all are taken. */
export async function claimSlot(store: ClaimStore, prefix: string, cap: number, value: Record<string, unknown>): Promise<string | null> {
  for (let n = 1; n <= cap; n++) {
    const key = `${prefix}-${n}`;
    const claimed = await store.setJSON(key, value, { onlyIfNew: true });
    if (claimed.modified) return key;
  }
  return null;
}

/** Give claims back, as when a start fails before a run exists. */
export async function releaseClaims(store: ClaimStore, keys: Array<string | null>): Promise<void> {
  for (const key of keys) if (key) await store.delete(key);
}

export const visitorGiftPrefix = (visitorKey: string, now: Date): string => `visitor/${visitorKey}/${utcDate(now)}/gift`;
export const dayRunPrefix = (now: Date): string => `day/${utcDate(now)}/run`;
export const retryPrefix = (giftId: string): string => `gift/${giftId}/retry`;

/** How long starts pause after a credit refusal (architecture.md: 10 minutes). */
export const RESTING_MINUTES = 10;
export const RESTING_KEY = "resting";

/** Whether runs are paused after a credit refusal. */
export async function isResting(caps: ClaimStore, now: Date): Promise<boolean> {
  const value = (await caps.get(RESTING_KEY, { type: "json" })) as { until?: unknown } | null;
  if (!value || typeof value.until !== "string") return false;
  const until = Date.parse(value.until);
  return Number.isFinite(until) && until > now.getTime();
}

export async function startResting(caps: ClaimStore, now: Date, reason: string): Promise<void> {
  const until = new Date(now.getTime() + RESTING_MINUTES * 60_000).toISOString();
  await caps.setJSON(RESTING_KEY, { until, reason });
}

// The queue: one entry per waiting gift, `{queuedAt}-{giftId}`, so listing it gives the oldest first.

/** A queued gift whose page hasn't asked for 30 minutes leaves the line. */
export const QUEUE_STALE_MINUTES = 30;

/** `claims`: the visitor's gift (or retry) claims the gift holds while it waits, given back if it never starts. */
export type QueueEntry = { giftId: string; queuedAt: string; lastSeenAt: string; claims: string[] };

const queueKey = (entry: QueueEntry): string => `${entry.queuedAt}-${entry.giftId}`;

/**
 * The live entries, oldest first. Stale ones are deleted on the way, and with `caps` their claims are
 * given back, since those gifts never started.
 */
export async function queueEntries(queue: ListStore, now: Date, caps?: ClaimStore): Promise<Array<QueueEntry & { key: string }>> {
  const keys = (await queue.keys("")).sort();
  const out: Array<QueueEntry & { key: string }> = [];
  for (const key of keys) {
    const entry = (await queue.get(key, { type: "json" })) as QueueEntry | null;
    if (!entry || typeof entry.lastSeenAt !== "string") continue;
    if (now.getTime() - Date.parse(entry.lastSeenAt) > QUEUE_STALE_MINUTES * 60_000) {
      await queue.delete(key);
      if (caps && Array.isArray(entry.claims)) await releaseClaims(caps, entry.claims.filter((c) => typeof c === "string"));
      continue;
    }
    out.push({ ...entry, key });
  }
  return out;
}

/**
 * Put a gift in line, unless `limit` gifts are already waiting. Its place (1 is next), or null when the
 * line is full. A gift already in line keeps its place.
 */
export async function joinQueue(queue: ListStore, giftId: string, now: Date, limit: number, claims: string[] = [], caps?: ClaimStore): Promise<number | null> {
  const entries = await queueEntries(queue, now, caps);
  const index = entries.findIndex((e) => e.giftId === giftId);
  if (index >= 0) return index + 1;
  if (entries.length >= limit) return null;
  const at = now.toISOString();
  const entry: QueueEntry = { giftId, queuedAt: at, lastSeenAt: at, claims };
  await queue.setJSON(queueKey(entry), entry, { onlyIfNew: true });
  const after = await queueEntries(queue, now);
  const place = after.findIndex((e) => e.giftId === giftId);
  return place >= 0 ? place + 1 : null;
}

/** The gift's entry and its place (1 is next), after marking that its page asked just now. */
export async function seenInQueue(queue: ListStore, giftId: string, now: Date, caps?: ClaimStore): Promise<{ entry: QueueEntry & { key: string }; place: number } | null> {
  const entries = await queueEntries(queue, now, caps);
  const index = entries.findIndex((e) => e.giftId === giftId);
  if (index < 0) return null;
  const entry = { ...entries[index]!, lastSeenAt: now.toISOString() };
  const { key, ...stored } = entry;
  await queue.setJSON(key, stored);
  return { entry, place: index + 1 };
}

/**
 * How many gifts wait in line now, for the home page's sign. Read-only: a stale entry is counted out but
 * left in place, since only the status and start routes may give its claims back.
 */
export async function countInLine(queue: ListStore, now: Date): Promise<number> {
  let count = 0;
  for (const key of await queue.keys("")) {
    const entry = (await queue.get(key, { type: "json" })) as QueueEntry | null;
    if (!entry || typeof entry.lastSeenAt !== "string") continue;
    if (now.getTime() - Date.parse(entry.lastSeenAt) <= QUEUE_STALE_MINUTES * 60_000) count++;
  }
  return count;
}

export async function leaveQueue(queue: ListStore, giftId: string, now: Date): Promise<void> {
  for (const entry of await queueEntries(queue, now)) if (entry.giftId === giftId) await queue.delete(entry.key);
}
