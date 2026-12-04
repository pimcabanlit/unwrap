// The rules for the two files an agent run may write: gift/content.json and
// gift/game.js. One copy, used by the template's loader, by tools/check-gift.mjs
// (which the agent runs on its own work) and by Unwrap's build check, so the
// three can't disagree. docs/data-dictionary.md, "The template's editable files",
// is the contract; tests/content-rules.test.mjs holds this file to it.
//
// Pure: no DOM, network, clock or randomness, so it runs in a browser and in Node.

import { PALETTE_NAMES } from "./palettes.js";

export const CONTENT_VERSION = 1;
export const MAX_PHOTOS = 3;
export const GAME_MAX_BYTES = 40 * 1024;
export const EDITABLE_FILES = Object.freeze(["gift/content.json", "gift/game.js"]);

// Length limits in characters (Unicode code points), after trimming.
export const TEXT_SLOTS = Object.freeze({
  recipient: { min: 1, max: 40 },
  from: { min: 1, max: 40 },
  title: { min: 1, max: 60 },
  subtitle: { min: 0, max: 100 },
  message: { min: 1, max: 600, lines: true },
  song: { min: 0, max: 80 },
});
export const GAME_SLOTS = Object.freeze({
  title: { min: 1, max: 40 },
  howToPlay: { min: 1, max: 160 },
  winText: { min: 1, max: 120 },
});
export const CAPTION = Object.freeze({ min: 1, max: 80 });

const TOP_KEYS = ["version", "giftId", ...Object.keys(TEXT_SLOTS), "captions", "palette", "game"];
const GIFT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// "No HTML, Markdown or URLs in any string": the loader shows every string as
// plain text anyway; these catch an agent that tried to format one.
const MARKUP = [
  { re: /<\s*\/?\s*[a-z!][^>]*>/i, why: "looks like HTML" },
  { re: /\b(?:https?:\/\/|www\.)\S/i, why: "contains a URL" },
  { re: /\[[^\]]*\]\([^)]*\)/, why: "contains a Markdown link" },
  { re: /(\*\*|__)\S[^]*?\S?\1/, why: "contains Markdown emphasis" },
  { re: /(?:^|\n)\s*#{1,6}\s/, why: "contains a Markdown heading" },
];
// Control characters, except a line break where a slot allows lines.
const CONTROL = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u2028\u2029]/;
const CONTROL_NO_LINES = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/;

export const codePoints = (s) => [...s].length;

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

function checkText(path, value, { min, max, lines = false }, fail) {
  if (typeof value !== "string") return fail(path, "must be text");
  const trimmed = value.trim();
  if (trimmed !== value) fail(path, "has spaces or line breaks at the start or end");
  const n = codePoints(trimmed);
  if (n < min) return fail(path, min === 1 ? "is empty" : `is shorter than ${min} characters`);
  if (n > max) fail(path, `is ${n} characters; the most is ${max}`);
  if ((lines ? CONTROL : CONTROL_NO_LINES).test(value)) {
    fail(path, lines ? "contains a control character" : "contains a line break or control character");
  }
  for (const { re, why } of MARKUP) if (re.test(value)) fail(path, why);
}

/**
 * Check a parsed content.json against the slot rules.
 * @param {unknown} content the parsed JSON
 * @param {{ giftId?: string, photoCount?: number }} [expect] what this gift must say:
 *   the gift's ID, and how many photos it has (captions must match it)
 * @returns {{ ok: boolean, failures: { path: string, message: string }[] }}
 */
export function checkContent(content, expect = {}) {
  const failures = [];
  const fail = (path, message) => {
    failures.push({ path, message });
  };
  if (!isPlainObject(content)) {
    fail("(file)", "must be one JSON object");
    return { ok: false, failures };
  }
  for (const key of Object.keys(content)) {
    if (!TOP_KEYS.includes(key)) fail(key, "is not a slot; remove it");
  }
  for (const key of TOP_KEYS) {
    if (!(key in content)) fail(key, "is missing");
  }

  if ("version" in content && content.version !== CONTENT_VERSION) {
    fail("version", `must be ${CONTENT_VERSION}`);
  }
  if ("giftId" in content) {
    if (typeof content.giftId !== "string" || !GIFT_ID.test(content.giftId)) {
      fail("giftId", "must be the gift's ID, a lowercase UUID");
    } else if (expect.giftId !== undefined && content.giftId !== expect.giftId) {
      fail("giftId", "is not this gift's ID");
    }
  }
  for (const [key, rule] of Object.entries(TEXT_SLOTS)) {
    if (key in content) checkText(key, content[key], rule, fail);
  }
  if ("captions" in content) {
    const { captions } = content;
    if (!Array.isArray(captions)) {
      fail("captions", "must be a list");
    } else {
      if (captions.length > MAX_PHOTOS) fail("captions", `has ${captions.length} captions; the most is ${MAX_PHOTOS}`);
      if (expect.photoCount !== undefined && captions.length !== expect.photoCount) {
        fail("captions", `has ${captions.length} captions for ${expect.photoCount} photos; write one per photo`);
      }
      captions.forEach((c, i) => checkText(`captions[${i}]`, c, CAPTION, fail));
    }
  }
  if ("palette" in content && !PALETTE_NAMES.includes(content.palette)) {
    fail("palette", `must be one of ${PALETTE_NAMES.join(", ")}`);
  }
  if ("game" in content) {
    const { game } = content;
    if (!isPlainObject(game)) {
      fail("game", "must be an object with title, howToPlay and winText");
    } else {
      for (const key of Object.keys(game)) {
        if (!(key in GAME_SLOTS)) fail(`game.${key}`, "is not a slot; remove it");
      }
      for (const [key, rule] of Object.entries(GAME_SLOTS)) {
        if (!(key in game)) fail(`game.${key}`, "is missing");
        else checkText(`game.${key}`, game[key], rule, fail);
      }
    }
  }
  return { ok: failures.length === 0, failures };
}

// What gift/game.js must not contain. The content security policy blocks most of
// these anyway; this says why earlier and in plain words. Matched on the source
// text, comments included, so the prompt tells the agent to avoid the words.
export const GAME_FORBIDDEN = Object.freeze([
  { id: "markup", re: /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/, why: "writes HTML" },
  { id: "document", re: /\bdocument\b/, why: "reaches the page outside the canvas (use stage and api only)" },
  { id: "window", re: /\b(?:window|globalThis)\b/, why: "reaches the page outside the canvas (use stage and api only)" },
  { id: "eval", re: /\beval\s*\(|\bFunction\s*\(/, why: "runs text as code" },
  { id: "import", re: /\bimport\s*\(|^\s*import[\s{*"']/m, why: "loads other code" },
  {
    id: "network",
    re: /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection)\b/,
    why: "uses the network",
  },
  {
    id: "storage",
    re: /\b(?:localStorage|sessionStorage|indexedDB|cookieStore|caches)\b|\bcookie\b/,
    why: "stores data",
  },
  { id: "navigation", re: /\blocation\s*(?:\.\s*(?:href|assign|replace|reload)\b|=[^=])|(?:^|[^.\w$])open\s*\(/, why: "navigates or opens windows" },
  { id: "dialogs", re: /(?:^|[^.\w$])(?:alert|confirm|prompt)\s*\(/, why: "opens a dialog" },
  { id: "messaging", re: /\bpostMessage\b|\bBroadcastChannel\b/, why: "sends messages out of the gift" },
  { id: "workers", re: /\b(?:Worker|SharedWorker|importScripts|serviceWorker)\b/, why: "starts other code" },
  { id: "navigator", re: /\bnavigator\b/, why: "reads or uses the device" },
  { id: "sound", re: /\b(?:AudioContext|webkitAudioContext|speechSynthesis)\b|\bnew\s+Audio\b/, why: "plays sound (gifts are silent)" },
]);

const EXPORTS_START = /\bexport\s+(?:async\s+)?function\s+start\s*\(|\bexport\s+(?:const|let)\s+start\s*=|\bexport\s*\{[^}]*\bstart\b[^}]*\}/;

/**
 * Check gift/game.js's source text.
 * @param {string} source
 * @returns {{ ok: boolean, bytes: number, failures: { rule: string, message: string }[] }}
 */
export function checkGameSource(source) {
  const failures = [];
  if (typeof source !== "string") {
    return { ok: false, bytes: 0, failures: [{ rule: "file", message: "game.js is missing" }] };
  }
  const bytes = new TextEncoder().encode(source).length;
  if (bytes > GAME_MAX_BYTES) {
    failures.push({ rule: "size", message: `is ${bytes} bytes; the most is ${GAME_MAX_BYTES}` });
  }
  if (!EXPORTS_START.test(source)) {
    failures.push({ rule: "export", message: "must export a function named start(stage, api)" });
  }
  for (const { id, re, why } of GAME_FORBIDDEN) {
    const m = source.match(re);
    if (m) {
      const line = source.slice(0, m.index).split("\n").length;
      failures.push({ rule: id, message: `line ${line}: "${m[0].trim()}" ${why}` });
    }
  }
  return { ok: failures.length === 0, bytes, failures };
}

/**
 * The build check's first rule: every file a run's unified diff touches is one of
 * the two editable files. It fails closed: each `diff --git` line must be exactly
 * `diff --git a/X b/X` for an editable X, and a binary patch, a rename or a copy
 * fails whatever its names, since git leaves names with spaces unquoted and a
 * binary file has no `---`/`+++` lines to read them from. The `---`, `+++`,
 * rename and copy names are read too, so a file named anywhere is listed.
 * @param {string} diff a unified diff (GET /agent_runners/{id}/diff)
 * @returns {{ ok: boolean, files: string[], outside: string[] }}
 */
export function checkDiffFiles(diff) {
  const files = new Set();
  const outside = new Set();
  const headers = new Set(EDITABLE_FILES.map((f) => `diff --git a/${f} b/${f}`));
  const strip = (p) => p.replace(/^"|"$/g, "").replace(/^[ab]\//, "");
  const note = (name) => (EDITABLE_FILES.includes(name) ? files.add(name) : outside.add(name));
  for (const line of String(diff).split("\n")) {
    let m;
    if (line.startsWith("diff --git ")) {
      const same = line.match(/^diff --git a\/(\S+) b\/(\S+)$/);
      if (headers.has(line)) files.add(same[1]);
      else if (same && same[1] === same[2]) outside.add(same[1]);
      else outside.add(line.slice("diff --git ".length));
    } else if ((m = line.match(/^(?:---|\+\+\+) (.+?)(?:\t.*)?$/))) {
      if (m[1] !== "/dev/null") note(strip(m[1]));
    } else if ((m = line.match(/^(?:rename|copy) (?:from|to) (.+)$/))) {
      outside.add(m[1]);
    } else if (/^(?:Binary files .* differ|GIT binary patch)$/.test(line)) {
      outside.add(line);
    }
  }
  const list = [...new Set([...files, ...outside])].sort();
  return { ok: outside.size === 0 && files.size > 0, files: list, outside: [...outside].sort() };
}
