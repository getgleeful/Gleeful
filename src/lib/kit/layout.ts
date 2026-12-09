/**
 * Where each thing stands on the show table. Pure numbers decided by code (the model never sends a position), in metres,
 * relative to the middle of the table top: x to the right, z toward the child, y up from the table top.
 */
import type { KitSpec } from "./spec";

export interface Placed { key: string; itemIndex: number; x: number; y: number; z: number; size: number; dim: boolean; big?: boolean; hidden?: boolean }
export interface Mat { key: string; x: number; z: number; r: number; label?: string; /** the tray the undealt things wait on */ pile?: boolean }
export const TABLE = { w: 2.0, d: 0.9, top: 0.8 } as const;
const HALF = TABLE.w / 2 - 0.12;
/** Middle of the tray the undealt things wait on. Its widest row must stay on the table (tests/kit.test.ts). */
const PILE_X = -0.62;

const even = (n: number, span: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -span / 2 + (span * i) / (n - 1)));

/** Rows like low bleachers: each row behind sits a little higher, so every thing can be seen and tapped. */
function rows(n: number, maxCols: number, span: number, size: number): { x: number; y: number; z: number }[] {
  const cols = Math.min(maxCols, n), r = Math.ceil(n / cols);
  const out: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols), inRow = row === r - 1 ? n - cols * (r - 1) : cols;
    const xs = even(inRow, Math.min(span, (inRow - 1) * size * 1.12));
    const fromFront = r - 1 - row; // the first row counted is at the back, like reading a page top to bottom
    out.push({ x: xs[i - row * cols], y: fromFront * size * 0.62, z: 0.18 - fromFront * 0.2 });
  }
  return out;
}

export function layoutKit(spec: KitSpec, state: { counted: number; dealt: number; placed: number[] }): { things: Placed[]; mats: Mat[] } {
  if (spec.move === "count") {
    // Up to 7 stand in one row on the table, so nothing floats in front of the tutor for the small counts young children get.
    const cols = spec.n <= 7 ? spec.n : spec.n <= 12 ? Math.ceil(spec.n / 2) : Math.ceil(spec.n / 3);
    const size = Math.min(0.3, (HALF * 2) / (cols * 1.12));
    const at = rows(spec.n, cols, HALF * 2 - size, size);
    return { mats: [], things: at.map((p, i) => ({ key: `c${i}`, itemIndex: 0, ...p, size, dim: i >= state.counted })) };
  }
  if (spec.move === "share") {
    // The pile waits on the left; the groups' mats are on the right. Dealt things stack two across on their mat.
    const size = spec.n > 16 ? 0.13 : 0.16;
    const span = Math.min(1.05, (spec.groups - 1) * 0.33);
    const shift = Math.min(0.32, TABLE.w / 2 - 0.02 - span / 2 - size * 0.92); // the right-hand group never hangs off the table
    const gx = even(spec.groups, span).map((x) => x + shift);
    const r = Math.min(0.17, gx.length > 1 ? (gx[1] - gx[0]) / 2 - 0.012 : 0.17);
    const mats = gx.map((x, g) => ({ key: `g${g}`, x, z: 0.16, r }));
    const things: Placed[] = [];
    const dealtCount = state.dealt * spec.groups, waiting = spec.n - dealtCount;
    const pile = rows(waiting, Math.min(4, Math.max(1, waiting)), size * 3, size);
    for (let i = 0; i < spec.n; i++) {
      if (i < dealtCount) {
        const g = i % spec.groups, k = Math.floor(i / spec.groups), narrow = r < size * 0.9;
        things.push({ key: `s${i}`, itemIndex: 0, x: gx[g] + (narrow ? 0 : k % 2 ? size * 0.42 : -size * 0.42), y: (narrow ? k : Math.floor(k / 2)) * size * 0.6, z: 0.2, size, dim: false });
      } else {
        const p = pile[i - dealtCount];
        things.push({ key: `s${i}`, itemIndex: 0, x: p.x + PILE_X, y: p.y, z: p.z - 0.1, size, dim: false });
      }
    }
    return { mats: [{ key: "pile", x: PILE_X, z: 0.0, r: 0.3, pile: true }, ...mats], things };
  }
  // Two groups stand wide enough apart that their name signs clear the tutor in the middle.
  const bx = even(spec.bins.length, spec.bins.length === 2 ? 1.16 : 1.36);
  const mats = bx.map((x, b) => ({ key: `b${b}`, x, z: -0.1, r: spec.bins.length === 2 ? 0.34 : 0.3, label: spec.bins[b] }));
  const current = state.placed.indexOf(-1);
  const things: Placed[] = spec.items.map((it, i) => {
    const bin = state.placed[i];
    if (bin >= 0) {
      const mine = spec.items.map((_, j) => j).filter((j) => state.placed[j] === bin);
      const k = mine.indexOf(i), xs = even(mine.length, Math.min(0.5, (mine.length - 1) * 0.24));
      return { key: `t${i}`, itemIndex: i, x: bx[bin] + xs[k], y: 0, z: 0.0 + (k % 2) * 0.07, size: 0.27, dim: false };
    }
    // The thing being asked about stands big at the front; the ones still to come wait out of sight.
    return { key: `t${i}`, itemIndex: i, x: 0, y: 0, z: 0.3, size: 0.46, dim: false, big: i === current, hidden: i !== current };
  });
  return { mats, things };
}
