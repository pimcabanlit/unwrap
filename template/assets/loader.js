// The gift template's loader: fixed code an agent run never edits.
//
// 1. Read gift/content.json (the agent's words).
// 2. Ask Unwrap whether the gift is live. Nothing of the gift shows until Unwrap
//    says yes, so a taken-down gift stays hidden even while its preview exists.
// 3. Load the gift's photos from Unwrap by the gift's ID (never from this site).
// 4. Put every string on the page as plain text (textContent only).
// 5. Show two choices, "Play the game" and "Open the message", each opening a
//    panel over the gift with Back to return. gift/game.js starts on a canvas
//    with a small API the first time its panel opens. A game that fails leaves
//    the rest of the gift working, and the message is always one tap away.
//
// docs/architecture.md ("The template's fence") and docs/data-dictionary.md
// ("The template's editable files", "What the gift asks Unwrap") are the contract.

import { liveUrl, photoUrl, LIVE_TIMEOUT_MS, PHOTO_TIMEOUT_MS } from "./config.js";
import { PALETTES, DEFAULT_PALETTE } from "./palettes.js";
import { TEXT_SLOTS, GAME_SLOTS, CAPTION, MAX_PHOTOS } from "./content-rules.js";

const $ = (id) => document.getElementById(id);
const reducedMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");
const GAME_HEIGHT = 380;
const GAME_FILE = "/gift/game.js";
const FONTS = Object.freeze({
  display: '"Bagel Fat One", "Arial Rounded MT Bold", system-ui, sans-serif',
  body: '"Nunito", "Segoe UI", system-ui, sans-serif',
  mono: '"Space Mono", ui-monospace, Menlo, monospace',
  hand: '"Caveat", "Comic Sans MS", cursive',
});

// ---------- Screens ----------

function show(state) {
  document.documentElement.dataset.state = state;
  for (const [name, id] of [["loading", "screen-loading"], ["gone", "screen-gone"], ["trouble", "screen-trouble"], ["gift", "gift"]]) {
    $(id).hidden = name !== state;
  }
  if (state === "gone") document.title = "This gift isn't here any more";
  if (state === "trouble") document.title = "The gift didn't open";
}

class GiftError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind; // "gone" or "trouble"
  }
}

// ---------- Reading the gift ----------

async function withTimeout(promise, ms, controller) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller?.abort();
          reject(new Error("timed out"));
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function readContent() {
  let res;
  try {
    res = await fetch("/gift/content.json", { cache: "no-cache", credentials: "same-origin" });
  } catch (err) {
    throw new GiftError("trouble", `content.json didn't load (${err.message})`);
  }
  if (!res.ok) throw new GiftError("trouble", `content.json answered ${res.status}`);
  let content;
  try {
    content = await res.json();
  } catch {
    throw new GiftError("trouble", "content.json isn't valid JSON");
  }
  if (!content || typeof content !== "object" || typeof content.giftId !== "string") {
    throw new GiftError("trouble", "content.json has no giftId");
  }
  return content;
}

// Unwrap answers 200 { live: true, photos: n } for a live gift and 404 for a
// gift that is unknown or taken down. Anything else is trouble, never "live".
async function askUnwrap(giftId) {
  const controller = new AbortController();
  let res;
  try {
    res = await withTimeout(
      fetch(liveUrl(giftId), {
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: controller.signal,
      }),
      LIVE_TIMEOUT_MS,
      controller,
    );
  } catch (err) {
    throw new GiftError("trouble", `Unwrap didn't answer (${err.message})`);
  }
  if (res.status === 404 || res.status === 410) throw new GiftError("gone", "Unwrap says the gift isn't live");
  if (!res.ok) throw new GiftError("trouble", `Unwrap answered ${res.status}`);
  let body;
  try {
    body = await res.json();
  } catch {
    throw new GiftError("trouble", "Unwrap's answer isn't JSON");
  }
  if (body?.live !== true) throw new GiftError("gone", "Unwrap says the gift isn't live");
  const photos = Number.isInteger(body.photos) ? Math.min(Math.max(body.photos, 0), MAX_PHOTOS) : 0;
  return { photos };
}

function loadPhoto(giftId, n) {
  const width = Math.min(1200, Math.round(640 * Math.min(2, devicePixelRatio || 1)));
  const img = new Image();
  img.decoding = "async";
  img.referrerPolicy = "no-referrer";
  img.alt = "";
  const loaded = new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`photo ${n} didn't load`));
  });
  img.src = photoUrl(giftId, n, width);
  return withTimeout(loaded, PHOTO_TIMEOUT_MS).then(
    (image) => ({ n, image }),
    (err) => {
      console.warn(`[gift] ${err.message}`);
      return { n, image: null };
    },
  );
}

async function fontsReady() {
  if (!document.fonts) return;
  const wanted = [`400 30px ${FONTS.display}`, `700 15px ${FONTS.body}`, `900 15px ${FONTS.body}`, `700 12px ${FONTS.mono}`, `700 28px ${FONTS.hand}`];
  try {
    await withTimeout(Promise.all(wanted.map((f) => document.fonts.load(f))), 3000);
  } catch {
    // Fonts are a nicety: the page and the game fall back to system fonts.
  }
}

// ---------- Putting text on the page ----------

// Strings are shown as text, trimmed and cut to their slot's limit. The build
// check refuses a gift whose strings break the rules; this only keeps a broken
// preview tidy.
function text(value, rule, fallback = "") {
  if (typeof value !== "string") return fallback;
  const chars = [...value.trim()];
  const cut = chars.slice(0, rule.max).join("");
  return cut || fallback;
}

function setText(id, value) {
  $(id).textContent = value;
}

function applyPalette(name) {
  const palette = PALETTES[name] ?? PALETTES[DEFAULT_PALETTE];
  const root = document.documentElement.style;
  root.setProperty("--g-bg", palette.background);
  root.setProperty("--g-primary", palette.primary);
  root.setProperty("--g-accent", palette.accent);
  root.setProperty("--g-text", palette.text);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", isLight(palette.background) ? "light" : "dark");
  return palette;
}

function isLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (r * 299 + g * 587 + b * 114) / 1000 > 150;
}

function render(content, photos) {
  const recipient = text(content.recipient, TEXT_SLOTS.recipient, "you");
  const from = text(content.from, TEXT_SLOTS.from, "someone who remembers");
  const title = text(content.title, TEXT_SLOTS.title, "A gift for you");
  const game = content.game && typeof content.game === "object" ? content.game : {};
  const captions = Array.isArray(content.captions) ? content.captions : [];

  document.title = `${title} · for ${recipient}`;
  setText("g-title", title);
  setText("g-sub", text(content.subtitle, TEXT_SLOTS.subtitle));
  $("g-sub").hidden = !$("g-sub").textContent;

  // Photo 1 goes in the ring; photos 2 and 3 sit below it as snapshots. Each keeps
  // its own caption, so a photo that failed to load takes its caption with it.
  const shown = photos.filter((p) => p.image);
  const [first, ...rest] = shown;
  if (first) {
    first.image.alt = text(captions[first.n - 1], CAPTION, `A photo for ${recipient}`);
    $("ring").replaceChildren(first.image);
    setText("g-caption", text(captions[first.n - 1], CAPTION));
  }
  if (rest.length) {
    const list = $("g-more");
    for (const p of rest) {
      const li = document.createElement("li");
      const snap = document.createElement("div");
      snap.className = "snap";
      p.image.alt = text(captions[p.n - 1], CAPTION, `Another photo for ${recipient}`);
      snap.append(p.image);
      const cap = document.createElement("span");
      cap.textContent = text(captions[p.n - 1], CAPTION);
      li.append(snap, cap);
      list.append(li);
    }
    list.hidden = false;
  }

  setText("game-title", text(game.title, GAME_SLOTS.title, "A little game"));
  setText("game-how", text(game.howToPlay, GAME_SLOTS.howToPlay, "Tap or press space to play."));
  $("gamebox").setAttribute("aria-label", `${$("game-title").textContent}. ${$("game-how").textContent}`);

  setText("letter-title", `A message from ${from}`);
  setText("g-message", text(content.message, TEXT_SLOTS.message, "Merry Christmas."));
  setText("g-from", from);
  const song = text(content.song, TEXT_SLOTS.song);
  setText("g-song", song);
  $("g-song-row").hidden = !song;
  setText("g-foot", `Made for ${recipient} with Unwrap. Private, and hidden from search.`);
  return { winText: text(game.winText, GAME_SLOTS.winText, "You won!") };
}

// ---------- The two panels: the game and the message ----------

// One panel shows at a time, over the gift, which is inert behind it. Back (or
// Escape) returns to the gift and to the button that opened the panel.
let openPanel = null;
let opener = null;

function showPanel(id, from) {
  if (openPanel && openPanel !== id) $(openPanel).hidden = true;
  else opener = from ?? document.activeElement;
  openPanel = id;
  const panel = $(id);
  panel.hidden = false;
  panel.scrollTop = 0;
  $("gift").inert = true;
  document.documentElement.dataset.panel = id;
  panel.querySelector(".back").focus({ preventScroll: true });
}

function closePanel() {
  if (!openPanel) return;
  $(openPanel).hidden = true;
  openPanel = null;
  $("gift").inert = false;
  delete document.documentElement.dataset.panel;
  (opener instanceof HTMLElement ? opener : $("play-game")).focus({ preventScroll: true });
  opener = null;
}

// ---------- Confetti (only for a real win, once) ----------

function confetti(palette) {
  if (reducedMotionQuery.matches) return;
  const canvas = $("confetti");
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = innerWidth;
  const h = innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colours = [palette.primary, palette.accent, palette.text];
  const bits = Array.from({ length: 140 }, (_, i) => ({
    x: w / 2 + (Math.random() - 0.5) * 80,
    y: h * 0.35,
    vx: (Math.random() - 0.5) * 520,
    vy: -260 - Math.random() * 420,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 10,
    c: colours[i % colours.length],
  }));
  let last = performance.now();
  const end = last + 2600;
  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);
    for (const b of bits) {
      b.vy += 620 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.r);
      ctx.fillStyle = b.c;
      ctx.fillRect(-4, -2.5, 8, 5);
      ctx.restore();
    }
    if (now < end) requestAnimationFrame(step);
    else ctx.clearRect(0, 0, w, h);
  };
  requestAnimationFrame(step);
}

// ---------- The game ----------

function gameApi({ stage, width, height, pixelRatio, photos, palette, content, onWon }) {
  const handlers = [];
  const box = $("gamebox");
  const point = (e) => {
    const rect = stage.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * width,
      y: ((e.clientY - rect.top) / rect.height) * height,
    };
  };
  const send = (event) => {
    for (const handler of handlers) handler(event);
  };
  const keys = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter"]);
  const listeners = [
    [stage, "pointerdown", (e) => { box.focus({ preventScroll: true }); stage.setPointerCapture?.(e.pointerId); send({ type: "down", ...point(e), key: null }); }],
    [stage, "pointermove", (e) => send({ type: "move", ...point(e), key: null })],
    [stage, "pointerup", (e) => send({ type: "up", ...point(e), key: null })],
    [stage, "pointercancel", (e) => send({ type: "up", ...point(e), key: null })],
    [box, "keydown", (e) => { if (keys.has(e.key)) { e.preventDefault(); if (!e.repeat || e.key.startsWith("Arrow")) send({ type: "key", x: null, y: null, key: e.key }); } }],
    [box, "keyup", (e) => { if (keys.has(e.key)) send({ type: "keyup", x: null, y: null, key: e.key }); }],
  ];
  for (const [target, type, fn] of listeners) target.addEventListener(type, fn);

  let won = false;
  const api = Object.freeze({
    width,
    height,
    pixelRatio,
    photos: Object.freeze(photos.slice()),
    palette: Object.freeze({ ...palette }),
    fonts: FONTS,
    content: deepFreeze(structuredClone(content)),
    reducedMotion: reducedMotionQuery.matches,
    onInput(handler) {
      if (typeof handler === "function") handlers.push(handler);
    },
    won() {
      if (won) return;
      won = true;
      onWon();
    },
  });
  const detach = () => {
    handlers.length = 0;
    for (const [target, type, fn] of listeners) target.removeEventListener(type, fn);
  };
  return { api, detach };
}

function deepFreeze(value) {
  if (value && typeof value === "object") {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

async function startGame({ content, photos, palette, winText }) {
  const box = $("gamebox");
  const stage = $("stage");
  const width = Math.max(240, Math.round(box.clientWidth || 320));
  const height = GAME_HEIGHT;
  const pixelRatio = Math.min(2, devicePixelRatio || 1);
  stage.width = Math.round(width * pixelRatio);
  stage.height = Math.round(height * pixelRatio);
  stage.style.aspectRatio = `${width} / ${height}`;
  const ctx = stage.getContext("2d");
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  let stopGame = null;
  let detach = () => {};
  let failed = false;
  const fail = (reason) => {
    if (failed) return;
    failed = true;
    console.error(`[gift] the game stopped: ${reason}`);
    try {
      stopGame?.();
    } catch {
      // The game is already broken; its stop() failing changes nothing.
    }
    detach();
    box.hidden = true;
    $("game-how").hidden = true;
    $("game-note").hidden = false;
  };

  // An error thrown later, inside the game's own animation frames or handlers.
  addEventListener("error", (e) => {
    if (e.filename && new URL(e.filename, location.href).pathname === GAME_FILE) fail(e.message);
  });

  const onWon = () => {
    if (failed) return;
    setText("game-won", winText);
    $("game-won").hidden = false;
    $("game-to-letter").classList.add("ready");
    confetti(palette);
  };
  const made = gameApi({ stage, width, height, pixelRatio, photos, palette, content, onWon });
  detach = made.detach;

  try {
    const mod = await import(GAME_FILE);
    if (typeof mod.start !== "function") throw new Error("game.js doesn't export start()");
    const result = mod.start(stage, made.api);
    if (typeof result === "function") stopGame = result;
  } catch (err) {
    fail(err?.message ?? String(err));
    return;
  }
  addEventListener("pagehide", () => {
    try {
      stopGame?.();
    } catch (err) {
      console.warn(`[gift] the game's stop() failed: ${err.message}`);
    }
  });
}

// ---------- Opening the gift ----------

async function open() {
  show("loading");
  try {
    const content = await readContent();
    const { photos: photoCount } = await askUnwrap(content.giftId);
    const [photos] = await Promise.all([
      Promise.all(Array.from({ length: photoCount }, (_, i) => loadPhoto(content.giftId, i + 1))),
      fontsReady(),
    ]);
    const palette = applyPalette(content.palette);
    const { winText } = render(content, photos);
    show("gift");
    // The game starts the first time its panel opens, when its box has a width.
    let started = false;
    startOnce = () => {
      if (started) return;
      started = true;
      void startGame({ content, photos: photos.filter((p) => p.image).map((p) => p.image), palette, winText });
    };
  } catch (err) {
    if (err instanceof GiftError) {
      console.warn(`[gift] ${err.message}`);
      show(err.kind);
    } else {
      console.error("[gift] couldn't open the gift", err);
      show("trouble");
    }
  }
}

let startOnce = () => {};
const playGame = (from) => {
  showPanel("game-panel", from);
  startOnce();
};
$("play-game").addEventListener("click", (e) => playGame(e.currentTarget));
$("open-letter").addEventListener("click", (e) => showPanel("letter-panel", e.currentTarget));
$("game-to-letter").addEventListener("click", () => showPanel("letter-panel"));
$("letter-to-game").addEventListener("click", () => playGame());
$("game-back").addEventListener("click", closePanel);
$("letter-back").addEventListener("click", closePanel);
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && openPanel) closePanel();
});
$("retry").addEventListener("click", () => open());
open();
