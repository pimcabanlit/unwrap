// The build check (docs/architecture.md, The build check; Phase 3, task 2). It runs once the run's latest
// session is `done` and its preview is ready, and it never passes on its own error: a diff or a preview
// that can't be read fails it. Its rules are template/assets/content-rules.js, the same code the agent
// runs on its own work (tools/check-gift.mjs) and the template's loader uses, so the three can't disagree.
//
//   diff      every file the run's diff touches is gift/content.json or gift/game.js
//   preview   the session's preview answers / and /gift/content.json with 200 within 10 seconds
//   content   content.json parses, fills every slot within its rules, and names this gift
//   game      game.js is under the size cap, exports start, and has none of the forbidden patterns
//
// The preview's origin comes from the API's answer, kept only when it is the template's own (status.mts,
// safePreview), never from the request. Pure apart from the two injected calls, so the tests run it
// against a fake API and a fake preview.

import { checkContent, checkDiffFiles, checkGameSource, GAME_MAX_BYTES } from "../../template/assets/content-rules.js";
import { readCapped, type Result } from "./agent-runners.mts";

/** How long the preview may take to answer each file. */
export const PREVIEW_TIMEOUT_MS = 10_000;
/** The most of content.json the check reads; the slots' own caps keep a real one far smaller. */
export const CONTENT_MAX_BYTES = 64 * 1024;

export type RuleId = "diff" | "preview" | "content" | "game";

export type CheckOutcome = {
  passed: boolean;
  /** The rules that failed, in the order above. */
  failed: RuleId[];
  /** What failed, in plain words, for the fix request and the logs. Never the giver's answers. */
  notes: string[];
  /** content.json's palette, when the content rule passed. */
  palette: string | null;
};

export type CheckInputs = {
  giftId: string;
  photoCount: number;
  /** `https://{origin}/` of the session's preview, already checked to be the template's own. */
  preview: string;
  /** The run's diff (AgentRunners.getDiff). */
  diff: () => Promise<Result<string>>;
  /** fetch, for the preview's files. */
  fetchPreview: typeof fetch;
};

type Fetched = { ok: true; text: string } | { ok: false; why: string };

async function fetchFile(fetchPreview: typeof fetch, url: string, max: number): Promise<Fetched> {
  try {
    const res = await fetchPreview(url, { redirect: "error", signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS), headers: { accept: "*/*" } });
    if (res.status !== 200) {
      await res.body?.cancel().catch(() => undefined);
      return { ok: false, why: `answered ${res.status}` };
    }
    const text = await readCapped(res, max);
    return text === null ? { ok: false, why: `is over ${max} bytes` } : { ok: true, text };
  } catch (err) {
    return { ok: false, why: err instanceof Error && err.name === "TimeoutError" ? "didn't answer within 10 seconds" : "couldn't be reached" };
  }
}

/** Run every rule. Each one is read on its own, so one failure doesn't hide another. */
export async function runBuildCheck(inputs: CheckInputs): Promise<CheckOutcome> {
  const { giftId, photoCount, preview, fetchPreview } = inputs;
  const failed = new Set<RuleId>();
  const notes: string[] = [];
  let palette: string | null = null;

  const [diff, page, contentFile, gameFile] = await Promise.all([
    inputs.diff(),
    fetchFile(fetchPreview, preview, 256 * 1024),
    fetchFile(fetchPreview, `${preview}gift/content.json`, CONTENT_MAX_BYTES),
    fetchFile(fetchPreview, `${preview}gift/game.js`, GAME_MAX_BYTES * 2),
  ]);

  // 1. The diff touches only the two files.
  if (!diff.ok) {
    failed.add("diff");
    notes.push(diff.failure.code === "diff_too_large" ? "diff: the run's changes are far larger than two gift files" : "diff: the run's changes couldn't be read");
  } else {
    const files = checkDiffFiles(diff.value);
    if (!files.ok) {
      failed.add("diff");
      notes.push(files.outside.length
        ? `diff: only gift/content.json and gift/game.js may change; these changed too: ${files.outside.slice(0, 10).join(", ")}`
        : "diff: the run changed neither gift/content.json nor gift/game.js");
    }
  }

  // 2. The preview answers.
  if (!page.ok) {
    failed.add("preview");
    notes.push(`preview: the gift's page ${page.why}`);
  }
  if (!contentFile.ok) {
    failed.add("preview");
    notes.push(`preview: gift/content.json ${contentFile.why}`);
  }

  // 3. content.json is valid and names this gift.
  if (contentFile.ok) {
    let content: unknown;
    try {
      content = JSON.parse(contentFile.text);
    } catch {
      content = undefined;
      failed.add("content");
      notes.push("content.json: isn't valid JSON");
    }
    if (content !== undefined) {
      const checked = checkContent(content, { giftId, photoCount });
      if (checked.ok) palette = (content as { palette: string }).palette;
      else {
        failed.add("content");
        for (const f of checked.failures.slice(0, 12)) notes.push(`content.json: ${f.path} ${f.message}`);
      }
    }
  } else {
    failed.add("content");
  }

  // 4. game.js is within bounds.
  if (!gameFile.ok) {
    failed.add("game");
    notes.push(`game.js: ${gameFile.why}`);
  } else {
    const game = checkGameSource(gameFile.text);
    if (!game.ok) {
      failed.add("game");
      for (const f of game.failures.slice(0, 6)) notes.push(`game.js: ${f.message}`);
    }
  }

  const order: RuleId[] = ["diff", "preview", "content", "game"];
  return { passed: failed.size === 0, failed: order.filter((r) => failed.has(r)), notes, palette: failed.size === 0 ? palette : null };
}
