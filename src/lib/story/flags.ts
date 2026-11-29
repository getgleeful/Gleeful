/**
 * Simplified pretend flags, as DATA. Own work, nothing downloaded: each flag is a list of plain shapes (stripes, discs,
 * stars, bars, lines) in a 3 x 2 box, drawn on-device onto a canvas (drawVisual.ts). No remote assets.
 *
 * Honesty: these are TODAY's flags, simplified, and a flag with a detailed coat of arms or emblem (Spain, Mexico, Portugal,
 * Egypt) shows a plain stand-in for it (`simplified: true`). The label under every flag says so. A flag from the time of
 * the story is not claimed: the label says "as it looks today".
 */
export const FLAG_W = 3;
export const FLAG_H = 2;

export type Shape =
  | { k: "rect"; x: number; y: number; w: number; h: number; c: string }
  | { k: "disc"; x: number; y: number; r: number; c: string }
  | { k: "star"; x: number; y: number; r: number; c: string }
  | { k: "tri"; p: [number, number, number, number, number, number]; c: string }
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; w: number; c: string }
  | { k: "sun"; x: number; y: number; r: number; rays: number; c: string };

export interface Flag {
  /** Visual id: `flag_<name>`. */
  id: string;
  /** Plain name, for the accessible label. */
  name: string;
  /** Background colour of the whole box, then `shapes` are painted in order. */
  bg: string;
  shapes: readonly Shape[];
  /** True when the real flag has a detailed emblem that is drawn here as a plain stand-in. */
  simplified: boolean;
}

const hStripes = (colors: readonly string[], weights?: readonly number[]): Shape[] => {
  const w = weights ?? colors.map(() => 1);
  const total = w.reduce((a, b) => a + b, 0);
  let y = 0;
  return colors.map((c, i) => { const h = (FLAG_H * w[i]) / total; const s: Shape = { k: "rect", x: 0, y, w: FLAG_W, h, c }; y += h; return s; });
};
const vStripes = (colors: readonly string[]): Shape[] =>
  colors.map((c, i) => ({ k: "rect", x: (FLAG_W / colors.length) * i, y: 0, w: FLAG_W / colors.length, h: FLAG_H, c }));

/** 50 small stars in the 9-row grid of the US canton (rows of 6 and 5 alternate). */
const usStars = (): Shape[] => {
  const out: Shape[] = [];
  const cw = 1.2, ch = (7 / 13) * FLAG_H; // canton: 40% of the width, 7 of 13 stripes tall
  for (let row = 0; row < 9; row++) {
    const n = row % 2 === 0 ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const x = (cw / 12) * (row % 2 === 0 ? 1 + i * 2 : 2 + i * 2);
      const y = (ch / 10) * (row + 1);
      out.push({ k: "star", x, y, r: 0.045, c: "#ffffff" });
    }
  }
  return out;
};

const RED = "#d62839", BLUE = "#1f4e9c", NAVY = "#1b2a6b", WHITE = "#ffffff", YELLOW = "#ffc72c", GREEN = "#1f8a4c", BLACK = "#1a1a1a", ORANGE = "#ff9933";

export const FLAGS: readonly Flag[] = [
  { id: "flag_spain", name: "Spain", bg: RED, simplified: true,
    shapes: [{ k: "rect", x: 0, y: 0.5, w: FLAG_W, h: 1, c: YELLOW }, { k: "rect", x: 0.62, y: 0.78, w: 0.34, h: 0.44, c: "#8b1d2c" }, { k: "rect", x: 0.62, y: 0.78, w: 0.34, h: 0.06, c: "#c8963c" }, { k: "disc", x: 0.79, y: 1.02, r: 0.07, c: YELLOW }] },
  { id: "flag_philippines", name: "the Philippines", bg: BLUE, simplified: false,
    shapes: [{ k: "rect", x: 0, y: 1, w: FLAG_W, h: 1, c: RED }, { k: "tri", p: [0, 0, 0, FLAG_H, 1.73, 1], c: WHITE },
      { k: "sun", x: 0.58, y: 1, r: 0.2, rays: 8, c: YELLOW },
      { k: "star", x: 0.16, y: 0.3, r: 0.12, c: YELLOW }, { k: "star", x: 0.16, y: 1.7, r: 0.12, c: YELLOW }, { k: "star", x: 1.3, y: 1, r: 0.12, c: YELLOW }] },
  { id: "flag_united_states", name: "the United States", bg: WHITE, simplified: false,
    shapes: [...hStripes(Array.from({ length: 13 }, (_, i) => (i % 2 === 0 ? RED : WHITE))), { k: "rect", x: 0, y: 0, w: 1.2, h: (7 / 13) * FLAG_H, c: NAVY }, ...usStars()] },
  { id: "flag_japan", name: "Japan", bg: WHITE, simplified: false, shapes: [{ k: "disc", x: 1.5, y: 1, r: 0.6, c: "#bc002d" }] },
  { id: "flag_united_kingdom", name: "the United Kingdom", bg: NAVY, simplified: false,
    shapes: [
      { k: "line", x1: 0, y1: 0, x2: FLAG_W, y2: FLAG_H, w: 0.34, c: WHITE }, { k: "line", x1: 0, y1: FLAG_H, x2: FLAG_W, y2: 0, w: 0.34, c: WHITE },
      { k: "line", x1: 0, y1: 0, x2: FLAG_W, y2: FLAG_H, w: 0.14, c: RED }, { k: "line", x1: 0, y1: FLAG_H, x2: FLAG_W, y2: 0, w: 0.14, c: RED },
      { k: "rect", x: 1.25, y: 0, w: 0.5, h: FLAG_H, c: WHITE }, { k: "rect", x: 0, y: 0.75, w: FLAG_W, h: 0.5, c: WHITE },
      { k: "rect", x: 1.34, y: 0, w: 0.32, h: FLAG_H, c: RED }, { k: "rect", x: 0, y: 0.84, w: FLAG_W, h: 0.32, c: RED }] },
  { id: "flag_france", name: "France", bg: WHITE, simplified: false, shapes: vStripes([BLUE, WHITE, RED]) },
  { id: "flag_mexico", name: "Mexico", bg: WHITE, simplified: true,
    shapes: [...vStripes([GREEN, WHITE, RED]), { k: "disc", x: 1.5, y: 1, r: 0.3, c: "#9c7a3c" }, { k: "disc", x: 1.5, y: 1, r: 0.2, c: "#6fa05a" }] },
  { id: "flag_portugal", name: "Portugal", bg: RED, simplified: true,
    shapes: [{ k: "rect", x: 0, y: 0, w: 1.2, h: FLAG_H, c: "#0a6b2f" }, { k: "disc", x: 1.2, y: 1, r: 0.42, c: YELLOW }, { k: "disc", x: 1.2, y: 1, r: 0.3, c: RED }, { k: "rect", x: 1.08, y: 0.86, w: 0.24, h: 0.28, c: WHITE }] },
  { id: "flag_netherlands", name: "the Netherlands", bg: WHITE, simplified: false, shapes: hStripes(["#ae1c28", WHITE, "#21468b"]) },
  { id: "flag_germany", name: "Germany", bg: BLACK, simplified: false, shapes: hStripes([BLACK, "#dd0000", "#ffce00"]) },
  { id: "flag_italy", name: "Italy", bg: WHITE, simplified: false, shapes: vStripes(["#009246", WHITE, "#ce2b37"]) },
  { id: "flag_china", name: "China", bg: "#de2910", simplified: false,
    shapes: [{ k: "star", x: 0.5, y: 0.5, r: 0.3, c: YELLOW }, { k: "star", x: 1.0, y: 0.2, r: 0.1, c: YELLOW }, { k: "star", x: 1.2, y: 0.42, r: 0.1, c: YELLOW }, { k: "star", x: 1.2, y: 0.72, r: 0.1, c: YELLOW }, { k: "star", x: 1.0, y: 0.94, r: 0.1, c: YELLOW }] },
  { id: "flag_india", name: "India", bg: WHITE, simplified: true,
    shapes: [{ k: "rect", x: 0, y: 0, w: FLAG_W, h: FLAG_H / 3, c: ORANGE }, { k: "rect", x: 0, y: (FLAG_H * 2) / 3, w: FLAG_W, h: FLAG_H / 3, c: "#138808" }, { k: "disc", x: 1.5, y: 1, r: 0.28, c: "#000080" }, { k: "disc", x: 1.5, y: 1, r: 0.23, c: WHITE }, { k: "disc", x: 1.5, y: 1, r: 0.05, c: "#000080" }] },
  { id: "flag_egypt", name: "Egypt", bg: WHITE, simplified: true,
    shapes: [...hStripes([RED, WHITE, BLACK]), { k: "disc", x: 1.5, y: 1, r: 0.2, c: "#c09300" }] },
  { id: "flag_greece", name: "Greece", bg: BLUE, simplified: false,
    shapes: [...hStripes(Array.from({ length: 9 }, (_, i) => (i % 2 === 0 ? "#0d5eaf" : WHITE))), { k: "rect", x: 0, y: 0, w: (FLAG_H * 5) / 9, h: (FLAG_H * 5) / 9, c: "#0d5eaf" },
      { k: "rect", x: ((FLAG_H * 5) / 9) / 2 - 0.05, y: 0, w: 0.1, h: (FLAG_H * 5) / 9, c: WHITE }, { k: "rect", x: 0, y: ((FLAG_H * 5) / 9) / 2 - 0.05, w: (FLAG_H * 5) / 9, h: 0.1, c: WHITE }] },
  { id: "flag_russia", name: "Russia", bg: WHITE, simplified: false, shapes: hStripes([WHITE, "#0039a6", "#d52b1e"]) },
];

export const FLAG_BY_ID: ReadonlyMap<string, Flag> = new Map(FLAGS.map((f) => [f.id, f]));
