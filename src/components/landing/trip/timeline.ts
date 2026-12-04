/**
 * The field trip's timeline (founder brief, 5 Dec 2026): ONE scroll progress value `p` (0 to 1 over the whole story) drives the camera,
 * the scenery, the light and the captions. Everything here is a pure function of `p`: scrolling up retraces the same path, and a fast
 * flick lands on the right scene with the right caption and object state, because nothing depends on time or on the previous frame.
 * No DOM in this file (tests/trip.test.ts reads it).
 *
 * Percentages are of the full story (classroom, Egypt, market, space, storybook, classroom). The first checkpoint builds the story up to
 * the end of the market (STORY_END); the later scenes slot in after it without moving these numbers.
 */
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Progress of `p` through [a, b], clamped to 0..1. */
export const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
export const easeIn = (t: number) => t * t * t;
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** How many screens of scrolling the full story takes (1% of the story = SCREENS / 100 screens). */
export const SCREENS = 12;
/** Where the built story ends for now (the market's last frame). */
export const STORY_END = 0.48;

/** Every tween window, in story progress. One table, so the brief's percentages are easy to retune. */
export const T = {
  heroOut: [0.008, 0.036],     // the headline and actions leave first (they are the nearest layer)
  dolly: [0.012, 0.066],       // the 3D camera moves to the chalkboard
  veilIn: [0.067, 0.078],      // the drawn board takes over from the 3D board (same picture, so nothing shows)
  iris: [0.08, 0.122],         // the desert opens through the chalk pyramid
  chalkOut: [0.094, 0.126],    // the chalk lines fade as the stone pyramid stands in their place
  egyptIn: [0.084, 0.142],     // pull back from the pyramid to the wide Giza shot
  egyptCapIn: [0.122, 0.142],
  block: [0.15, 0.236],        // the stone slides along the wet sand
  egyptCapOut: [0.238, 0.252],
  egyptOut: [0.246, 0.288],    // move toward the market canopy until its cloth fills the view
  swap: 0.29,                  // the cloth now belongs to the market stall (same stripes, same colours)
  marketIn: [0.296, 0.342],    // the cloth lifts and the market is under it
  marketCapIn: [0.326, 0.346],
  oranges: [0.352, 0.45],      // 12 oranges, one at a time
  equation: [0.456, 0.468],    // after a pause to count: 12 ÷ 3 = 4
} as const;

export type SceneId = "classroom" | "egypt" | "market";
/** Which scene owns the frame (its caption is the live one and its controls can be used). */
export function sceneAt(p: number): SceneId {
  if (p < T.iris[0]) return "classroom";
  if (p < T.swap) return "egypt";
  return "market";
}
/** The sound engine's beat numbers (src/lib/sound/config.ts): 1 classroom, 2 the past, 3 the market. */
export const beatOf = (s: SceneId) => (s === "classroom" ? 1 : s === "egypt" ? 2 : 3);

export const MATH = { total: 12, baskets: 3, each: 4 } as const;

export type OrangeState = {
  /** 0 = still in the crate, 1 = resting in its basket; in between it is in the air. */
  t: number;
  /** Which basket it goes to (orange i goes to basket i mod 3) and its slot there (0..3). */
  basket: number;
  slot: number;
};
/**
 * Where every orange is at story progress `p`. One orange moves at a time (windows never overlap), in order: basket 1, 2, 3, then round
 * again, so the counts are always right, and scrolling back undoes the moves in reverse order by construction.
 */
export function orangesAt(p: number): { oranges: OrangeState[]; counts: number[]; moved: number } {
  const [a, b] = T.oranges, step = (b - a) / MATH.total, air = step * 0.72; // the rest of each step is the pause between hops
  const counts = Array.from({ length: MATH.baskets }, () => 0);
  let moved = 0;
  const oranges = Array.from({ length: MATH.total }, (_, i) => {
    const t = seg(p, a + i * step, a + i * step + air);
    const basket = i % MATH.baskets, slot = Math.floor(i / MATH.baskets);
    if (t >= 1) { counts[basket]++; moved++; }
    return { t, basket, slot };
  });
  return { oranges, counts, moved };
}

/** Every eased number a frame needs, from `p` alone. */
export function tweens(p: number) {
  const egyptIn = easeOut(seg(p, ...T.egyptIn));
  return {
    heroOut: smooth(seg(p, ...T.heroOut)),
    dolly: easeInOut(seg(p, ...T.dolly)),
    veil: smooth(seg(p, ...T.veilIn)),
    iris: smooth(seg(p, ...T.iris)),
    chalk: 1 - smooth(seg(p, ...T.chalkOut)),
    egyptIn,
    /** A slow push across the whole Egypt shot, so the scenery never stands still while the words change. */
    egyptDrift: seg(p, T.egyptIn[1], T.egyptOut[0]),
    egyptCap: Math.min(smooth(seg(p, ...T.egyptCapIn)), 1 - smooth(seg(p, ...T.egyptCapOut))),
    block: smooth(seg(p, ...T.block)),
    egyptOut: easeIn(seg(p, ...T.egyptOut)),
    /** The cloth's fold shading: up as the cloth fills the view, down as the market opens. */
    cloth: Math.min(smooth(seg(p, T.egyptOut[0] + 0.02, T.egyptOut[1])), 1 - smooth(seg(p, T.marketIn[0], T.marketIn[0] + 0.03))),
    marketIn: easeOut(seg(p, ...T.marketIn)),
    marketDrift: seg(p, T.marketIn[1], STORY_END),
    marketCap: smooth(seg(p, ...T.marketCapIn)),
    equation: smooth(seg(p, ...T.equation)),
  };
}
export type Tweens = ReturnType<typeof tweens>;
