// Wires the draft handlers (drafts.mts) to this deploy's Blobs stores, settings and the caller's IP.

import type { Context } from "@netlify/functions";
import { FIX_PROMPT, GIFT_PROMPT, TWEAK_PROMPT } from "../../prompts/prompts.generated.mts";
import { runnerFromSettings } from "./agent-runners.mts";
import type { Deps } from "./drafts.mts";
import { sampleTokens, type LinkDeps } from "./links.mts";
import type { StartDeps } from "./start.mts";
import type { StatusDeps } from "./status.mts";
import type { TweakDeps } from "./tweak.mts";
import type { SignDeps } from "./workshop.mts";
import { listStore, openStore, photoStore } from "./stores.mts";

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

/** The start function's stores, settings and the Agent Runners module (null until Pim sets the token). */
export function startDepsFor(context: Context): StartDeps {
  const deploy = context.deploy?.context;
  const runs = intSetting("CAP_RUNS_PER_DAY", 0);
  return {
    gifts: openStore("gifts", deploy),
    answers: openStore("answers", deploy),
    photos: photoStore(openStore("photos", deploy)),
    caps: openStore("caps", deploy),
    queue: listStore(openStore("queue", deploy)),
    now: new Date(),
    runner: runnerFromSettings((name) => Netlify.env.get(name)),
    prompt: GIFT_PROMPT,
    giftsPerVisitor: intSetting("CAP_GIFTS_PER_VISITOR_PER_DAY", 1),
    runsPerDay: runs > 0 ? runs : null,
    queueLength: intSetting("CAP_QUEUE_LENGTH", 10),
    retriesPerGift: intSetting("CAP_RETRIES_PER_GIFT", 2),
  };
}

/** The status function's: the start's, plus the run's time limit, the fix prompt and fetch for the build check. */
export function statusDepsFor(context: Context): StatusDeps {
  return {
    ...startDepsFor(context),
    runTimeLimitMinutes: intSetting("RUN_TIME_LIMIT_MINUTES", 15),
    fixPrompt: FIX_PROMPT,
    tweaksPerGift: intSetting("CAP_TWEAKS_PER_GIFT", 2),
    fetchPreview: (input, init) => fetch(input, init),
  };
}

/** The tweak function's: the start's stores and module, the tweak prompt and the cap. */
export function tweakDepsFor(context: Context): TweakDeps {
  return { ...startDepsFor(context), tweakPrompt: TWEAK_PROMPT, tweaksPerGift: intSetting("CAP_TWEAKS_PER_GIFT", 2) };
}

/** The link, reveal, note and takedown functions': the gift's stores, the links and notes stores and the module for a takedown. */
export function linkDepsFor(context: Context): LinkDeps {
  const deploy = context.deploy?.context;
  return {
    gifts: openStore("gifts", deploy),
    answers: openStore("answers", deploy),
    photos: photoStore(openStore("photos", deploy)),
    links: openStore("links", deploy),
    caps: openStore("caps", deploy),
    notes: openStore("notes", deploy),
    now: new Date(),
    runner: runnerFromSettings((name) => Netlify.env.get(name)),
    sampleTokens: sampleTokens(Netlify.env.get("SAMPLE_GIFT_TOKENS")),
  };
}

/** The workshop sign's: the caps (the credit pause), the queue, and whether a start could run at all. */
export function signDepsFor(context: Context): SignDeps {
  const deploy = context.deploy?.context;
  return {
    caps: openStore("caps", deploy),
    queue: listStore(openStore("queue", deploy)),
    now: new Date(),
    open: runnerFromSettings((name) => Netlify.env.get(name)) !== null && intSetting("CAP_RUNS_PER_DAY", 0) > 0,
  };
}
