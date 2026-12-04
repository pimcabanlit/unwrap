// The gift's fixed palettes. content.json picks one by name; the agent never
// writes a colour. docs/look-and-feel.md ("The gift has its own palette") and
// docs/data-dictionary.md (the `palette` slot) list them; tests/palettes.test.mjs
// checks their contrast.
//   background: the page
//   primary:    the title, rings and highlights (large text on background, 3:1 or more)
//   accent:     a second colour for the game and decorations
//   text:       body text on background (4.5:1 or more)
export const PALETTES = Object.freeze({
  "noche-buena": Object.freeze({ background: "#3A1013", primary: "#F2C14E", accent: "#2F6B47", text: "#FFF4E0" }),
  parol: Object.freeze({ background: "#241052", primary: "#FFC83D", accent: "#FF4D8D", text: "#FFF5E6" }),
  snowfall: Object.freeze({ background: "#E8F1F8", primary: "#1D4E7A", accent: "#C8352C", text: "#14233A" }),
  sunny: Object.freeze({ background: "#FFF1C9", primary: "#A63A0B", accent: "#2A8A50", text: "#3B2412" }),
  midnight: Object.freeze({ background: "#0B1530", primary: "#9FD3FF", accent: "#FFC83D", text: "#EEF3FF" }),
});

export const PALETTE_NAMES = Object.freeze(Object.keys(PALETTES));

// Used when content.json names no known palette (the build check refuses that
// before a gift is ready, so this only matters for a broken preview).
export const DEFAULT_PALETTE = "noche-buena";
