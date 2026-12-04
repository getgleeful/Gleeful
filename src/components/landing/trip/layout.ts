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
  /** The tap ring around the stone: its diameter in art units and its middle relative to the block's origin (the stone's face, not the jar). */
  ring: { d: 230, dx: 24, dy: -88 },
  depth: { sky: 0.03, pyramids: 0.25, dunes: 0.38, mid: 0.55, canopy: 0.6, near: 0.85, front: 1.15 },
} as const;

/** The stone's start and travel for the screen's shape. Phones: a shorter trip in the middle of the column, so the stone and its tap ring stay inside the frame all the way. */
export const blockSpots = (portrait: boolean) => (portrait ? { x: 1090, travel: 170, ring: 200 } : { x: EGYPT.block.x, travel: EGYPT.block.travel, ring: EGYPT.ring.d });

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

/** One market layer: the camera comes out from under the cloth, so the stall grows a little toward the viewer, nearer things most. At the end the stall falls away behind the orange. */
export function marketLayer(v: View, tw: Tweens, depth: number): Sim {
  const f = focusOf(v, MARKET.focus);
  const base: Sim = { s: 1, x: (ART.w / 2 - f) * v.k, y: 0, o: 1 };
  const e = 1 - tw.marketIn;
  const entry = about(v.W / 2, v.H * 0.58, 1 - (0.08 + 0.2 * depth) * e, 0, v.H * 0.1 * depth * e);
  const hold = about(v.W / 2, v.H * 0.6, 1 + 0.045 * depth * tw.marketDrift);
  const away = about(v.W / 2, v.H * 0.62, 1 - (0.16 + 0.42 * depth) * tw.marketOut, 0, v.H * 0.2 * depth * tw.marketOut);
  return then(then(then(base, entry), hold), away);
}

/* ---------------------------------------------------------------- space ---------------------------------------------------------------- */
export const SPACE = { focus: 800, depth: { sky: 0.03, constellations: 0.1, stars: 0.22, planet: 0.34, system: 0.6 } } as const;
/** Earth, the Moon's orbit and their sizes, in art units. Phones: a smaller orbit in the middle of the screen, under the question. */
export function spaceSpots(portrait: boolean) {
  return portrait ? { earth: [800, 535] as const, R: 118, er: 40, mr: 22 } : { earth: [985, 500] as const, R: 215, er: 70, mr: 34 };
}
/**
 * Where the space diagram's words and sunlight go (art units). The four phase names sit OUTSIDE the Moon's path, past its tap ring, so the
 * Moon never crosses a name; phones stack the two side names in two lines (there is no room beside the orbit). No ray runs through a name.
 * Wide screens: short rays that start right of the caption column. One table for the server-rendered still and the live layout.
 */
export function spaceLabels(portrait: boolean) {
  const sp = spaceSpots(portrait), [ex, ey] = sp.earth, out = 1.7 * sp.mr + (portrait ? 8 : 12);
  const rayY = (i: number) => ey + (portrait ? i * 0.5 : 0.55 + i * 0.3) * sp.R;
  const side = portrait ? ey - 3 : ey + 9;
  return {
    keys: {
      "0": { x: ex + sp.R + out, y: side, anchor: "start", stack: portrait },
      "0.25": { x: ex, y: ey - sp.R - out, anchor: "middle", stack: false },
      "0.5": { x: ex - sp.R - out, y: side, anchor: "end", stack: portrait },
      "0.75": { x: ex, y: ey + sp.R + out + 20, anchor: "middle", stack: false },
    } as Record<string, { x: number; y: number; anchor: "start" | "middle" | "end"; stack: boolean }>,
    rays: [-1, 0, 1].map((i) => ({ x: ex - sp.er - 26, y: rayY(i), show: !(portrait && i === 0) })),
    rayLen: portrait ? 1700 : 250,
    sun: { x: portrait ? 590 : ex - sp.er - 26 - 250, y: rayY(1) + (portrait ? 38 : 42) },
    scale: portrait ? { x: ex + sp.R + 22, y: ey + sp.R + out + 20 } : { x: ex, y: ey + sp.R + out + 64 }, // phones: beside the lowest label, so the bottom is free for Leo and the From Earth view
  };
}
/** The big Moon the orange turns into: the middle of the screen, a fifth of the short side in radius. */
export const bigMoon = (v: View) => ({ x: v.W / 2, y: v.H * (v.portrait ? 0.5 : 0.47), r: Math.min(v.W, v.H) * (v.portrait ? 0.26 : 0.2) });
const geo = (a: number, b: number, t: number) => a * Math.pow(b / a, t);
/**
 * The Earth-and-Moon layer. It starts zoomed in until its Moon (at the full-Moon place, right of Earth) is exactly the big Moon, then pulls
 * back to the whole orbit. On the way out it sinks and fades while the Moon rises to the top of the frame.
 */
export function spaceSystem(v: View, tw: Tweens): Sim {
  const f = focusOf(v, SPACE.focus), sp = spaceSpots(v.portrait), big = bigMoon(v);
  const [qx, qy] = toScreen(v, ART.w / 2, sp.earth[0] + sp.R, sp.earth[1]), bx = (ART.w / 2 - f) * v.k;
  const e = tw.spaceIn, s = geo(big.r / (sp.mr * v.k), 1, e);
  const mx = lerp(big.x, qx + bx, e), my = lerp(big.y, qy, e);
  const m: Sim = { s, x: mx - s * qx, y: my - s * qy, o: 1 };
  const out = tw.spaceOut;
  // Earth, the orbit and the labels fade in once the pull-back is under way (zoomed right in they would be huge), and out again at the end.
  return then(m, { ...about(v.W / 2, v.H * 0.5, 1 - 0.18 * out, 0, v.H * 0.16 * out), o: Math.min(1, Math.max(0, (e - 0.62) / 0.33)) * (1 - out) });
}
/** A star layer: it follows the pull-back a little (far layers least) and drifts sideways for the whole scene. */
export function spaceLayer(v: View, tw: Tweens, depth: number): Sim {
  const sp = spaceSpots(v.portrait), z = geo(bigMoon(v).r / (sp.mr * v.k), 1, tw.spaceIn);
  return about(v.W / 2, v.H / 2, 1 + (z - 1) * depth * 0.16 + 0.05 * depth * tw.spaceDrift, -110 * v.k * depth * tw.spaceDrift, 0);
}
/** Where the Moon is on its orbit (art units) after `turn` of a trip that starts at full Moon (right of Earth) and goes round anticlockwise. */
export function orbitPoint(portrait: boolean, turn: number): [number, number] {
  const sp = spaceSpots(portrait), a = 2 * Math.PI * turn;
  return [sp.earth[0] + sp.R * Math.cos(a), sp.earth[1] - sp.R * Math.sin(a)];
}
/**
 * The Moon as seen from Earth (north of the equator), as an SVG path of its bright part in a circle of radius `r` about 0,0.
 * `age` 0 new, 0.25 first quarter (right half lit), 0.5 full, 0.75 last quarter (left half lit).
 */
export function phasePath(age: number, r: number): string {
  const a = ((age % 1) + 1) % 1, c = Math.cos(2 * Math.PI * a), rx = Math.abs(c) * r, waxing = a < 0.5;
  if (rx > r * 0.999 && c > 0) return ""; // new Moon: nothing lit
  const limb = waxing ? 1 : 0; // the lit limb: right when waxing, left when waning
  const bulge = c < 0 ? limb : 1 - limb; // gibbous: the terminator bulges to the dark side; crescent: it curves back toward the limb
  return `M0 ${-r} A${r} ${r} 0 0 ${limb} 0 ${r} A${rx.toFixed(2)} ${r} 0 0 ${bulge} 0 ${-r} Z`;
}

/* ---------------------------------------------------------------- storybook ---------------------------------------------------------------- */
/** The open book, in art units: the right page holds the 1600 x 1000 picture with a paper margin; the left page mirrors it. */
export const BOOK = { focus: 800, margin: 60, spine: 40, cx: -80, cy: 500, w: 3540, h: 1180, wood: "#C39A6B" } as const;
/** How wide the open book is on screen (share of the width) when the drawn book hands over to the 3D one on the desk. */
export const bookWidth = (v: View, dissolve: number) => (v.portrait ? 0.8 : 0.6) * (1 - 0.14 * dissolve);
export function storySpots(portrait: boolean) {
  return portrait
    ? { moon: [905, 150, 56] as const, drop: -290, scale: 0.92, dog: 800, fox: [600, 905] as const, mia: false }
    : { moon: [1215, 210, 80] as const, drop: 90, scale: 1.75, dog: 880, fox: [300, 1100] as const, mia: false };
}
/** The book layer: the page fills the screen, pulls back a little (edges, Mia), leans toward the dog, then pulls back until the whole open book lies small on the desk. */
export function bookSim(v: View, tw: Tweens): Sim {
  const f = focusOf(v, BOOK.focus), sp = storySpots(v.portrait);
  const base: Sim = { s: 1, x: (ART.w / 2 - f) * v.k, y: 0, o: 1 };
  const pull = about(v.W / 2, v.H / 2, 1 - 0.15 * tw.bookPull);
  const [dx, dy] = toScreen(v, f, sp.dog, 800 + sp.drop - 60);
  const read = about(dx, dy, 1 + 0.035 * tw.bookDrift + 0.07 * (tw.look - tw.storyOut * tw.look));
  const a = then(then(base, pull), read);
  if (tw.storyOut <= 0) return a;
  const [qx, qy] = toScreen(v, ART.w / 2, BOOK.cx, BOOK.cy), sF = (bookWidth(v, tw.dissolve) * v.W) / (BOOK.w * v.k), u = tw.storyOut;
  const s = geo(a.s, sF, u), cx = lerp(a.s * qx + a.x, v.W / 2, u), cy = lerp(a.s * qy + a.y, v.H / 2, u);
  return { s, x: cx - s * qx, y: cy - s * qy, o: 1 - tw.dissolve };
}
/** Mia stands in front of the page, bottom right: she steps in with the first pull-back and is gone before the last one ends (she must never be on screen with the 3D Mia). */
export function readerSim(v: View, tw: Tweens): Sim {
  const inn = 1 - tw.bookPull, out = Math.min(1, tw.storyOut * 2.2);
  return { s: 1 + 0.25 * out, x: v.W * (0.3 * inn + 0.5 * out), y: v.H * (0.5 * inn + 0.7 * out), o: 1 };
}

export const css = (m: Sim) => `matrix(${m.s.toFixed(5)},0,0,${m.s.toFixed(5)},${m.x.toFixed(2)},${m.y.toFixed(2)})`;

/** Where the market's things stand, in art units. Portrait stacks the crate above the baskets so the question, the oranges and the baskets fit one phone screen. */
export function marketSpots(portrait: boolean) {
  return portrait
    ? { crate: [800, 548] as const, baskets: [[664, 648], [800, 648], [936, 648]] as const, scale: 0.8, mia: { x: 960, top: 322, s: 0.9 }, eq: [800, 931] as const, stand: true, drop: 132 }
    : { crate: [452, 630] as const, baskets: [[770, 598], [985, 598], [1200, 598]] as const, scale: 1.4, mia: { x: 1442, top: 212, s: 1.3 }, eq: [985, 478] as const, stand: false, drop: 110 };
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
