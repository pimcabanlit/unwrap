// Unwrap's Blobs stores (docs/data-dictionary.md, Stores and keys). Every store name ends with the
// deploy context, so a Deploy Preview never reads or writes production's gifts, and every store is
// opened with strong consistency and Netlify's default region.

import { getStore, type Store } from "@netlify/blobs";
import type { ListStore } from "./caps.mts";
import type { PhotoMeta, PhotoStore } from "./drafts.mts";

export const STORES = ["gifts", "answers", "photos", "links", "caps", "queue", "notes"] as const;
export type StoreBase = (typeof STORES)[number];

/** `production` for the production deploy; `preview` for every other context (previews, branches, dev). */
export function storeSuffix(deployContext: string | undefined): "production" | "preview" {
  return deployContext === "production" ? "production" : "preview";
}

export function storeName(base: StoreBase, deployContext: string | undefined): string {
  return `${base}-${storeSuffix(deployContext)}`;
}

/** Open one of Unwrap's stores for the deploy context the function runs in (`context.deploy.context`). */
export function openStore(base: StoreBase, deployContext: string | undefined): Store {
  return getStore({ name: storeName(base, deployContext), consistency: "strong" });
}


/** The photos store as the handlers use it: JPEG bytes with their metadata, listed by gift. */
export function photoStore(store: Store): PhotoStore {
  return {
    async get(key) {
      const found = await store.getWithMetadata(key, { type: "arrayBuffer" });
      if (!found) return null;
      return { bytes: new Uint8Array(found.data), metadata: found.metadata as PhotoMeta };
    },
    async put(key, bytes, metadata) {
      await store.set(key, new Uint8Array(bytes).buffer, { metadata });
    },
    delete: (key) => store.delete(key),
    async keys(prefix) {
      const { blobs } = await store.list({ prefix });
      return blobs.map((b) => b.key);
    },
  };
}

/** A JSON store that can also list its keys, as the queue needs (caps.mts). */
export function listStore(store: Store): ListStore {
  return {
    get: (key, options) => store.get(key, options),
    setJSON: (key, value, options) => store.setJSON(key, value, options),
    delete: (key) => store.delete(key),
    async keys(prefix) {
      const { blobs } = await store.list({ prefix });
      return blobs.map((b) => b.key);
    },
  };
}
