// Wires the draft handlers (drafts.mts) to this deploy's Blobs stores, settings and the caller's IP.

import type { Context } from "@netlify/functions";
import type { Deps } from "./drafts.mts";
import { openStore, photoStore } from "./stores.mts";

function intSetting(name: string, fallback: number): number {
  const value = Number.parseInt(Netlify.env.get(name) ?? "", 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function depsFor(context: Context): Deps {
  const deploy = context.deploy?.context;
  return {
    gifts: openStore("gifts", deploy),
    answers: openStore("answers", deploy),
    photos: photoStore(openStore("photos", deploy)),
    caps: openStore("caps", deploy),
    hashKey: Netlify.env.get("UNWRAP_HASH_KEY") || undefined,
    ip: context.ip ?? "",
    now: new Date(),
    draftsPerDay: intSetting("CAP_DRAFTS_PER_VISITOR_PER_DAY", 10),
    cookies: {
      set: (cookie) => context.cookies.set(cookie),
      delete: (name) => context.cookies.delete({ name, path: "/api" }),
    },
  };
}
