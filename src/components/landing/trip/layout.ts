/**
 * The field trip's camera maths (pure; tests/trip.test.ts). Every scene is drawn in one art box (1600 x 1000) that covers the stage
 * ("slice"), in layers at different depths. The camera is a similarity transform per layer: a scale about a point on the screen plus a
 * shift, and nearer layers get more of both, so the foreground moves faster than the far distance (parallax) while one visible object
 * (the chalk pyramid, the market cloth) carries the eye from one scene into the next.
 */
import { lerp, type Tweens } from "./timeline";

export const ART = { w: 1600, h: 1000 } as const;

export type View = { W: number; H: number; k: number; portrait: boolean };
/** `portrait` uses the same threshold as the 3D camera (CameraRig), so the page and the canvas always agree. */
export const view = (W: number, H: number): View => ({ W, H, k: Math.max(W / ART.w, H / ART.h), portrait: W / H < 0.9 });

/** A similarity on screen pixels: X' = s * X + (x, y). `o` is the layer's opacity. */
export type Sim = { s: number; x: number; y: number; o: number };
const about = (ax: number, ay: number, s: number, dx = 0, dy = 0): Sim => ({ s, x: ax * (1 - s) + dx, y: ay * (1 - s) + dy, o: 1 });
/** b after a. */
const then = (a: Sim, b: Sim): Sim => ({ s: a.s * b.s, x: b.s * a.x + b.x, y: b.s * a.y + b.y, o: a.o * b.o });

/** Egypt, in art units. The main pyramid has the same proportions as the chalk drawing on the classroom board (5 wide, 3 tall). */
export const EGYPT = {
  /** Art x that sits in the middle of a phone screen (the pyramid and the stone are stacked in that column). */
  focus: 1010,
  pyramid: { cx: 1010, apexY: 330, baseY: 560, halfW: 191.7 },
  /** The market canopy's cloth: a flat striped panel, so when the camera reaches it the cloth can fill the view edge to edge. */
  cloth: { x: 1300, y: 392, w: 200, h: 120, stripe: 20 },
  /** Where the stone starts (its sledge's middle on the sand) and how far it travels left as the visitor scrolls. */
  block: { x: 1110, y: 800, travel: 230, scale: 1.4 },
  depth: { sky: 0.03, pyramids: 0.25, dunes: 0.38, mid: 0.55, canopy: 0.6, near: 0.85, front: 1.15 },
} as const;

export const MARKET = {
  focus: 800,
  /** The awning's stripes (art units) and the y of its lower edge. */
  awning: { stripe: 64, bottom: 190 },
  depth: { back: 0.06, shelf: 0.22, tutor: 0.42, counter: 0.5, awning: 1, front: 1.2 },
} as const;

/** Screen position of an art point when the layer is at rest. */
export const toScreen = (v: View, focus: number, ax: number, ay: number): [number, number] => [(ax - focus) * v.k + v.W / 2, (ay - ART.h / 2) * v.k + v.H / 2];
const focusOf = (v: View, f: number) => (v.portrait ? f : ART.w / 2);

/**
 * Where the chalk pyramid sits on the screen at the hand-over from the 3D board to the drawn scene: its height as a share of the screen
 * height and the height of its middle. The 3D camera ends its move exactly here (CameraRig reads `fx.tripAlign`), and the stone pyramid
 * starts its pull-back from exactly here. Portrait: the board is wide and the screen is tall, so the drawing spans most of the width.
 */
export function align(v: View): { hFrac: number; cyFrac: number; h: number; w: number; cx: number; cy: number } {
  const hFrac = v.portrait ? (0.84 * v.W) / (5 / 3) / v.H : 0.42;
  const cyFrac = v.portrait ? 0.665 : 0.57;
  const h = hFrac * v.H;
  return { hFrac, cyFrac, h, w: h * (5 / 3), cx: v.W / 2, cy: cyFrac * v.H };
}

/** One Egypt layer at this frame: the pull-back from the pyramid, a slow push while the shot holds, then the move into the canopy. */
export function egyptLayer(v: View, tw: Tweens, depth: number): Sim {
  const f = focusOf(v, EGYPT.focus), D = EGYPT.depth, P = EGYPT.pyramid;
  const base: Sim = { s: 1, x: (ART.w / 2 - f) * v.k, y: 0, o: 1 };
  // Entry: at tw.egyptIn = 0 the pyramid layer puts the stone pyramid exactly on the chalk one.
  const a = align(v);
  const [psx, psy] = toScreen(v, f, P.cx, (P.apexY + P.baseY) / 2);
  const sp0 = a.h / ((P.baseY - P.apexY) * v.k);
  const r = depth / D.pyramids, e = 1 - tw.egyptIn;
  const extra = depth > D.pyramids ? 0.25 : 0;
  const entry = about(psx, psy, Math.max(0.2, 1 + (sp0 - 1 + extra) * r * e), (a.cx - psx) * r * e, (a.cy - psy) * r * e);
  // Hold: a slow push toward the right of the frame, so the scenery keeps moving while the caption changes.
  const h = tw.egyptDrift;
  const hold = about(v.W * 0.62, v.H * 0.56, 1 + 0.07 * depth * h, -34 * v.k * depth * h, 0);
  // Exit: toward the canopy. The canopy layer ends with its cloth covering the whole screen.
  const cover = clothCover(v);
  const rc = depth / D.canopy, z = tw.egyptOut;
  // Where the cloth's middle is on screen just before the move (the drift has finished by then).
  const C = EGYPT.cloth, [c0x, c0y] = toScreen(v, ART.w / 2, C.x + C.w / 2, C.y + C.h / 2), cs = canopyHold(v);
  const ccx = cs.s * c0x + cs.x, ccy = cs.s * c0y + cs.y;
  const exit = about(ccx, ccy, 1 + (cover - 1) * rc * z, (v.W / 2 - ccx) * rc * z, (v.H / 2 - ccy) * rc * z);
  const m = then(then(then(base, entry), hold), exit);
  // Layers nearer than the canopy pass the camera: they fade as they grow past it. The veil hides Egypt until the board opens.
  if (depth > D.canopy) m.o = 1 - Math.min(1, Math.max(0, (m.s - 2.2) / 2.4));
  return m;
}
/** The canopy layer's transform at the end of the hold (drift = 1): where the cloth is when the camera starts toward it. */
function canopyHold(v: View): Sim {
  const depth = EGYPT.depth.canopy;
  const base: Sim = { s: 1, x: (ART.w / 2 - focusOf(v, EGYPT.focus)) * v.k, y: 0, o: 1 };
  return then(base, about(v.W * 0.62, v.H * 0.56, 1 + 0.07 * depth, -34 * v.k * depth, 0));
}

/** How much the canopy layer must grow for its cloth panel to cover the screen (with a margin). */
export function clothCover(v: View): number {
  const C = EGYPT.cloth, hold = 1 + 0.07 * EGYPT.depth.canopy;
  return 1.14 * Math.max(v.W / (C.w * v.k * hold), v.H / (C.h * v.k * hold));
}

/**
 * The market awning. At the hand-over (tw.marketIn = 0) it is scaled up until its stripes are exactly as wide as the Egypt cloth's
 * stripes at their largest, with a coral stripe starting at the same screen x, so swapping one cloth for the other shows nothing.
 * Then it lifts to its place across the top of the stall.
 */
export function awningSim(v: View, tw: Tweens): Sim {
  const f = focusOf(v, MARKET.focus), bx = (ART.w / 2 - f) * v.k;
  const eStripe = EGYPT.cloth.stripe * v.k * (1 + 0.07 * EGYPT.depth.canopy) * clothCover(v); // px, at the end of the Egypt move
  const s0 = eStripe / (MARKET.awning.stripe * v.k);
  // Egypt: the cloth's middle is at the screen's middle, and its left edge (a coral stripe's start) is half a cloth to the left.
  const xe = v.W / 2 - (EGYPT.cloth.w / 2 / EGYPT.cloth.stripe) * eStripe;
  // Awning: coral stripes start at art x = 2 * stripe * j. Pick the j that keeps the awning nearest to centred.
  const X = (ax: number) => (ax - ART.w / 2) * v.k + v.W / 2; // the layer's own (unshifted) layout
  const centred = (v.W / 2) * (1 - s0);
  const period = 2 * MARKET.awning.stripe;
  const j = Math.round(((xe - centred) / s0 - v.W / 2) / (v.k * period) + ART.w / 2 / period);
  const x0 = xe - s0 * X(period * j);
  const y0 = 1.06 * v.H - s0 * ((MARKET.awning.bottom - 100 - ART.h / 2) * v.k + v.H / 2); // the plain cloth (above the shaded hem and the valance) reaches past the bottom of the screen
  const m = tw.marketIn;
  return { s: lerp(s0, 1, m), x: lerp(x0, bx, m), y: lerp(y0, 0, m), o: 1 };
}

/** One market layer: the camera comes out from under the cloth, so the stall grows a little toward the viewer, nearer things most. */
export function marketLayer(v: View, tw: Tweens, depth: number): Sim {
  const f = focusOf(v, MARKET.focus);
  const base: Sim = { s: 1, x: (ART.w / 2 - f) * v.k, y: 0, o: 1 };
  const e = 1 - tw.marketIn;
  const entry = about(v.W / 2, v.H * 0.58, 1 - (0.08 + 0.2 * depth) * e, 0, v.H * 0.1 * depth * e);
  const hold = about(v.W / 2, v.H * 0.6, 1 + 0.045 * depth * tw.marketDrift);
  return then(then(base, entry), hold);
}

export const css = (m: Sim) => `matrix(${m.s.toFixed(5)},0,0,${m.s.toFixed(5)},${m.x.toFixed(2)},${m.y.toFixed(2)})`;

/** Where the market's things stand, in art units. Portrait stacks the crate above the baskets so the question, the oranges and the baskets fit one phone screen. */
export function marketSpots(portrait: boolean) {
  return portrait
    ? { crate: [800, 548] as const, baskets: [[664, 648], [800, 648], [936, 648]] as const, scale: 0.8, mia: { x: 960, top: 322, s: 0.9 }, eq: [800, 958] as const, stand: true, drop: 132 }
    : { crate: [452, 630] as const, baskets: [[770, 598], [985, 598], [1200, 598]] as const, scale: 1.4, mia: { x: 1442, top: 212, s: 1.3 }, eq: [985, 452] as const, stand: false, drop: 64 };
}
/** An orange's place in the crate pile (3 rows of 4; the top row leaves first) and in its basket (three in a row, the fourth on top), relative to the crate / basket origin. */
export const crateSlot = (i: number): [number, number] => [-66 + (i % 4) * 44, -84 + Math.floor(i / 4) * 30];
export const BASKET_SLOTS: readonly (readonly [number, number])[] = [[-41, 6], [41, 6], [0, 9], [0, -27]];
/** Where orange `i` is (art units) when it is `t` of the way from the crate to its basket: a hop along an arc. */
export function orangePos(portrait: boolean, i: number, t: number, basket: number, slot: number): [number, number] {
  const sp = marketSpots(portrait), [cx, cy] = crateSlot(i), [bx, by] = BASKET_SLOTS[slot % BASKET_SLOTS.length];
  const x0 = sp.crate[0] + cx * sp.scale, y0 = sp.crate[1] + cy * sp.scale;
  const x1 = sp.baskets[basket][0] + bx * sp.scale, y1 = sp.baskets[basket][1] + by * sp.scale;
  const e = t * t * (3 - 2 * t);
  return [lerp(x0, x1, e), lerp(y0, y1, e) - Math.sin(Math.PI * e) * (portrait ? 70 : 130)];
}
