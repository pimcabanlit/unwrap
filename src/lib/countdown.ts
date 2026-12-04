// The top bar's countdown to Noche Buena: midnight starting Dec 25, 2026, Manila time (UTC+8),
// whatever the visitor's time zone (docs/look-and-feel.md, The top bar).

/** Midnight on Dec 25, 2026 in Manila, as a UTC instant. */
export const NOCHE_BUENA_MS = Date.UTC(2026, 11, 24, 16, 0, 0);

export type Countdown =
  | { mode: "counting"; days: number; hours: number; minutes: number; seconds: number }
  | { mode: "pasko" };

export function countdownAt(nowMs: number): Countdown {
  const left = Math.floor((NOCHE_BUENA_MS - nowMs) / 1000);
  if (!Number.isFinite(left) || left <= 0) return { mode: "pasko" };
  return {
    mode: "counting",
    days: Math.floor(left / 86400),
    hours: Math.floor((left % 86400) / 3600),
    minutes: Math.floor((left % 3600) / 60),
    seconds: left % 60,
  };
}

export const pad2 = (n: number): string => String(n).padStart(2, "0");
