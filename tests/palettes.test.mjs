// Every palette is readable: body text on the background meets WCAG AA (4.5:1),
// and the title colour meets the large-text level (3:1) (docs/look-and-feel.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PALETTES } from "../template/assets/palettes.js";

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

for (const [name, p] of Object.entries(PALETTES)) {
  test(`${name}: text and title contrast`, () => {
    assert.ok(ratio(p.text, p.background) >= 4.5, `text ${ratio(p.text, p.background).toFixed(2)}`);
    assert.ok(ratio(p.primary, p.background) >= 3, `primary ${ratio(p.primary, p.background).toFixed(2)}`);
    // The letter swaps them: background-coloured ink on a text-coloured card.
    assert.ok(ratio(p.background, p.text) >= 4.5);
  });
}

test("noche-buena matches docs/look-and-feel.md", async () => {
  const doc = await readFile(new URL("../docs/look-and-feel.md", import.meta.url), "utf8");
  const nb = PALETTES["noche-buena"];
  for (const v of [nb.background, nb.primary, nb.accent, nb.text]) assert.ok(doc.includes(v), v);
});
