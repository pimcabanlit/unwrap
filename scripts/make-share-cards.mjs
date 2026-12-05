// The share cards (docs/build-plan.md, Phase 5, task 3): the 1200 by 630 pictures a chat shows when an
// Unwrap link is pasted. Drawn from the app's own art and styles (src/art/art.tsx, src/styles/app.css)
// and the self-hosted fonts, with no name, photo, memory or gift title on them, and saved as JPEG to
// public/share/. Run after `npm run build` (it uses dist/ for the styles and fonts), then commit the files:
//
//   npm run build && node scripts/make-share-cards.mjs
//
// The cards are static files. No function reads a link to choose one, so a token never reaches a
// function's URL or a log.

import { createServer } from "node:http";
import { readdir, readFile, mkdir, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer as createVite } from "vite";
import { createRequire } from "node:module";

// Playwright as scripts/check-app.mjs loads it: preinstalled in cloud sessions, not a dependency.
const { chromium } = createRequire(import.meta.url)("playwright");

const root = new URL("..", import.meta.url).pathname;
const dist = join(root, "dist");
const out = join(root, "public", "share");
const css = (await readdir(join(dist, "assets"))).find((f) => f.endsWith(".css"));
if (!css) throw new Error("no built CSS in dist/assets: run npm run build first");

// The art as the app draws it, rendered once to markup.
const vite = await createVite({ root, server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const art = await vite.ssrLoadModule("/src/art/art.tsx");
await vite.close();
const draw = (component, props = {}) => renderToStaticMarkup(createElement(component, props));

const page = (inner) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link rel="stylesheet" href="/assets/${css}">
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  .card { position: relative; width: 1200px; height: 630px; overflow: hidden;
    background: radial-gradient(ellipse at 70% 35%, #2C1E78 0%, var(--night-2) 45%, var(--night) 100%); }
  .card .stars { position: absolute; inset: 0; background-image:
    radial-gradient(2px 2px at 80px 90px, #FFF5E6, transparent), radial-gradient(2px 2px at 300px 40px, #FFF5E6, transparent),
    radial-gradient(3px 3px at 520px 120px, #FFC83D, transparent), radial-gradient(2px 2px at 1050px 70px, #FFF5E6, transparent),
    radial-gradient(2px 2px at 920px 180px, #FFF5E6, transparent), radial-gradient(3px 3px at 1140px 260px, #FFC83D, transparent),
    radial-gradient(2px 2px at 640px 60px, #FFF5E6, transparent), radial-gradient(2px 2px at 220px 210px, #FFC83D, transparent); }
  .card .bulbs { position: absolute; top: 0; left: 0; right: 0; background: transparent; }
  .card .words { position: absolute; left: 72px; top: 150px; width: 600px; }
  .card .brand { display: flex; align-items: center; gap: 12px; font: 400 40px/1 var(--display); color: var(--gold); }
  .card .brand svg { width: 52px; height: 52px; }
  .card h1 { margin: 28px 0 0; font: 400 84px/1 var(--display); color: var(--ink); }
  .card h1 span { color: var(--gold); }
  .card.home .words { top: 120px; }
  .card.home h1 { font-size: 70px; } /* three lines: "for someone you love" (Pim, Dec 5) */
  .card p { margin: 22px 0 0; font: 700 32px/1.3 var(--body); color: var(--ink); opacity: .92; }
  .card .gift { position: absolute; right: 120px; top: 170px; transform: scale(1.35); transform-origin: top right; }
  .card .parol { position: absolute; right: 70px; top: 40px; width: 110px; }
  .card .parol.small { right: 430px; top: 70px; width: 70px; }
  .card .ground { position: absolute; left: 0; right: 0; bottom: 0; height: 56px; background: #0B0726; }
  .card .ground::after { content: ""; position: absolute; left: 0; right: 0; top: 24px; height: 4px; opacity: .5;
    background: repeating-linear-gradient(90deg, var(--gold) 0 40px, transparent 40px 80px); }
</style></head><body>${inner}</body></html>`;

const CARDS = {
  // Every gift link: no name, no photo, no memory, the same card for every gift.
  gift: `<div class="card"><div class="stars"></div>${draw(art.Bulbs, { count: 24 })}
    <div class="parol">${draw(art.Parol, { c1: "#FF4D8D", c2: "#FFC83D" })}</div>
    <div class="parol small">${draw(art.Parol, { c1: "#1FC8B0", c2: "#FFC83D" })}</div>
    <div class="words"><div class="brand">${draw(art.LogoMark)}Unwrap</div>
      <h1>A gift <span>for you</span></h1><p>Pull the ribbon to open it.</p></div>
    <div class="gift">${draw(art.GiftBox, { paper: "parol", ribbon: "gold" })}</div><div class="ground"></div></div>`,
  // The home page.
  home: `<div class="card home"><div class="stars"></div>${draw(art.Bulbs, { count: 24 })}
    <div class="parol">${draw(art.Parol, { c1: "#FFC83D", c2: "#FF4D8D" })}</div>
    <div class="parol small">${draw(art.Parol, { c1: "#1FC8B0", c2: "#FFC83D" })}</div>
    <div class="words"><div class="brand">${draw(art.LogoMark)}Unwrap</div>
      <h1>Give a gift built <span>for someone<br>you love</span></h1><p>A tiny game about one person, made while you watch.</p></div>
    <div class="gift">${draw(art.GiftBox, { paper: "banig", ribbon: "leaf" })}</div><div class="ground"></div></div>`,
};

const TYPES = { ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".html": "text/html" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const card = /^\/__card\/(\w+)$/.exec(path)?.[1];
  if (card && CARDS[card]) {
    res.writeHead(200, { "content-type": "text/html" });
    return res.end(page(CARDS[card]));
  }
  try {
    if (path.includes("..")) throw new Error("no");
    const body = await readFile(join(dist, path));
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}`;

await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  for (const name of Object.keys(CARDS)) {
    await tab.goto(`${base}/__card/${name}`, { waitUntil: "load" });
    await tab.evaluate(() => document.fonts.ready);
    const file = join(out, `${name}.jpg`);
    await tab.screenshot({ path: file, type: "jpeg", quality: 84 });
    const { size } = await stat(file);
    if (size > 300_000) throw new Error(`${name}.jpg is ${size} bytes; chats want under 300 KB`);
    console.log(`public/share/${name}.jpg  1200x630  ${Math.round(size / 1024)} KB`);
  }
} finally {
  await browser.close();
  server.close();
}
