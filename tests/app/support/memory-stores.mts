// In-memory stand-ins for Unwrap's Blobs stores, with the same create-only behaviour (onlyIfNew).

import type { Deps, KeyStore, PhotoMeta, PhotoStore } from "../../../netlify/lib/drafts.mts";
import type { CookieOut } from "../../../netlify/lib/keys.mts";

/** Cookies a handler set or deleted, in order. */
export class CookieJar {
  set: CookieOut[] = [];
  deleted: string[] = [];
}

export class MemoryJsonStore implements KeyStore {
  data = new Map<string, string>();
  async get(key: string, _options: { type: "json" }): Promise<unknown> {
    const v = this.data.get(key);
    return v === undefined ? null : JSON.parse(v);
  }
  async setJSON(key: string, value: unknown, options?: { onlyIfNew?: boolean }): Promise<{ modified: boolean }> {
    if (options?.onlyIfNew && this.data.has(key)) return { modified: false };
    this.data.set(key, JSON.stringify(value));
    return { modified: true };
  }
  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }
}

export class MemoryPhotoStore implements PhotoStore {
  data = new Map<string, { bytes: Uint8Array; metadata: PhotoMeta }>();
  async get(key: string) {
    const v = this.data.get(key);
    return v ? { bytes: new Uint8Array(v.bytes), metadata: { ...v.metadata } } : null;
  }
  async put(key: string, bytes: Uint8Array, metadata: PhotoMeta) {
    this.data.set(key, { bytes: new Uint8Array(bytes), metadata: { ...metadata } });
  }
  async delete(key: string) {
    this.data.delete(key);
  }
  async keys(prefix: string) {
    return [...this.data.keys()].filter((k) => k.startsWith(prefix));
  }
}

export function memoryDeps(overrides: Partial<Deps> = {}): Deps & {
  gifts: MemoryJsonStore; answers: MemoryJsonStore; photos: MemoryPhotoStore; caps: MemoryJsonStore; jar: CookieJar;
} {
  const jar = new CookieJar();
  return {
    jar,
    cookies: { set: (c: CookieOut) => jar.set.push(c), delete: (name: string) => jar.deleted.push(name) },
    gifts: new MemoryJsonStore(),
    answers: new MemoryJsonStore(),
    photos: new MemoryPhotoStore(),
    caps: new MemoryJsonStore(),
    hashKey: "0".repeat(64),
    ip: "203.0.113.7",
    now: new Date("2026-12-05T09:30:00.000Z"),
    draftsPerDay: 10,
    ...overrides,
  } as Deps & { gifts: MemoryJsonStore; answers: MemoryJsonStore; photos: MemoryPhotoStore; caps: MemoryJsonStore; jar: CookieJar };
}

/** A tiny JPEG's structure (not decodable): SOI, APP0, APP1 Exif with a GPS tag, COM, DQT, SOF0, SOS, EOI. */
export function fakeJpeg(width: number, height: number, extra: { exif?: boolean; icc?: boolean } = { exif: true }): Uint8Array<ArrayBuffer> {
  const seg = (marker: number, payload: number[]): number[] => {
    const len = payload.length + 2;
    return [0xff, marker, len >> 8, len & 0xff, ...payload];
  };
  const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
  const bytes = [
    0xff, 0xd8,
    ...seg(0xe0, [...ascii("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...(extra.exif ? seg(0xe1, [...ascii("Exif"), 0, 0, ...ascii("GPSLatitude 14.5995 N")]) : []),
    ...(extra.icc ? seg(0xe2, [...ascii("ICC_PROFILE"), 0, 1, 1, 9, 9]) : []),
    ...seg(0xfe, ascii("taken at home")),
    ...seg(0xdb, [0, ...new Array(64).fill(1)]),
    ...seg(0xc0, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0]),
    ...seg(0xda, [1, 1, 0, 0, 63, 0]),
    0x12, 0x34, 0x56, 0xff, 0x00, 0x78,
    0xff, 0xd9,
  ];
  return new Uint8Array(bytes);
}

/** The queue store: a JSON store that can list its keys. */
export class MemoryListStore extends MemoryJsonStore {
  async keys(prefix: string): Promise<string[]> {
    return [...this.data.keys()].filter((k) => k.startsWith(prefix));
  }
}
