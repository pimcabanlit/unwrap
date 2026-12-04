// Random values, hashes and the two cookies (docs/data-dictionary.md, Conventions and Stores and keys).
//
// - The edit cookie, `unwrap_edit_{giftId}`, proves this browser made the gift. Only its SHA-256 is
//   stored (`editKeyHash`), so a Blobs read can't edit a gift.
// - The visitor cookie, `unwrap_visitor`, is `c-` and a random ID: one of the visitor's two keys for the
//   caps. The other, `ip-`, is an HMAC of the IP address with UNWRAP_HASH_KEY, so no IP is stored.
//
// Both cookies are HttpOnly, Secure, limited to /api, and expire on the retention date.

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Gifts, their answers and photos are kept until taken down or until this moment (Pim, Dec 4). */
export const RETENTION_END = new Date("2027-01-31T00:00:00+08:00");

export const VISITOR_COOKIE = "unwrap_visitor";
export const editCookieName = (giftId: string): string => `unwrap_edit_${giftId}`;

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Whether `secret` hashes to `hashHex`, compared in constant time. */
export function matchesHash(secret: string | undefined, hashHex: string): boolean {
  if (!secret) return false;
  const a = Buffer.from(sha256Hex(secret), "hex");
  const b = Buffer.from(hashHex, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The visitor's `ip-` key: HMAC-SHA256(UNWRAP_HASH_KEY, ip) in hex, cut to 32 characters. */
export function ipKey(hashKey: string, ip: string): string {
  return `ip-${createHmac("sha256", hashKey).update(ip, "utf8").digest("hex").slice(0, 32)}`;
}

const VISITOR_ID = /^c-[A-Za-z0-9_-]{16,64}$/;

export function newVisitorId(): string {
  return `c-${randomToken(16)}`;
}

export function isVisitorId(value: string | undefined): value is string {
  return typeof value === "string" && VISITOR_ID.test(value);
}

export function readCookies(req: Request): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq < 1) continue;
    const name = part.slice(0, eq).trim();
    if (!out.has(name)) out.set(name, part.slice(eq + 1).trim());
  }
  return out;
}

/** A cookie as Netlify's `context.cookies.set` takes it. */
export type CookieOut = {
  name: string; value: string; path: "/api"; expires: Date; httpOnly: true; secure: true; sameSite: "Strict" | "Lax";
};

export function cookieFor(name: string, value: string, sameSite: "Strict" | "Lax", expires: Date = RETENTION_END): CookieOut {
  return { name, value, path: "/api", expires, httpOnly: true, secure: true, sameSite };
}
