// A sheet of the app's art at a large size, for checking a drawing change by eye (src/art/art.tsx with
// src/styles/app.css). Writes one PNG; nothing is committed from it.
//
//   node scripts/art-lab.mjs <out.png>

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer as createVite } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("..", import.meta.url).pathname;
const out = process.argv[2];
if (!out) throw new Error("usage: node scripts/art-lab.mjs <out.png>");

const vite = await createVite({ root, server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const art = await vite.ssrLoadModule("/src/art/art.tsx");
await vite.close();
const css = await readFile(join(root, "src/styles/app.css"), "utf8");
const draw = (c, p = {}) => renderToStaticMarkup(h(c, p));
const kinds = ["tag", "heart", "sign", "bubble", "pin", "note", "star", "letter", "pola"];

const cell = (label, inner, style = "") => `<figure style="${style}">${inner}<figcaption>${label}</figcaption></figure>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}
  body { background: var(--night-2); padding: 24px; }
  .sheet { display: flex; flex-wrap: wrap; gap: 28px; align-items: flex-end; }
  figure { margin: 0; display: grid; gap: 8px; justify-items: center; color: #fff; font: 12px monospace; }
  .t { width: 240px; } .f { width: 140px; border-radius: 50%; background: #2F2484; overflow: hidden; }
  .tokens .token { animation: none; }
  .gift-row { display: flex; gap: 120px; padding: 40px 80px 40px 20px; background: #3A1013; }
</style></head><body>
<div class="sheet">
  ${cell("face", `<div class="f">${draw(art.TalaFace)}</div>`)}
  ${cell("face 54px", `<div class="f" style="width:54px">${draw(art.TalaFace)}</div>`)}
  ${cell("bench", `<div class="t tala-big">${draw(art.TalaAtBench, { working: false, still: true })}</div>`)}
  ${cell("queued", `<div class="t">${draw(art.TalaWaiting, { pose: "queued", place: 2 })}</div>`)}
  ${cell("resting", `<div class="t">${draw(art.TalaWaiting, { pose: "resting" })}</div>`)}
  ${cell("help", `<div class="t">${draw(art.TalaWaiting, { pose: "help" })}</div>`)}
</div>
<div class="sheet" style="margin-top:30px">
  ${[1, 3, 6, 9].map((n) => cell(`box ${n}`, `<div class="memorybox" style="width:360px">${draw(art.MemoryBox, { tokens: kinds.slice(0, n) })}</div>`)).join("")}
  ${cell("box 130px", `<div class="memorybox" style="width:130px">${draw(art.MemoryBox, { tokens: kinds })}</div>`)}
</div>
<div class="gift-row" style="margin-top:30px">
  ${draw(art.GiftBox, { paper: "banig", ribbon: "leaf", tag: { to: "For Lola Ising", from: "from Mara" } })}
  ${draw(art.GiftBox, { paper: "parol", ribbon: "gold", tag: { to: "For the barkada", from: "from Jun" }, children: h("div", { className: "pull" }) })}
  ${draw(art.GiftBox, { paper: "capiz", ribbon: "red" })}
  <div style="width:120px;height:110px">${draw(art.GiftBox, { paper: "parol", ribbon: "gold", mini: true })}</div>
</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 800 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: "load" });
await page.screenshot({ path: out, fullPage: true });
const zoom = await browser.newPage({ viewport: { width: 1500, height: 800 }, deviceScaleFactor: 2 });
await zoom.setContent(html, { waitUntil: "load" });
await zoom.locator(".gift-row").screenshot({ path: out.replace(/\.png$/, "-gifts.png") });
await browser.close();
console.log(out);
