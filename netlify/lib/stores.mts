// Unwrap's Blobs stores (docs/data-dictionary.md, Stores and keys). Every store name ends with the
// deploy context, so a Deploy Preview never reads or writes production's gifts, and every store is
// opened with strong consistency and Netlify's default region.

import { getStore, type Store } from "@netlify/blobs";

export const STORES = ["gifts", "answers", "photos", "links", "caps", "queue"] as const;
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
