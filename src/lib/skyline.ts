// The plaza's skyline: bahay na bato with lit capiz windows, a bell tower in the middle, and a
// parol in some windows. Drawn from a fixed seed, so every visit shows the same street.

export type House = { x: number; y: number; w: number; h: number; fill: string; roofPeak: number };
export type Pane = { x: number; y: number; lit: boolean; opacity: number; parol: string | null; blinkSeconds: number };
export type Skyline = { houses: House[]; panes: Pane[]; tower: { x: number; width: number } };

const WIDTH = 1200;
const GROUND = 280;
const WALLS = ["#2A1F66", "#33287A", "#251B5A", "#3B2E8A"];
const PAROLS = ["#FF4D8D", "#22CDB8", "#FFC83D"];

export function buildSkyline(seed = 7): Skyline {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)] as T;
  const houses: House[] = [];
  const panes: Pane[] = [];
  const tower = { x: 560, width: 80 };
  let x = -20;
  while (x < WIDTH + 20) {
    const w = 90 + rnd() * 80;
    const h = 110 + rnd() * 90;
    const y = GROUND - h;
    const fill = pick(WALLS);
    if (x + w > tower.x - 20 && x < tower.x + tower.width + 20) {
      x = tower.x + tower.width + 24;
      continue;
    }
    houses.push({ x, y, w, h, fill, roofPeak: y - 26 - rnd() * 14 });
    const rows = Math.floor((h - 30) / 38);
    const cols = Math.floor(w / 34);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const lit = rnd() > 0.3;
        const opacity = lit ? Number((0.65 + rnd() * 0.35).toFixed(2)) : 1;
        const parol = lit && rnd() > 0.82 ? pick(PAROLS) : null;
        const blinkSeconds = parol ? Number((1.5 + rnd() * 2).toFixed(1)) : 0;
        panes.push({ x: x + 12 + k * 32, y: y + 16 + r * 38, lit, opacity, parol, blinkSeconds });
      }
    }
    x += w + 6 + rnd() * 10;
  }
  return { houses, panes, tower };
}
