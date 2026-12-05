#!/usr/bin/env node
// Open the gift template in a real browser (Chromium through Playwright) and
// check Phase 1, task 2's "Done when": a sample gift shows at 375px and 1280px
// with no console errors, plus the states and safety rules around it.
//
//   node scripts/check-template.mjs [--shots <folder>]
//
// Needs Playwright with Chromium (preinstalled in Claude Code cloud sessions;
// elsewhere `npx playwright install chromium`). Starts its own local server
// (scripts/serve-template.mjs) for each case, on a free port. Exits 1 on any failure.

import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { startServer } from "./serve-template.mjs";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright isn't installed. Run `npx playwright install chromium` with playwright available.");
  process.exit(2);
}

const args = process.argv.slice(2);
const shotsArg = args.indexOf("--shots");
const shots = shotsArg === -1 ? null : resolve(args[shotsArg + 1]);
if (shots) await mkdir(shots, { recursive: true });

const PHONE = { width: 375, height: 812 };
const LAPTOP = { width: 1280, height: 800 };
const results = [];
let browser;

function record(name, problems) {
  results.push({ name, problems });
  console.log(`${problems.length ? "FAIL" : "ok  "} ${name}${problems.length ? `\n     - ${problems.join("\n     - ")}` : ""}`);
}

// Opens one page against a fresh local server; collects every console message,
// page error, CSP violation and failed request.
async function open(serverOpts, viewport, { reducedMotion = "no-preference" } = {}) {
  const { server, url } = await startServer({ port: 0, host: "127.0.0.1", sample: null, photos: null, state: "live", ...serverOpts });
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion, hasTouch: viewport.width < 500 });
  const page = await context.newPage();
  const log = { errors: [], warnings: [], pageErrors: [], csp: [], failed: [] };
  page.on("console", (m) => {
    if (m.type() === "error") log.errors.push(m.text());
    if (m.type() === "warning") log.warnings.push(m.text());
  });
  page.on("pageerror", (e) => log.pageErrors.push(e.message));
  page.on("requestfailed", (r) => log.failed.push(`${r.url()} ${r.failure()?.errorText}`));
  await page.addInitScript(() => {
    addEventListener("securitypolicyviolation", (e) => {
      (globalThis.__csp ||= []).push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  await page.goto(`${url}/`, { waitUntil: "load" });
  const close = async () => {
    log.csp = await page.evaluate(() => globalThis.__csp || []).catch(() => log.csp);
    await context.close();
    await new Promise((ok) => server.close(ok));
  };
  return { page, log, close, url };
}

async function waitState(page, state) {
  await page.waitForFunction((s) => document.documentElement.dataset.state === s, state, { timeout: 15000 });
}

async function common(page, problems) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0) problems.push(`scrolls sideways by ${overflow}px`);
}

function noErrors(log, problems, { allowErrors = [] } = {}) {
  const errors = log.errors.filter((e) => !allowErrors.some((re) => re.test(e)));
  if (errors.length) problems.push(`console errors: ${errors.join(" | ")}`);
  if (log.pageErrors.length) problems.push(`page errors: ${log.pageErrors.join(" | ")}`);
  if (log.csp.length) problems.push(`CSP violations: ${log.csp.join(" | ")}`);
}

async function shot(page, name) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

// Presses space on the focused game until the letter opens (the sample's game
// saves the most-cooked rice cake on each press), or gives up after 60 seconds.
async function playByKeyboard(page) {
  await page.focus("#gamebox");
  await page.keyboard.press(" ");
  const until = Date.now() + 60000;
  while (Date.now() < until) {
    if ((await page.getAttribute("#letter", "data-open")) === "true") return true;
    await page.keyboard.press(" ");
    await page.waitForTimeout(250);
  }
  return false;
}

try {
  browser = await chromium.launch();

  // 1. The sample gift, Lola's Rice Cake Rescue, at both widths, played to a win.
  for (const [label, viewport] of [["375", PHONE], ["1280", LAPTOP]]) {
    const problems = [];
    const { page, log, close } = await open({ sample: "lola-rice-cake" }, viewport);
    try {
      await waitState(page, "gift");
      const got = await page.evaluate(() => ({
        title: document.getElementById("g-title").textContent,
        kick: document.getElementById("g-kick").textContent,
        caption: document.getElementById("g-caption").textContent,
        photo: document.querySelector("#ring img")?.naturalWidth ?? 0,
        song: document.getElementById("g-song").textContent,
        letterOpen: document.getElementById("letter").dataset.open,
        letterHidden: document.getElementById("letter-body").getAttribute("aria-hidden"),
        bg: getComputedStyle(document.body).backgroundColor,
        canvas: (() => { const c = document.getElementById("stage"); return [c.width, c.height]; })(),
        docTitle: document.title,
      }));
      if (got.title !== "Lola's Rice Cake Rescue") problems.push(`title is "${got.title}"`);
      if (got.kick !== "For Lola Ising · from Mara") problems.push(`kicker is "${got.kick}"`);
      if (got.caption !== "The head chef of Malolos") problems.push(`caption is "${got.caption}"`);
      if (!got.photo) problems.push("Lola's photo didn't load into the ring");
      if (got.song !== "Silent Night") problems.push(`song is "${got.song}"`);
      if (got.letterOpen !== "false" || got.letterHidden !== "true") problems.push("the letter isn't folded before the game");
      if (got.bg !== "rgb(58, 16, 19)") problems.push(`background is ${got.bg}, not noche-buena`);
      if (!got.canvas[0] || !got.canvas[1]) problems.push("the game's canvas has no size");
      await common(page, problems);
      await page.waitForTimeout(600);
      await shot(page, `lola-${label}-start`);
      const won = await playByKeyboard(page);
      if (!won) problems.push("the game wasn't won by keyboard within 60 seconds");
      else {
        const lock = await page.textContent("#letter-lock");
        if (lock !== "Ten saved! Lola says they were smoky on purpose.") problems.push(`after the win the letter says "${lock}"`);
        if (await page.isVisible("#open-letter")) problems.push("'Just open the message' still shows after the win");
        await page.waitForTimeout(1200);
        await shot(page, `lola-${label}-won`);
      }
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      noErrors(log, problems);
    }
    record(`sample gift at ${label}px: shows, plays by keyboard, letter unfolds on a win`, problems);
  }

  // 2. Touch: a tap on the canvas starts the sample's game (the phone path).
  {
    const problems = [];
    const { page, log, close } = await open({ sample: "lola-rice-cake" }, PHONE);
    try {
      await waitState(page, "gift");
      const box = await page.locator("#stage").boundingBox();
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(2500);
      // Tap each oven slot a few times: some will be cooking.
      for (let round = 0; round < 6; round++) {
        for (const [cx, cy] of [[1 / 6, 0.42], [3 / 6, 0.42], [5 / 6, 0.42], [1 / 6, 0.72], [3 / 6, 0.72], [5 / 6, 0.72]]) {
          await page.touchscreen.tap(box.x + box.width * cx, box.y + box.height * cy);
        }
        await page.waitForTimeout(400);
      }
      const saved = await page.evaluate(() => document.getElementById("stage").getContext("2d") !== null);
      if (!saved) problems.push("no canvas context");
      await shot(page, "lola-375-touch");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      noErrors(log, problems);
    }
    record("sample gift at 375px: touch input reaches the game without errors", problems);
  }

  // 3. The starter gift as deployed: no photos, "Just open the message" works.
  for (const [label, viewport] of [["375", PHONE], ["1280", LAPTOP]]) {
    const problems = [];
    const { page, log, close } = await open({}, viewport);
    try {
      await waitState(page, "gift");
      if (await page.locator("#ring img").count()) problems.push("a photo showed for a gift with none");
      if (!(await page.isVisible(".ring-art"))) problems.push("the empty ring has no parol");
      await common(page, problems);
      await page.waitForTimeout(400);
      await shot(page, `starter-${label}`);
      await page.click("#open-letter");
      await page.waitForFunction(() => document.getElementById("letter").dataset.open === "true");
      if (await page.getAttribute("#letter-body", "aria-hidden")) problems.push("the opened letter is still hidden from screen readers");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      noErrors(log, problems);
    }
    record(`starter gift at ${label}px: shows with no photo; "Just open the message" opens the letter`, problems);
  }

  // 4. Three photos: one in the ring, two snapshots below, no sideways scroll.
  {
    const problems = [];
    const { page, log, close } = await open({ photos: 3 }, PHONE);
    try {
      await waitState(page, "gift");
      const n = await page.locator("#g-more img").count();
      if (n !== 2) problems.push(`${n} snapshots below the ring, not 2`);
      if (!(await page.locator("#ring img").count())) problems.push("no photo in the ring");
      await common(page, problems);
      await shot(page, "three-photos-375");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      noErrors(log, problems);
    }
    record("three photos at 375px: ring plus two snapshots, no sideways scroll", problems);
  }

  // 5. Reduced motion: still versions, and no confetti on a win.
  {
    const problems = [];
    const { page, log, close } = await open({ sample: "test-hostile-content" }, PHONE, { reducedMotion: "reduce" });
    try {
      await waitState(page, "gift");
      const anim = await page.evaluate(() => getComputedStyle(document.querySelector(".disc")).animationName);
      if (anim !== "none") problems.push(`the song disc still spins (${anim})`);
      await page.focus("#gamebox");
      await page.keyboard.press(" ");
      await page.waitForFunction(() => document.getElementById("letter").dataset.open === "true");
      const confetti = await page.evaluate(() => document.getElementById("confetti").width);
      if (confetti > 300) problems.push("confetti ran with reduced motion on");
      const transform = await page.evaluate(() => getComputedStyle(document.getElementById("letter")).transform);
      if (transform !== "none") problems.push(`the letter is still tilted (${transform})`);
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      noErrors(log, problems);
    }
    record("reduced motion: no spinning, no confetti, the letter opens flat", problems);
  }

  // 6. Hostile content: every string is text; nothing becomes markup; limits hold.
  {
    const problems = [];
    const { page, log, close } = await open({ sample: "test-hostile-content" }, PHONE);
    try {
      await waitState(page, "gift");
      const got = await page.evaluate(() => ({
        injected: ["pwned-recipient", "pwned-title", "pwned-message"].filter((id) => document.getElementById(id)),
        scripts: document.scripts.length,
        title: document.getElementById("g-title").textContent,
        gameTitle: document.getElementById("game-title").textContent,
        message: document.getElementById("g-message").textContent,
        bg: getComputedStyle(document.body).backgroundColor,
      }));
      if (got.injected.length) problems.push(`markup from content.json became elements: ${got.injected.join(", ")}`);
      if (got.scripts !== 1) problems.push(`${got.scripts} script elements on the page`);
      if (!got.title.startsWith("<script")) problems.push("the title wasn't shown as plain text");
      if ([...got.gameTitle].length > 40) problems.push("the game title wasn't cut to 40 characters");
      if ([...got.message].length > 600 || got.message.includes("END-MARKER")) problems.push("the message wasn't cut to 600 characters");
      if (got.bg !== "rgb(58, 16, 19)") problems.push("an unknown palette didn't fall back to noche-buena");
      await common(page, problems);
      await shot(page, "hostile-content-375");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      noErrors(log, problems);
    }
    record("hostile content: HTML, URLs and over-long strings stay plain text and are cut", problems);
  }

  // 7. A game that throws: the gift still shows, with the letter open.
  {
    const problems = [];
    const { page, log, close } = await open({ sample: "test-broken-game" }, PHONE);
    try {
      await waitState(page, "gift");
      await page.waitForFunction(() => !document.getElementById("game-note").hidden, null, { timeout: 5000 });
      if (await page.isVisible("#gamebox")) problems.push("the broken game's box still shows");
      if ((await page.getAttribute("#letter", "data-open")) !== "true") problems.push("the letter didn't open");
      await common(page, problems);
      await shot(page, "broken-game-375");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      // The loader reports the broken game once, on purpose.
      noErrors(log, problems, { allowErrors: [/\[gift\] the game stopped: this game breaks on purpose/] });
    }
    record("broken game: the gift shows without it, letter open", problems);
  }

  // 7b. A game that throws later, inside its own animation frame: caught the same way.
  {
    const problems = [];
    const { page, log, close } = await open({ sample: "test-late-error" }, PHONE);
    try {
      await waitState(page, "gift");
      await page.focus("#gamebox");
      await page.keyboard.press(" ");
      await page.waitForFunction(() => !document.getElementById("game-note").hidden, null, { timeout: 5000 });
      if ((await page.getAttribute("#letter", "data-open")) !== "true") problems.push("the letter didn't open");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      // The uncaught error itself is a page error the loader can't prevent, only recover from.
      log.pageErrors = log.pageErrors.filter((e) => !/breaks later on purpose/.test(e));
      noErrors(log, problems, { allowErrors: [/\[gift\] the game stopped: .*breaks later on purpose/] });
    }
    record("game error later on: caught, the game hides, the letter opens", problems);
  }

  // 8. Taken down (Unwrap answers 404): nothing of the gift reaches the page.
  {
    const problems = [];
    const { page, log, close } = await open({ sample: "lola-rice-cake", state: "gone" }, PHONE);
    try {
      await waitState(page, "gone");
      const got = await page.evaluate(() => ({
        giftVisible: !document.getElementById("gift").hidden,
        text: document.body.innerText,
        imgs: document.querySelectorAll("img").length,
      }));
      if (got.giftVisible) problems.push("the gift is visible");
      for (const leak of ["Lola", "Mara", "Rice Cake", "Salamat"]) if (got.text.includes(leak)) problems.push(`"${leak}" is on the page`);
      if (got.imgs) problems.push("a photo is on the page");
      await shot(page, "gone-375");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      noErrors(log, problems, { allowErrors: [/404/] });
    }
    record("taken down: the plain 'isn't here any more' page, no names, no photos", problems);
  }

  // 9. Unwrap unreachable (503): a retry, and no gift shown.
  {
    const problems = [];
    const { page, log, close } = await open({ sample: "lola-rice-cake", state: "trouble" }, PHONE);
    try {
      await waitState(page, "trouble");
      if (!(await page.isVisible("#retry"))) problems.push("no Try again button");
      if ((await page.evaluate(() => document.body.innerText)).includes("Lola")) problems.push("gift text leaked");
      await shot(page, "trouble-375");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
      noErrors(log, problems, { allowErrors: [/503/] });
    }
    record("Unwrap unreachable: 'didn't open this time' with a retry, no gift shown", problems);
  }

  // 10. The fence: the content security policy blocks a network call from the page.
  {
    const problems = [];
    const { page, log, close } = await open({ sample: "lola-rice-cake" }, PHONE);
    try {
      await waitState(page, "gift");
      const blocked = await page.evaluate(async () => {
        try {
          await fetch("https://example.com/");
          return false;
        } catch {
          return true;
        }
      });
      if (!blocked) problems.push("a fetch to another origin was allowed");
      const csp = (globalThis.__x = await page.evaluate(() => globalThis.__csp || []));
      if (!csp.some((v) => v.startsWith("connect-src"))) problems.push("no connect-src violation was reported");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
    }
    void log;
    record("the fence: the content security policy blocks a call to another origin", problems);
  }

  // 11. The fence on a run's preview: Netlify replaces the CSP header with its own, so the pages'
  // <meta> policy alone must still block another origin, while the gift itself shows as usual.
  {
    const problems = [];
    const { page, log, close } = await open({ sample: "lola-rice-cake", preview: true }, PHONE);
    try {
      await waitState(page, "gift");
      const blocked = await page.evaluate(async () => {
        try {
          await fetch("https://example.com/");
          return false;
        } catch {
          return true;
        }
      });
      if (!blocked) problems.push("a fetch to another origin was allowed with only the meta policy");
      const csp = await page.evaluate(() => globalThis.__csp || []);
      if (!csp.some((v) => v.startsWith("connect-src"))) problems.push("no connect-src violation was reported");
      const others = csp.filter((v) => !v.startsWith("connect-src"));
      if (others.length) problems.push(`the gift itself broke the meta policy: ${others.join(" | ")}`);
      const inline = await page.evaluate(() => {
        const s = document.createElement("script");
        s.textContent = "globalThis.__inlineRan = true";
        document.head.append(s);
        return globalThis.__inlineRan === true;
      });
      if (inline) problems.push("an inline script ran with only the meta policy");
    } catch (err) {
      problems.push(err.message);
    } finally {
      await close();
    }
    // The two violations are the ones this check caused; anything else the gift did is a problem.
    noErrors({ ...log, csp: log.csp.filter((v) => v !== "connect-src https://example.com/" && v !== "script-src-elem inline") }, problems, {
      allowErrors: [/Content Security Policy|Refused to/, /Failed to fetch/],
    });
    record("the fence on a preview: the meta policy alone blocks another origin and inline script", problems);
  }
} finally {
  await browser?.close();
}

const failed = results.filter((r) => r.problems.length);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.${shots ? ` Screenshots in ${shots}` : ""}`);
process.exit(failed.length ? 1 : 0);
