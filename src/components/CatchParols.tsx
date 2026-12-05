// The making page's waiting game (docs/look-and-feel.md, Making): parols fall past the workshop, and the
// giver taps them before they reach the street. It is play only: it never shows or moves the gift's
// progress. With reduced motion the parols fall slowly and don't spin. Space or Enter catches the lowest
// one, so the game works without a pointer too.

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { play } from "../lib/sound.ts";

type Falling = { x: number; y: number; v: number; r: number; c: string; rot: number; vr: number; pop: number };

const HEIGHT = 200;
const MAX_FALLING = 6;
const COLOURS = ["#FF4D8D", "#FFC83D", "#22CDB8"];

function drawParol(g: CanvasRenderingContext2D, o: Falling): void {
  const { x, y, r, c, rot } = o;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.strokeStyle = c;
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(-r * 0.3, r * 0.8);
  g.quadraticCurveTo(-r * 0.5, r * 1.4, -r * 0.2, r * 1.8);
  g.moveTo(r * 0.3, r * 0.8);
  g.quadraticCurveTo(r * 0.5, r * 1.4, r * 0.2, r * 1.8);
  g.stroke();
  g.fillStyle = c;
  g.shadowColor = c;
  g.shadowBlur = 14;
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const rr = k % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = "#FFF6D6";
  g.beginPath();
  g.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function CatchParols({ still }: { still: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const falling = useRef<Falling[]>([]);
  const [caught, setCaught] = useState(0);
  const touched = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    let width = 300;
    let raf = 0;
    let last = 0;
    const speed = still ? 0.35 : 1;
    const size = () => {
      const box = canvas.getBoundingClientRect();
      const d = Math.min(2, window.devicePixelRatio || 1);
      width = box.width || 300;
      canvas.width = Math.round(width * d);
      canvas.height = Math.round(HEIGHT * d);
      g.setTransform(d, 0, 0, d, 0, 0);
    };
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - (last || t)) / 1000);
      last = t;
      const list = falling.current;
      if (Math.random() < dt * 1.5 * speed && list.length < MAX_FALLING) {
        list.push({
          x: 20 + Math.random() * Math.max(1, width - 40), y: -20, v: (40 + Math.random() * 50) * speed,
          r: 13 + Math.random() * 6, c: COLOURS[Math.floor(Math.random() * COLOURS.length)]!, rot: 0,
          vr: still ? 0 : (Math.random() - 0.5) * 2, pop: 0,
        });
      }
      g.clearRect(0, 0, width, HEIGHT);
      g.fillStyle = "#0B0824";
      g.fillRect(0, HEIGHT - 18, width, 18);
      if (!touched.current) {
        g.fillStyle = "rgba(255, 245, 230, .5)";
        g.font = "400 26px 'Bagel Fat One', sans-serif";
        g.textAlign = "center";
        g.fillText("Tap the parols!", width / 2, HEIGHT / 2 + 8);
      }
      for (const o of list) {
        if (o.pop) {
          o.pop += dt;
          g.globalAlpha = Math.max(0, 1 - o.pop * 2);
          g.fillStyle = "#FFC83D";
          g.font = "400 22px 'Bagel Fat One', sans-serif";
          g.textAlign = "center";
          g.fillText("+1", o.x, o.y - (still ? 0 : o.pop * 40));
          g.globalAlpha = 1;
          continue;
        }
        o.y += o.v * dt;
        o.rot += o.vr * dt;
        drawParol(g, o);
      }
      falling.current = list.filter((o) => (o.pop ? o.pop < 0.5 : o.y < HEIGHT + 20));
      raf = window.requestAnimationFrame(frame);
    };
    size();
    // A few parols are already falling when the page opens, so the game is plainly there to play.
    if (falling.current.length === 0) {
      for (let k = 0; k < 4; k++) {
        falling.current.push({
          x: 30 + ((k + 0.5) / 4) * Math.max(1, width - 60), y: 20 + k * 34, v: (40 + Math.random() * 40) * speed,
          r: 14 + Math.random() * 5, c: COLOURS[k % COLOURS.length]!, rot: 0, vr: still ? 0 : (Math.random() - 0.5) * 2, pop: 0,
        });
      }
    }
    const watch = new ResizeObserver(size);
    watch.observe(canvas);
    raf = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(raf);
      watch.disconnect();
    };
  }, [still]);

  const catchOne = (hit: Falling | undefined) => {
    if (!hit) return;
    touched.current = true;
    hit.pop = 0.001;
    setCaught((n) => n + 1);
    play("pop");
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left;
    const py = e.clientY - box.top;
    catchOne(falling.current.find((o) => !o.pop && Math.hypot(o.x - px, o.y - py) < o.r * 1.9));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    const inView = falling.current.filter((o) => !o.pop && o.y > 0 && o.y < HEIGHT);
    catchOne(inView.sort((a, b) => b.y - a.y)[0]);
  };

  return (
    <section className="waitgame" id="waitgame" aria-labelledby="waitgame-title">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="Catch the falling parols: tap them, or press Space to catch the lowest one."
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
      />
      <div>
        <span className="kicker">Play while you wait</span>
        <b id="waitgame-title">Catch the parols</b>
        <p>Tap the falling lanterns before they reach the street. It's just for fun: Tala works the same either way.</p>
        <p className="score">Caught: {caught}</p>
      </div>
    </section>
  );
}
