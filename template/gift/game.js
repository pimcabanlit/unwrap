// gift/game.js: the template's starter game, "Catch the Parols".
// An agent run replaces this whole file with a game made for one recipient.
// It shows the contract (docs/data-dictionary.md, "gift/game.js"): draw only on
// `stage`, take input from api.onInput, call api.won() once, return stop().

const GOAL = 12;

export function start(stage, api) {
  const ctx = stage.getContext("2d");
  const W = api.width;
  const H = api.height;
  const P = api.palette;
  const photo = api.photos[0] || null;
  const speed = api.reducedMotion ? 0.55 : 1;

  let phase = "title"; // title, play, won
  let caught = 0;
  let missed = 0;
  let parols = [];
  let sparks = [];
  let spawnIn = 0;
  let basketX = W / 2;
  let target = null; // where a finger or the mouse is steering the basket
  const held = new Set();
  let raf = 0;
  let last = 0;

  function reset() {
    caught = 0;
    missed = 0;
    parols = [];
    sparks = [];
    spawnIn = 0.4;
    basketX = W / 2;
    target = null;
  }

  api.onInput((e) => {
    if (phase !== "play") {
      if (e.type === "down" || (e.type === "key" && (e.key === " " || e.key === "Enter"))) {
        reset();
        phase = "play";
      }
      return;
    }
    if (e.type === "down" || (e.type === "move" && target !== null)) target = e.x;
    if (e.type === "up") target = null;
    if (e.type === "key") held.add(e.key);
    if (e.type === "keyup") held.delete(e.key);
  });

  function spawn() {
    const r = 15 + Math.random() * 7;
    parols.push({
      x: r + Math.random() * (W - 2 * r),
      y: -r,
      r,
      vy: (70 + Math.random() * 60 + caught * 4) * speed,
      spin: Math.random() * Math.PI,
      gold: Math.random() < 0.18,
    });
  }

  function update(dt) {
    sparks = sparks.filter((s) => (s.life -= dt * 1.6) > 0);
    for (const s of sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 260 * dt;
    }
    if (phase !== "play") return;

    const step = 320 * dt;
    if (held.has("ArrowLeft")) basketX -= step;
    if (held.has("ArrowRight")) basketX += step;
    if (target !== null) basketX += Math.max(-step * 1.5, Math.min(step * 1.5, target - basketX));
    basketX = Math.max(34, Math.min(W - 34, basketX));

    spawnIn -= dt;
    if (spawnIn <= 0) {
      spawn();
      spawnIn = (0.7 + Math.random() * 0.5) / speed;
    }
    const by = H - 46;
    for (const p of parols) {
      p.y += p.vy * dt;
      p.spin += dt;
      if (!p.done && p.y + p.r > by && p.y < by + 18 && Math.abs(p.x - basketX) < 36) {
        p.done = true;
        caught += p.gold ? 2 : 1;
        for (let i = 0; i < (p.gold ? 18 : 10); i++) {
          sparks.push({ x: p.x, y: by, vx: (Math.random() - 0.5) * 220, vy: -Math.random() * 220, life: 1 });
        }
      } else if (!p.done && p.y - p.r > H) {
        p.done = true;
        missed += 1;
      }
    }
    parols = parols.filter((p) => !p.done);
    if (caught >= GOAL) {
      phase = "won";
      api.won();
    }
  }

  function star(x, y, R, r, turn) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = turn - Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 ? r : R;
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath();
  }

  function drawParol(p) {
    ctx.strokeStyle = P.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.stroke();
    star(p.x, p.y, p.r * 0.92, p.r * 0.4, Math.sin(p.spin) * 0.3);
    ctx.fillStyle = p.gold ? P.text : P.primary;
    ctx.fill();
  }

  function drawFace(x, y, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    if (photo) {
      const s = Math.max((2 * r) / photo.naturalWidth, (2 * r) / photo.naturalHeight);
      const w = photo.naturalWidth * s;
      const h = photo.naturalHeight * s;
      ctx.drawImage(photo, x - w / 2, y - h / 2, w, h);
    } else {
      ctx.fillStyle = P.accent;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      star(x, y, r * 0.8, r * 0.34, 0);
      ctx.fillStyle = P.primary;
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = P.primary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  function draw(t) {
    ctx.fillStyle = P.background;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = P.text;
    for (let i = 0; i < 26; i++) {
      const twinkle = api.reducedMotion ? 0.5 : 0.35 + 0.35 * Math.sin(t / 600 + i * 1.7);
      ctx.globalAlpha = twinkle;
      ctx.fillRect((i * 97.3) % W, (i * 53.9) % (H * 0.6), 2, 2);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";

    if (phase !== "play") {
      drawFace(W / 2, 118, 62);
      ctx.fillStyle = P.primary;
      ctx.font = `400 28px ${api.fonts.display}`;
      ctx.fillText(phase === "won" ? "All caught!" : api.content.game.title, W / 2, 222, W - 32);
      ctx.fillStyle = P.text;
      ctx.font = `700 15px ${api.fonts.body}`;
      ctx.fillText(phase === "won" ? `${caught} parols, ${missed} missed.` : `Catch ${GOAL} parols to open the letter.`, W / 2, 252, W - 32);
      ctx.globalAlpha = api.reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(t / 300);
      ctx.font = `700 12px ${api.fonts.mono}`;
      ctx.fillText(phase === "won" ? "TAP TO PLAY AGAIN" : "TAP · OR PRESS SPACE", W / 2, 300);
      ctx.globalAlpha = 1;
    } else {
      for (const p of parols) drawParol(p);
      const by = H - 46;
      ctx.fillStyle = P.accent;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(basketX - 36, by, 72, 22, 8) : ctx.rect(basketX - 36, by, 72, 22);
      ctx.fill();
      drawFace(basketX, by - 4, 16);
      ctx.fillStyle = P.primary;
      ctx.font = `700 13px ${api.fonts.mono}`;
      ctx.textAlign = "right";
      ctx.fillText(`${Math.min(caught, GOAL)}/${GOAL}`, W - 14, 26);
      ctx.textAlign = "left";
      ctx.fillText("← → or drag", 14, 26);
    }
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = P.primary;
      ctx.fillRect(s.x, s.y, 4, 4);
    }
    ctx.globalAlpha = 1;
  }

  function frame(t) {
    const dt = Math.min(0.05, (t - (last || t)) / 1000);
    last = t;
    update(dt);
    draw(t);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return function stop() {
    cancelAnimationFrame(raf);
  };
}
