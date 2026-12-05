// The template's rules (template/assets/content-rules.js) against the contract in
// docs/data-dictionary.md and against the template's own files and samples.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  checkContent, checkGameSource, checkDiffFiles, TEXT_SLOTS, GAME_SLOTS, CAPTION, GAME_MAX_BYTES, EDITABLE_FILES,
} from "../template/assets/content-rules.js";
import { PALETTE_NAMES } from "../template/assets/palettes.js";

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");
const lola = async () => JSON.parse(await read("template-samples/lola-rice-cake/content.json"));
const LOLA_ID = "3f0c8a2e-5b7d-4c1a-9e6f-2d4b8a7c1e90";
const paths = (r) => r.failures.map((f) => f.path);

test("the starter gift and the Lola sample pass", async () => {
  assert.deepEqual(checkContent(JSON.parse(await read("template/gift/content.json")), { photoCount: 0 }).failures, []);
  assert.deepEqual(checkContent(await lola(), { giftId: LOLA_ID, photoCount: 1 }).failures, []);
  for (const f of ["template/gift/game.js", "template-samples/lola-rice-cake/game.js", "template-samples/test-hostile-content/game.js"]) {
    assert.deepEqual(checkGameSource(await read(f)).failures, [], f);
  }
});

test("the data dictionary's worked example is the Lola sample", async () => {
  const doc = await read("docs/data-dictionary.md");
  const block = doc.split("**What the agent writes**")[1].match(/```json\n([^]*?)```/)[1];
  assert.deepEqual(JSON.parse(block), await lola());
});

test("the data dictionary lists the same slots, limits and palettes", async () => {
  const doc = await read("docs/data-dictionary.md");
  const section = doc.split("### `gift/content.json`")[1].split("### `gift/game.js`")[0];
  const row = (slot) => section.split("\n").find((l) => l.startsWith(`| \`${slot}\` |`));
  for (const [slot, { min, max }] of Object.entries(TEXT_SLOTS)) {
    assert.match(row(slot), new RegExp(`${min} to ${max} characters`), slot);
  }
  for (const [slot, { min, max }] of Object.entries(GAME_SLOTS)) {
    assert.match(row(`game.${slot}`), new RegExp(`${min} to ${max} characters`), slot);
  }
  assert.match(row("captions"), new RegExp(`${CAPTION.min} to ${CAPTION.max} characters`));
  for (const name of PALETTE_NAMES) assert.match(row("palette"), new RegExp(`\`${name}\``), name);
  assert.match(doc, new RegExp(`at most ${GAME_MAX_BYTES / 1024} KB`));
});

test("a wrong gift ID, a missing slot and an extra key fail", async () => {
  const c = await lola();
  assert.deepEqual(paths(checkContent(c, { giftId: "00000000-0000-4000-8000-000000000000" })), ["giftId"]);
  delete c.song;
  c.extra = "x";
  assert.deepEqual(paths(checkContent(c)).sort(), ["extra", "song"]);
  assert.deepEqual(paths(checkContent({ ...(await lola()), giftId: "../../etc" })), ["giftId"]);
  assert.deepEqual(paths(checkContent({ ...(await lola()), version: 2 })), ["version"]);
  assert.equal(checkContent([]).ok, false);
  assert.equal(checkContent(null).ok, false);
});

test("lengths count characters, not bytes, at the limits", async () => {
  const c = await lola();
  c.recipient = "ñ".repeat(40);
  assert.equal(checkContent(c).ok, true);
  c.recipient = "🎁".repeat(40);
  assert.equal(checkContent(c).ok, true);
  c.recipient = "a".repeat(41);
  assert.deepEqual(paths(checkContent(c)), ["recipient"]);
  c.recipient = "";
  assert.deepEqual(paths(checkContent(c)), ["recipient"]);
  c.recipient = " Lola ";
  assert.deepEqual(paths(checkContent(c)), ["recipient"]);
});

test("captions must match the photo count", async () => {
  const c = await lola();
  assert.deepEqual(paths(checkContent(c, { photoCount: 0 })), ["captions"]);
  c.captions = ["a", "b", "c", "d"];
  assert.ok(paths(checkContent(c)).includes("captions"));
  c.captions = [""];
  assert.deepEqual(paths(checkContent(c, { photoCount: 1 })), ["captions[0]"]);
});

test("HTML, URLs, Markdown and control characters are refused", async () => {
  for (const bad of ["<b>hi</b>", "see https://x.y", "www.example.com", "[a](b)", "**hey**", "tab\there", "line\nbreak"]) {
    const c = await lola();
    c.subtitle = bad;
    assert.deepEqual(paths(checkContent(c)), ["subtitle"], bad);
  }
  const c = await lola();
  c.message = "Line one\nLine two <3";
  assert.equal(checkContent(c).ok, true, "line breaks and a heart are fine in the message");
});

test("palette and game slots", async () => {
  const c = await lola();
  c.palette = "neon";
  c.game = { title: "x", howToPlay: "y" };
  assert.deepEqual(paths(checkContent(c)).sort(), ["game.winText", "palette"]);
});

test("game.js: size, export and every forbidden pattern", () => {
  const ok = "export function start(stage, api) { return () => {}; }";
  assert.equal(checkGameSource(ok).ok, true);
  assert.equal(checkGameSource("export const start = (s, a) => {};").ok, true);
  assert.deepEqual(checkGameSource("function start() {}").failures.map((f) => f.rule), ["export"]);
  assert.deepEqual(checkGameSource(`${ok}//${"x".repeat(GAME_MAX_BYTES)}`).failures.map((f) => f.rule), ["size"]);
  const cases = {
    markup: "el.innerHTML = s", document: "document.body", window: "window.top", eval: "eval('1')",
    import: "import('./x.js')", network: "fetch('/x')", storage: "localStorage.x = 1",
    navigation: "location.href = 'x'", dialogs: "alert('x')", messaging: "parent.postMessage(1)",
    workers: "new Worker('x')", navigator: "navigator.vibrate(1)", sound: "new AudioContext()",
  };
  for (const [rule, line] of Object.entries(cases)) {
    assert.ok(checkGameSource(`${ok}\n${line};`).failures.some((f) => f.rule === rule), rule);
  }
  assert.ok(checkGameSource(`import x from "y";\n${ok}`).failures.some((f) => f.rule === "import"));
  assert.ok(checkGameSource(`${ok}\nnew Function("x")`).failures.some((f) => f.rule === "eval"));
  // Not false alarms: words that merely contain a forbidden one.
  assert.equal(checkGameSource(`${ok}\nconst windowWidth = 1; ctx.open = 2; const reopen = 3; x.opener; const documented = 1;`).ok, true);
  assert.equal(checkGameSource(undefined).ok, false);
});

test("the diff check allows only the two editable files", () => {
  const edit = (f) => `diff --git a/${f} b/${f}\nindex 1..2 100644\n--- a/${f}\n+++ b/${f}\n@@ -1 +1 @@\n-a\n+b\n`;
  assert.deepEqual(checkDiffFiles(edit("gift/content.json") + edit("gift/game.js")), { ok: true, files: [...EDITABLE_FILES], outside: [] });
  assert.deepEqual(checkDiffFiles(edit("gift/game.js") + edit("_headers")).outside, ["_headers"]);
  const created = "diff --git a/gift/extra.js b/gift/extra.js\nnew file mode 100644\n--- /dev/null\n+++ b/gift/extra.js\n";
  assert.deepEqual(checkDiffFiles(created).outside, ["gift/extra.js"]);
  const renamed = "diff --git a/index.html b/gift/game.js\nrename from index.html\nrename to gift/game.js\n";
  assert.equal(checkDiffFiles(renamed).ok, false, "a rename fails whatever its names");
  assert.ok(checkDiffFiles(renamed).outside.includes("index.html"));
  assert.equal(checkDiffFiles("").ok, false, "an empty diff is not a pass");
  // Git leaves a name with spaces unquoted, and a binary file has no ---/+++ lines.
  const spaced = "diff --git a/gift/game.js b/gift/game.js c.js b/gift/game.js b/gift/game.js c.js\nnew file mode 100644\nBinary files /dev/null and b/gift/game.js b/gift/game.js c.js differ\n";
  assert.equal(checkDiffFiles(spaced).ok, false, "a name that only starts like an editable file");
  const binary = "diff --git a/gift/game.js b/gift/game.js\nindex 1..2 100644\nGIT binary patch\nliteral 3\n";
  assert.equal(checkDiffFiles(binary).ok, false, "a binary patch, even to an editable file");
  const quoted = 'diff --git "a/gift/game.js" "b/gift/game.js"\n';
  assert.equal(checkDiffFiles(quoted).ok, false, "a header that isn't exactly a/X b/X");
});
