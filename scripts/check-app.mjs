#!/usr/bin/env node
// Open every page of the app in every state in a real browser (Chromium through Playwright), at 375px and
// 1280px wide, with reduced motion off and on: Phase 4, task 4's "Done when" (docs/build-plan.md).
//
//   npm run build && node scripts/check-app.mjs [--shots <folder>] [--only <name>]
//
// It serves the built app from dist/ the way netlify.toml does (its page routes rewritten as it writes
// them: a gift's link to gift.html, the others to index.html; any other path the static 404.html; the
// same headers, CSP included), and answers every
// /api/* request from a fixture for the state being checked, so no function, Blobs store, token, run or
// credit is involved. For each page and state it checks: the state's own words are shown, there is one
// h1, no console error, page error or CSP violation, no sideways scroll, and the first Tab reaches the
// skip link, and the page carries its share card (a gift's link the gift's card, with no og:url and
// nothing of the link in its head). Exits 1 on any failure. Needs Playwright with Chromium (preinstalled in Claude Code cloud
// sessions; elsewhere `npx playwright install chromium`).

import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright isn't installed. Run `npx playwright install chromium` with playwright available.");
  process.exit(2);
}

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const dist = join(root, "dist");
const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const shots = flag("--shots") ? resolve(flag("--shots")) : null;
const only = flag("--only");
if (shots) await mkdir(shots, { recursive: true });

// ---------- The static server: dist/ as netlify.toml serves it ----------

const toml = await readFile(join(root, "netlify.toml"), "utf8");
const CSP = /Content-Security-Policy = "([^"]+)"/.exec(toml)?.[1];
if (!CSP) throw new Error("netlify.toml has no Content-Security-Policy");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg" };
// netlify.toml's rewrites, in order: "/workshop/*" matches /workshop/ and anything under it.
const PAGE_ROUTES = [...toml.matchAll(/from = "([^"]+)"\s+to = "([^"]+)"\s+status = 200/g)].map(([, from, to]) => ({
  test: new RegExp(`^${from.replace(/\*$/, "").replace(/[.+?^${}()|[\]\\]/g, "\\$&")}${from.endsWith("*") ? ".*" : ""}$`),
  to,
}));
if (!PAGE_ROUTES.some((r) => r.to === "/gift.html")) throw new Error("netlify.toml rewrites no route to gift.html");

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const headers = { "content-security-policy": CSP, "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" };
  let file = path === "/" ? "/index.html" : (PAGE_ROUTES.find((r) => r.test.test(path))?.to ?? path);
  let status = 200;
  let body;
  try {
    if (file.includes("..")) throw new Error("no");
    body = await readFile(join(dist, file));
  } catch {
    status = 404;
    file = "/404.html";
    body = await readFile(join(dist, file));
  }
  res.writeHead(status, { ...headers, "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(body);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}`;

// ---------- Fixtures: what each /api/* answers in each state ----------

const GIFT = "4c0a1b2c-3d4e-4f50-8a1b-2c3d4e5f6a7b";
const TOKEN = "Q2hyaXN0bWFzRXZlSW5UaGVCYXJyaW9Ob2NoZUJ1ZW5";
const SAMPLE_TOKEN = "U2FtcGxlR2lmdEZvckFCYXJrYWRhT2ZGcmllbmRzMjA";
if (![TOKEN, SAMPLE_TOKEN].every((t) => /^[A-Za-z0-9_-]{43}$/.test(t))) throw new Error("a fixture token isn't 43 characters");
const PREVIEW = "https://6b13d2e4f5a6b7c8d9e0f1a1--unwrap-gifts-pim.netlify.app/";
const ANSWERS = {
  recipientName: "Lola Ising", giverName: "Mara", relationship: "lola",
  insideJoke: "Every Christmas she burns the rice cake and says it's the smoky kind on purpose.",
  place: "Her kitchen in Malolos", songTitle: "Silent Night", feel: "funny", message: "Salamat, La, for every smoky rice cake.",
};
const SAMPLES = [
  { live: true, palette: "noche-buena", wrap: { paper: "banig", ribbon: "leaf" }, to: "Lola Ising", from: "Mara", preview: PREVIEW, sample: true, link: `/g/${TOKEN}` },
  { live: true, palette: "parol", wrap: { paper: "parol", ribbon: "gold" }, to: "the barkada", from: "Jun", preview: PREVIEW, sample: true, link: `/g/${SAMPLE_TOKEN}` },
];
const ok = (body) => ({ status: 200, body });
const NOTE = "Salamat, apo! I laughed so hard at the rice cake. Come home soon.";
const fail = (status, code, message) => ({ status, body: { error: { code, message } } });
const status = (over) => ok({
  state: "building", line: null, runState: "running", previewState: null, startedAt: "2026-12-05T09:30:01.000Z", preview: null,
  place: null, message: null, tweaksLeft: 0, wrapped: false, ...over,
});
const OPEN_SIGN = ok({ open: true, resting: false, inLine: 2 });
const home = { "GET /api/samples": ok({ samples: SAMPLES }), "GET /api/workshop": OPEN_SIGN };
const draft = { "GET /api/gifts/:id/draft": ok({ giftId: GIFT, state: "draft", answers: ANSWERS, photos: [] }) };
const remember = (page) => page.addInitScript((id) => localStorage.setItem("unwrap.draft", id), GIFT);
/** The giver has opened this version of the gift, so "Wrap it up" is open (TweakBench). */
const played = (page) => page.addInitScript(([id, preview]) => localStorage.setItem(`unwrap.played.${id}`, preview), [GIFT, PREVIEW]);
const READY = status({ state: "ready", runState: "done", previewState: "ready", preview: PREVIEW, tweaksLeft: 2 });

/**
 * Each case: a path, the API's answers, an optional step before the check, and the words that prove the
 * state is on screen. `failing` lists answers that are errors on purpose: the browser logs a console
 * error for each failed request, which is expected there.
 */
const CASES = [
  { name: "home-samples", path: "/", api: home, expect: ["Give a gift built", "See a gift made", "Or unwrap a finished sample", "For Lola Ising", "For the barkada", "2 gifts in line"], absent: ["Unwrap a sample", "Para kay", "made about one person", "on their phone"] },
  { name: "home-closed", path: "/", api: { "GET /api/samples": ok({ samples: [] }), "GET /api/workshop": ok({ open: false, resting: false, inLine: 0 }) }, expect: ["Opening soon", "The bench opens soon"] },
  { name: "home-one-sample", path: "/", api: { "GET /api/samples": ok({ samples: SAMPLES.slice(0, 1) }), "GET /api/workshop": ok({ open: true, resting: false, inLine: 0 }) }, expect: ["For Lola Ising", "Opening soon", "No one in line"] },
  { name: "home-resting", path: "/", api: { ...home, "GET /api/workshop": ok({ open: true, resting: true, inLine: 0 }) }, expect: ["The elves are resting"] },
  { name: "home-api-down", path: "/", api: { "GET /api/samples": fail(500, "server", "x"), "GET /api/workshop": fail(500, "server", "x") }, failing: true, expect: ["Opening soon", "A gift takes a few minutes"] },

  { name: "make-notice", path: "/make", api: {}, expect: ["Sounds good, let's start", "Head elf"], absent: ["Before we start", "building gifts tonight"] },
  { name: "make-question", path: "/make", api: {}, step: (p) => p.getByRole("button", { name: "Sounds good, let's start" }).click(), expect: ["What do you call them"] },
  { name: "make-review", path: "/make", api: draft, before: remember, expect: ["Build it, Tala!", "Lola Ising"] },
  {
    name: "make-after-wrapped", path: "/make", before: remember,
    api: { "GET /api/gifts/:id/draft": ok({ giftId: GIFT, state: "ready", answers: ANSWERS, photos: [] }), "GET /api/gifts/:id/status": status({ state: "ready", runState: "done", preview: PREVIEW, wrapped: true }) },
    expect: ["Your last gift is wrapped", "Sounds good, let's start"], absent: ["Your gift is wrapped"],
  },
  {
    name: "make-review-resting", path: "/make", before: remember, failing: true,
    api: { ...draft, "POST /api/gifts/:id/start": fail(503, "resting", "Tala's elves are resting for a bit. Your draft is saved, so try again later, or unwrap a sample gift.") },
    step: (p) => p.getByRole("button", { name: "Build it, Tala!" }).click(),
    expect: ["elves are resting", "Unwrap a sample gift meanwhile"],
  },
  {
    name: "make-review-not-ready", path: "/make", before: remember, failing: true,
    api: { ...draft, "POST /api/gifts/:id/start": fail(503, "not_ready", "Tala's bench opens very soon. Your draft is saved.") },
    step: (p) => p.getByRole("button", { name: "Build it, Tala!" }).click(),
    expect: ["bench opens very soon", "Unwrap a sample gift meanwhile"],
  },

  { name: "workshop-empty", path: "/workshop", api: {}, expect: ["No gift on the bench yet"] },
  { name: "workshop-finding", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": { hang: true } }, expect: ["finding your gift"] },
  { name: "workshop-building", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": status({ line: "Writing the oven game in gift/game.js" }) }, expect: ["Building the game, one piece at a time", "Tala's current task", "Peek at Tala's techy notes", "Play while you wait", "Catch the parols"], absent: ["gift/game.js"] },
  // The live elf (Phase 5, task 2): the stream's answers show with no poll; when it ends or fails, polling takes over.
  { name: "workshop-live", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/stream": { events: [["status", status({ line: "Painting Lola's title screen" }).body]] }, "GET /api/gifts/:id/status": { hang: true } }, expect: ["Writing the words"] },
  { name: "workshop-live-ready", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/stream": { events: [["status", status({ line: "Writing the oven game" }).body], ["status", status({ state: "ready", runState: "done", previewState: "ready", preview: PREVIEW, tweaksLeft: 2 }).body], ["end", { reason: "settled" }]] }, "GET /api/gifts/:id/status": { hang: true } }, expect: ["Wrap it up"] },
  { name: "workshop-live-ended", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/stream": { events: [["status", status({ line: "Painting Lola's title screen" }).body], ["end", { reason: "time" }]] }, "GET /api/gifts/:id/status": status({ line: "Testing the oven game by polling" }) }, expect: ["Playing it through to test every part"] },
  { name: "workshop-stream-down", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/stream": { status: 502, html: "<h1>Bad gateway</h1>" }, "GET /api/gifts/:id/status": status({ line: "Writing the oven game by polling" }) }, failing: true, expect: ["Building the game, one piece at a time"] },
  { name: "workshop-checking", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": status({ state: "checking", runState: "done", previewState: "ready" }) }, expect: ["checking the gift"] },
  { name: "workshop-queued", path: `/workshop/${GIFT}`, api: { ...home, "GET /api/gifts/:id/status": status({ state: "queued", runState: null, startedAt: null, place: 2 }) }, expect: ["Your place in line", "in line for the bench", "For Lola Ising"] },
  { name: "workshop-resting", path: `/workshop/${GIFT}`, api: { ...home, "GET /api/gifts/:id/status": status({ state: "resting", runState: null, message: "Tala's elves are resting for a bit. Your draft is saved, so try again later, or unwrap a sample gift." }) }, expect: ["The elves are resting", "For Lola Ising"] },
  { name: "workshop-needs-help", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": status({ state: "needs_help", runState: "done", message: "The gift didn't pass the workshop's check, even after one fix. Try again." }) }, expect: ["Tala needs a hand", "Try again"] },
  { name: "workshop-failed", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": status({ state: "failed", runState: "error", message: "The elf tripped while building. Try again." }) }, expect: ["Tala needs a hand"] },
  { name: "workshop-draft", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": status({ state: "draft", runState: null, message: "Your place in line ran out. Your answers are saved." }) }, expect: ["isn't on the bench"] },
  // Until the giver has played this version of the gift, "Wrap it up" stays shut (Pim, Dec 5).
  {
    name: "workshop-ready", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": READY }, expect: ["Change anything", "Play the whole gift first"],
    absent: ["The tweak bench", "Only you can see this", "Your change"],
    step: async (p) => { if (!(await p.getByRole("button", { name: /Wrap it up/ }).isDisabled())) throw new Error("Wrap it up is open before the gift was played"); },
  },
  {
    name: "workshop-play-note", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": READY },
    step: (p) => p.getByRole("button", { name: "Play the whole gift" }).click(), expect: ["Your gift opens in a new tab", "come back to this tab", "Open the gift"],
  },
  {
    name: "workshop-played", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": READY }, before: played, absent: ["Play the whole gift first"],
    step: async (p) => { if (await p.getByRole("button", { name: /Wrap it up/ }).isDisabled()) throw new Error("Wrap it up is still shut after the gift was played"); },
    expect: ["Change anything"],
  },
  {
    name: "workshop-wrap-table", path: `/workshop/${GIFT}`, api: { ...draft, "GET /api/gifts/:id/status": READY }, before: played,
    step: (p) => p.getByRole("button", { name: /Wrap it up/ }).click(), expect: ["For Lola Ising"],
  },
  { name: "workshop-wrapped", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": status({ state: "ready", runState: "done", preview: PREVIEW, wrapped: true }), "GET /api/gifts/:id/note": ok({ note: null }) }, expect: ["Your gift is wrapped", "Make another gift"], absent: ["A note back"] },
  {
    name: "workshop-wrapped-note", path: `/workshop/${GIFT}`,
    api: { "GET /api/gifts/:id/status": status({ state: "ready", runState: "done", preview: PREVIEW, wrapped: true }), "GET /api/gifts/:id/note": ok({ note: { text: NOTE, at: "2026-12-24T22:15:00.000Z" } }) },
    expect: ["Your gift is wrapped", "A note back", "I laughed so hard at the rice cake"],
  },
  { name: "workshop-taken-down", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": status({ state: "taken_down", runState: null }) }, expect: ["This gift was taken down"] },
  { name: "workshop-other-browser", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": fail(403, "not_yours", "This browser didn't make that gift.") }, failing: true, expect: ["isn't on this browser's bench"] },
  { name: "workshop-offline", path: `/workshop/${GIFT}`, api: { "GET /api/gifts/:id/status": { abort: true } }, failing: true, expect: ["can't reach the workshop"] },

  // The replay (src/pages/Replay.tsx) moves on by itself; with reduced motion it shows the whole story at once, with no skip buttons.
  { name: "replay-chat", path: "/workshop/replay", api: home, expect: ["Watch a gift being made", "what do you call them"], absent: ["A replay of a real run"] },
  { name: "replay-workshop", path: "/workshop/replay", api: home, step: (p) => skipTo(p, ["Skip to the workshop"]), expect: ["Configuring environment", "Every step of the real run"] },
  { name: "replay-trace", path: "/workshop/replay", api: home, step: (p) => skipTo(p, ["Skip to the workshop", "See entire trace"]), expect: ["Every step of the real run", "Wrapping a test copy so you can play it", "Checked and ready"] },
  { name: "replay-end", path: "/workshop/replay", api: home, step: (p) => skipTo(p, ["Skip to the workshop", "Skip to the end"]), expect: ["Checked and ready.", "asked for two small changes", "Make your own", "The real run took 99 seconds", "Deploying preview"] },

  { name: "reveal-finding", path: `/g/${TOKEN}`, api: { "POST /api/reveal": { hang: true } }, expect: ["Finding your gift"] },
  { name: "reveal-live", path: `/g/${TOKEN}`, api: { "POST /api/reveal": ok({ ...SAMPLES[0], sample: false, link: undefined }) }, expect: ["For Lola Ising", "Take this gift down"], absent: ["Para kay"] },
  { name: "reveal-sample", path: `/g/${SAMPLE_TOKEN}`, api: { "POST /api/reveal": ok(SAMPLES[1]) }, expect: ["For the barkada", "stays up for the next visitor"], absent: ["Take this gift down", "Write back"] },
  {
    name: "reveal-note", path: `/g/${TOKEN}`, api: { "POST /api/reveal": ok({ ...SAMPLES[0], sample: false }) },
    step: (p) => p.getByRole("button", { name: "Write back to Mara" }).click(), expect: ["A note for Mara", "Only Mara reads this", "0/500"],
  },
  {
    name: "reveal-note-sent", path: `/g/${TOKEN}`, api: { "POST /api/reveal": ok({ ...SAMPLES[0], sample: false }), "POST /api/reveal/note": { status: 201, body: { sent: true } } },
    step: async (p) => {
      await p.getByRole("button", { name: "Write back to Mara" }).click();
      await p.getByLabel("A note for Mara").fill(NOTE);
      await p.getByRole("button", { name: "Send", exact: true }).click();
    },
    expect: ["Sent. Mara will see it", "Write it again", "Take this gift down"],
  },
  {
    name: "reveal-note-refused", path: `/g/${TOKEN}`, api: { "POST /api/reveal": ok({ ...SAMPLES[0], sample: false }), "POST /api/reveal/note": fail(400, "unkind", "Let's keep this one kind.") },
    step: async (p) => {
      await p.getByRole("button", { name: "Write back to Mara" }).click();
      await p.getByLabel("A note for Mara").fill(NOTE);
      await p.getByRole("button", { name: "Send", exact: true }).click();
    },
    failing: true, expect: ["Let's keep this one kind.", "A note for Mara"],
  },
  {
    name: "reveal-confirm", path: `/g/${TOKEN}`, api: { "POST /api/reveal": ok({ ...SAMPLES[0], sample: false }) },
    step: (p) => p.getByRole("button", { name: "Take this gift down" }).click(), expect: ["Take this gift down?", "Keep it"],
  },
  {
    name: "reveal-taken-down", path: `/g/${TOKEN}`, api: { "POST /api/reveal": ok({ ...SAMPLES[0], sample: false }), "POST /api/reveal/takedown": ok({ takenDown: true }) },
    step: async (p) => {
      await p.getByRole("button", { name: "Take this gift down" }).click();
      await p.getByRole("button", { name: "Take it down", exact: true }).click();
    },
    expect: ["This gift was taken down."],
  },
  { name: "reveal-gone", path: `/g/${TOKEN}`, api: { "POST /api/reveal": { status: 404, body: { live: false, message: "This gift isn't here any more." } } }, failing: true, expect: ["This gift isn't here any more."] },
  { name: "reveal-trouble", path: `/g/${TOKEN}`, api: { "POST /api/reveal": fail(500, "server", "Something went wrong in the workshop. Try again.") }, failing: true, expect: ["Something went wrong", "Try again"] },

  { name: "not-found-app", path: "/workshop/not-a-gift", api: {}, expect: ["This street isn't in the barrio"] },
  { name: "not-found-static", path: "/nowhere", api: {}, failing: true, skipLink: false, expect: ["Back to the plaza"] },
];

// ---------- The checks ----------

/** Clicks each replay skip button that is there; with reduced motion there are none. */
async function skipTo(page, names) {
  for (const name of names) {
    const button = page.getByRole("button", { name });
    if (await button.count()) await button.click();
  }
}

const VIEWPORTS = [{ name: "375", width: 375, height: 812 }, { name: "1280", width: 1280, height: 800 }];
const MOTIONS = ["no-preference", "reduce"];
const results = [];

function routeKey(method, pathname) {
  return `${method} ${pathname.replace(/\/api\/gifts\/[^/]+\//, "/api/gifts/:id/")}`;
}

async function check(browser, c, vp, motion) {
  const name = `${c.name} ${vp.name} ${motion === "reduce" ? "still" : "moving"}`;
  const problems = [];
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, reducedMotion: motion, hasTouch: vp.width < 500 });
  const page = await context.newPage();
  const log = [];
  page.on("console", (m) => m.type() === "error" && log.push(m.text()));
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  await page.addInitScript(() => addEventListener("securitypolicyviolation", (e) => ((globalThis.__csp ||= []).push(`${e.violatedDirective} ${e.blockedURI}`))));
  if (c.before) await c.before(page);
  const unanswered = new Set();
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const key = routeKey(req.method(), new URL(req.url()).pathname);
    // The making page opens the stream first (Phase 5, task 2). A case that doesn't script it gets a 204,
    // which ends an EventSource quietly, so the page polls as it would with no server.
    const answer = c.api[key] ?? (key === "GET /api/gifts/:id/stream" ? { status: 204 } : undefined);
    if (!answer) {
      unanswered.add(key);
      return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "not_found", message: "No fixture" } }) });
    }
    if (answer.hang) return; // never answered: the page's loading state
    if (answer.abort) return route.abort("internetdisconnected");
    if (answer.status === 204) return route.fulfill({ status: 204, body: "" });
    if (answer.events) {
      const body = answer.events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join("");
      return route.fulfill({ status: 200, contentType: "text/event-stream", headers: { "cache-control": "no-store" }, body });
    }
    if (answer.html) return route.fulfill({ status: answer.status, contentType: "text/html", body: answer.html });
    return route.fulfill({ status: answer.status, contentType: "application/json", body: JSON.stringify(answer.body) });
  });
  // The gift's preview is another site: the reveal goes there once the lid pops; never followed here.
  await page.route(/unwrap-gifts-pim\.netlify\.app/, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>gift</title>" }));

  try {
    await page.goto(`${base}${c.path}`, { waitUntil: "load" });
    if (c.skipLink !== false) {
      await page.locator("a.skip").waitFor({ state: "attached", timeout: 5000 });
      await page.keyboard.press("Tab");
      const first = await page.evaluate(() => (document.activeElement?.textContent ?? "").trim());
      if (first !== "Skip to the page") problems.push(`first Tab reached "${first.slice(0, 40)}", not the skip link`);
      // Leave nothing focused, so the screenshot shows the page as it opens.
      await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    }
    if (c.step) await c.step(page);
    for (const words of c.expect) {
      try {
        await page.getByText(words, { exact: false }).first().waitFor({ state: "visible", timeout: 5000 });
      } catch {
        problems.push(`not shown: "${words}"`);
      }
    }
    for (const words of c.absent ?? []) {
      if (await page.getByText(words, { exact: false }).filter({ visible: true }).count()) problems.push(`shown but shouldn't be: "${words}"`);
    }
    await page.waitForTimeout(motion === "reduce" ? 150 : 600);
    const card = await page.evaluate(() => ({
      image: document.querySelector('meta[property="og:image"]')?.getAttribute("content") ?? "",
      url: document.querySelector('meta[property="og:url"]'),
      twitter: document.querySelector('meta[name="twitter:card"]')?.getAttribute("content") ?? "",
      head: document.head.innerHTML,
    }));
    const pathname = new URL(c.path, base).pathname;
    const served = pathname === "/" ? "/index.html" : PAGE_ROUTES.find((r) => r.test.test(pathname))?.to;
    const gift = served === "/gift.html";
    if (served && !card.image.endsWith(gift ? "/share/gift.jpg" : "/share/home.jpg")) problems.push(`share card: og:image is "${card.image}"`);
    if (served && card.twitter !== "summary_large_image") problems.push("share card: no summary_large_image");
    if (gift && card.url) problems.push("share card: a gift's page has an og:url");
    if (gift && card.head.includes(c.path.slice(3))) problems.push("share card: the link's token is in the head");
    const h1 = await page.locator("h1").count();
    if (h1 !== 1) problems.push(`${h1} h1 elements (one expected)`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 1) problems.push(`scrolls sideways by ${wide}px`);
    const csp = await page.evaluate(() => globalThis.__csp ?? []);
    for (const v of csp) problems.push(`CSP blocked: ${v}`);
    for (const e of log) if (!(c.failing && /Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(e))) problems.push(`console error: ${e}`);
    for (const k of unanswered) if (!c.failing) problems.push(`unanswered API call: ${k}`);
    if (shots) await page.screenshot({ path: join(shots, `${c.name}-${vp.name}${motion === "reduce" ? "-still" : ""}.png`), fullPage: true });
  } catch (err) {
    problems.push(`could not check: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`);
  } finally {
    await context.close();
  }
  results.push({ name, problems });
  console.log(`${problems.length ? "FAIL" : "ok  "} ${name}${problems.length ? `\n     - ${problems.join("\n     - ")}` : ""}`);
}

const browser = await chromium.launch();
try {
  for (const c of CASES.filter((x) => !only || x.name.startsWith(only))) {
    for (const vp of VIEWPORTS) for (const motion of MOTIONS) await check(browser, c, vp, motion);
  }
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => r.problems.length);
console.log(`\n${results.length - failed.length} of ${results.length} pass${shots ? `; screenshots in ${shots}` : ""}`);
process.exit(failed.length ? 1 : 0);
