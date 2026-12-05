// Sample gift/game.js: "Save the Rice Cakes!" for Lola Ising (fictional), the worked
// example in docs/data-dictionary.md. Written by hand as a fixture for the
// template's local checks; real gifts' games are written by agent runs.

const GOAL = 10;
const COOK = 4.4; // seconds from raw to burnt

export function start(stage, api) {
  const ctx = stage.getContext("2d");
  const W = api.width;
  const H = api.height;
  const P = api.palette;
  const F = api.fonts;
  const lola = api.photos[0] || null;
  const pace = api.reducedMotion ? 0.6 : 1;

  let game = fresh();
  let raf = 0;
  let last = 0;
  let shake = 0;

  function fresh() {
    const slots = [];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) slots.push({ c, r, t: -(0.3 + Math.random() * 1.2), cook: 0, pop: 0, burnt: 0, label: "" });
    }
    return { phase: "title", saved: 0, smoky: 0, combo: 0, best: 0, slots, fx: [], say: null };
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  function cakeColour(k) {
    const stops = [[0, [246, 214, 128]], [0.45, [214, 140, 52]], [0.8, [110, 56, 22]], [1, [30, 20, 16]]];
    for (let i = 1; i < stops.length; i++) {
      if (k <= stops[i][0]) {
        const [a, ca] = stops[i - 1];
        const [b, cb] = stops[i];
        const t = (k - a) / (b - a);
        return `rgb(${ca.map((v, j) => Math.round(lerp(v, cb[j], t))).join(",")})`;
      }
    }
    return "rgb(30,20,16)";
  }
  function pos(s) {
    const ox = 16, oy = 92, ow = W - 32, oh = H - 116, cw = ow / 3, ch = oh / 2;
    return { x: ox + cw * s.c + cw / 2, y: oy + ch * s.r + ch / 2, rad: Math.min(cw, ch) * 0.34 };
  }
  function lolaSays(line) {
    game.say = { line, t: 1.4 };
  }

  function update(dt) {
    if (game.say && (game.say.t -= dt) <= 0) game.say = null;
    if (shake > 0) shake -= dt;
    for (const f of game.fx) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += (f.smoke ? -20 : 300) * dt;
      f.life -= dt * 1.4;
    }
    game.fx = game.fx.filter((f) => f.life > 0);
    if (game.phase !== "play") return;
    for (const s of game.slots) {
      if (s.pop > 0) s.pop -= dt;
      if (s.burnt > 0) {
        s.burnt -= dt;
        if (s.burnt <= 0) s.t = -(0.4 + Math.random());
        continue;
      }
      s.t += dt * pace;
      if (s.t < 0) continue;
      s.cook = s.t / COOK;
      if (s.cook >= 1) {
        s.burnt = 0.9;
        game.smoky++;
        game.combo = 0;
        lolaSays(["Smoky on purpose!", "That one's for Tito.", "Extra smoky. Perfect."][game.smoky % 3]);
        if (!api.reducedMotion) shake = 0.3;
        const p = pos(s);
        for (let i = 0; i < 6; i++) game.fx.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 60, vy: -60 - Math.random() * 60, life: 1, smoke: true });
      }
    }
  }

  function rounded(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function face(x, y, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    if (lola) {
      const k = Math.max((2 * r) / lola.naturalWidth, (2 * r) / lola.naturalHeight);
      ctx.drawImage(lola, x - (lola.naturalWidth * k) / 2, y - (lola.naturalHeight * k) / 2, lola.naturalWidth * k, lola.naturalHeight * k);
    } else {
      ctx.fillStyle = P.accent;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      ctx.fillStyle = P.primary;
      ctx.font = `400 ${Math.round(r)}px ${F.display}`;
      ctx.textAlign = "center";
      ctx.fillText("L", x, y + r * 0.35);
    }
    ctx.restore();
    ctx.strokeStyle = P.primary;
    ctx.lineWidth = r > 40 ? 5 : 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  function draw(t) {
    ctx.save();
    if (shake > 0) ctx.translate(Math.sin(t / 20) * 5, Math.cos(t / 25) * 3);
    ctx.fillStyle = "#24090B";
    ctx.fillRect(-10, -10, W + 20, H + 20);
    if (game.phase !== "play") {
      const cx = W / 2;
      const won = game.phase === "won";
      if (!api.reducedMotion) {
        for (let i = 0; i < 14; i++) {
          const a = t / 3000 + (i * Math.PI) / 7;
          ctx.fillStyle = "rgba(242,193,78,.08)";
          ctx.beginPath();
          ctx.moveTo(cx, 130);
          ctx.arc(cx, 130, 500, a, a + 0.12);
          ctx.fill();
        }
      }
      face(cx, 130, 76);
      ctx.textAlign = "center";
      ctx.fillStyle = P.primary;
      ctx.font = `400 30px ${F.display}`;
      ctx.fillText(won ? "Ten saved!" : "Save the Rice Cakes!", cx, 252, W - 24);
      ctx.fillStyle = P.text;
      ctx.font = `700 15px ${F.body}`;
      ctx.fillText(won ? "Lola says they were smoky on purpose." : "Lola's oven is on. Tap to start.", cx, 282, W - 24);
      if (won) ctx.fillText(`Best streak: ${game.best} · Smoky ones: ${game.smoky}`, cx, 306, W - 24);
      ctx.globalAlpha = api.reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(t / 300);
      ctx.font = `700 12px ${F.mono}`;
      ctx.fillText(won ? "TAP TO PLAY AGAIN" : "TAP · OR PRESS SPACE", cx, 344);
      ctx.globalAlpha = 1;
    } else {
      rounded(8, 74, W - 16, H - 84, 18);
      ctx.fillStyle = "#14090A";
      ctx.fill();
      ctx.strokeStyle = "#5A2A22";
      ctx.lineWidth = 4;
      ctx.stroke();
      const glow = ctx.createLinearGradient(0, H, 0, 74);
      glow.addColorStop(0, `rgba(255,120,40,${0.35 + (api.reducedMotion ? 0 : 0.08 * Math.sin(t / 200))})`);
      glow.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(12, 78, W - 24, H - 92);
      face(34, 38, 24);
      ctx.textAlign = "left";
      if (game.say) {
        ctx.font = `700 14px ${F.body}`;
        const tw = Math.min(ctx.measureText(game.say.line).width, W - 170);
        rounded(66, 20, tw + 20, 34, 12);
        ctx.fillStyle = P.text;
        ctx.fill();
        ctx.fillStyle = "#3A1013";
        ctx.fillText(game.say.line, 76, 42, W - 170);
      } else {
        ctx.fillStyle = P.text;
        ctx.font = `400 18px ${F.display}`;
        ctx.fillText("Lola's oven", 66, 44);
      }
      ctx.textAlign = "right";
      ctx.fillStyle = P.primary;
      ctx.font = `700 13px ${F.mono}`;
      ctx.fillText(`${game.saved}/${GOAL} saved`, W - 14, 34);
      if (game.combo > 1) {
        ctx.fillStyle = "#FF4D8D";
        ctx.fillText(`streak x${game.combo}`, W - 14, 54);
      }
      for (const s of game.slots) {
        const { x, y, rad } = pos(s);
        ctx.fillStyle = P.accent;
        ctx.beginPath();
        ctx.arc(x, y, rad * 1.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.textAlign = "center";
        if (s.pop > 0) {
          ctx.fillStyle = s.label === "Perfect!" ? "#FF4D8D" : P.primary;
          ctx.font = `400 22px ${F.display}`;
          ctx.fillText(s.label, x, y - (1 - s.pop / 0.6) * 34);
          continue;
        }
        if (s.burnt > 0) {
          ctx.fillStyle = "rgb(30,20,16)";
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = P.text;
          ctx.font = `700 11px ${F.mono}`;
          ctx.fillText("smoky!", x, y + 4);
          continue;
        }
        if (s.t < 0) continue;
        const grow = Math.min(1, s.t / 0.35);
        const bob = api.reducedMotion ? 0 : Math.sin(t / 180 + s.c) * 1.5;
        ctx.fillStyle = cakeColour(s.cook);
        ctx.beginPath();
        ctx.arc(x, y + bob, rad * grow, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,244,224,.85)";
        ctx.beginPath();
        ctx.arc(x - rad * 0.25, y - rad * 0.15 + bob, rad * 0.18 * grow, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(200,53,44,.85)";
        ctx.beginPath();
        ctx.arc(x + rad * 0.28, y + rad * 0.1 + bob, rad * 0.14 * grow, 0, Math.PI * 2);
        ctx.fill();
        if (s.cook > 0.35 && s.cook < 0.6) {
          ctx.strokeStyle = `rgba(255,236,150,${api.reducedMotion ? 0.9 : 0.5 + 0.5 * Math.sin(t / 90)})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, y + bob, rad * 1.05, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = s.cook > 0.75 ? "#FF4D8D" : P.primary;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, rad * 1.36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.cook);
        ctx.stroke();
      }
    }
    for (const f of game.fx) {
      if (f.smoke) {
        ctx.fillStyle = `rgba(170,160,150,${f.life * 0.5})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 8 + (1 - f.life) * 14, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = Math.max(0, f.life);
        ctx.fillStyle = f.c;
        ctx.fillRect(f.x, f.y, 5, 5);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  function save(s) {
    const perfect = s.cook > 0.35 && s.cook < 0.6;
    const p = pos(s);
    s.label = perfect ? "Perfect!" : "+1";
    s.pop = 0.6;
    s.t = -(0.5 + Math.random() * 1.1);
    s.cook = 0;
    game.saved++;
    game.combo++;
    game.best = Math.max(game.best, game.combo);
    for (let i = 0; i < (perfect ? 22 : 10); i++) {
      game.fx.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 260, life: 1, c: [P.primary, P.text, "#FF4D8D"][i % 3] });
    }
    if (perfect && Math.random() < 0.5) lolaSays(["Golden! Just like mine.", "Ay, perfect!", "Now that's a rice cake."][Math.floor(Math.random() * 3)]);
    if (game.saved >= GOAL) {
      game.phase = "won";
      api.won();
    }
  }

  function live() {
    return game.slots.filter((s) => s.t >= 0 && s.burnt <= 0 && s.pop <= 0);
  }

  api.onInput((e) => {
    const press = e.type === "down" || (e.type === "key" && (e.key === " " || e.key === "Enter"));
    if (!press) return;
    if (game.phase !== "play") {
      game = fresh();
      game.phase = "play";
      return;
    }
    if (e.type === "key") {
      const ready = live().sort((a, b) => b.cook - a.cook);
      if (ready[0]) save(ready[0]);
      return;
    }
    let best = null;
    let bestDistance = Infinity;
    for (const s of live()) {
      const p = pos(s);
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < p.rad * 1.5 && d < bestDistance) {
        bestDistance = d;
        best = s;
      }
    }
    if (best) save(best);
  });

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
