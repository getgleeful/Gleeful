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
/** Where the story ends: back in the classroom. */
export const STORY_END = 1;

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
  marketCapOut: [0.47, 0.482],
  fly: [0.482, 0.52],          // the last orange arcs toward the camera
  marketOut: [0.486, 0.518],   // the market falls away behind it and the night sky takes over
  morph: [0.506, 0.53],        // the orange is the Moon (same size, same place)
  spaceIn: [0.528, 0.572],     // pull back from the Moon: Earth and the sunlight come into view
  spaceCapIn: [0.552, 0.572],
  orbit: [0.58, 0.652],        // one trip around Earth: full, last quarter, new, first quarter, full
  spaceCapOut: [0.652, 0.664],
  spaceOut: [0.658, 0.692],    // the Moon rises to the top of the frame; Earth and the orbit fade
  pageIn: [0.674, 0.7],        // hills rise under it: the sky is now the night sky of a storybook page
  moonSwap: 0.7,               // the Moon now belongs to the page (same size, same place)
  bookPull: [0.702, 0.732],    // pull back: the page has edges, and Mia is reading with us
  storyCapIn: [0.72, 0.74],
  fox: [0.746, 0.8],           // the fox creeps past the sleeping dog
  ask: [0.802, 0.814],         // the reading question
  look: [0.806, 0.84],         // a moment to look at the sleeping dog
  clue: [0.84, 0.852],
  storyCapOut: [0.858, 0.87],
  storyOut: [0.866, 0.908],    // pull back until the book is lying on the classroom desk
  dissolve: [0.904, 0.926],    // the drawn book and desk give way to the real ones (the 3D camera is already on the same book)
  flight: [0.922, 0.975],      // the 3D camera lifts from the desk back to the opening shot
  heroIn: [0.966, 0.992],      // "What would you ask?" and the tutor picker
} as const;

export type SceneId = "classroom" | "egypt" | "market" | "space" | "book";
/** Which scene owns the frame (its caption is the live one and its controls can be used). */
export function sceneAt(p: number): SceneId {
  if (p < T.iris[0]) return "classroom";
  if (p < T.swap) return "egypt";
  if (p < (T.morph[0] + T.morph[1]) / 2) return "market";
  if (p < T.moonSwap) return "space";
  if (p < (T.dissolve[0] + T.dissolve[1]) / 2) return "book";
  return "classroom";
}
/** The sound engine's beat numbers (src/lib/sound/config.ts): 1 classroom, 2 the past, 3 the market, 4 night music (space), 5 the quiet night (the story). */
export const beatOf = (s: SceneId) => ({ classroom: 1, egypt: 2, market: 3, space: 4, book: 5 })[s];
/** The 3D classroom is on screen (so its canvas must be drawing): the opening, and from the last pull-back to the end. */
export const classroomShown = (p: number) => p < T.iris[1] || p >= T.storyOut[0];

/** The Moon's trip around Earth. `turn` 0..1 is one orbit starting at full Moon; `age` 0..1 is the usual lunar age (0 new, 0.5 full). */
export const PHASES = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"] as const;
export function moonAt(p: number): { turn: number; age: number; lit: number; waxing: boolean; name: (typeof PHASES)[number] } {
  const turn = seg(p, ...T.orbit), age = (turn + 0.5) % 1;
  const lit = (1 - Math.cos(2 * Math.PI * age)) / 2;
  // The four key phases get a window of their own (a sixteenth of the orbit each side), the in-between names fill the rest.
  const name = PHASES[Math.round(age * 8) % 8];
  return { turn, age, lit, waxing: age > 0 && age < 0.5, name };
}
/** The fox's walk: `steps` slow steps with a pause after each. Returns how far along it is (0..1), which leg pose shows, and the body's dip. */
export function foxAt(p: number, steps = 8): { x: number; pose: 0 | 1; dip: number } {
  const w = seg(p, ...T.fox) * steps, i = Math.min(steps - 1, Math.floor(w)), f = w >= steps ? 1 : Math.min(1, (w - i) / 0.62);
  return { x: (i + smooth(f)) / steps, pose: ((i + (f >= 0.5 ? 1 : 0)) % 2) as 0 | 1, dip: Math.sin(Math.PI * f) };
}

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
    marketDrift: seg(p, T.marketIn[1], T.marketOut[0]),
    marketCap: Math.min(smooth(seg(p, ...T.marketCapIn)), 1 - smooth(seg(p, ...T.marketCapOut))),
    equation: Math.min(smooth(seg(p, ...T.equation)), 1 - smooth(seg(p, ...T.marketCapOut))),
    fly: easeInOut(seg(p, ...T.fly)),
    marketOut: smooth(seg(p, ...T.marketOut)),
    morph: smooth(seg(p, ...T.morph)),
    spaceIn: easeInOut(seg(p, ...T.spaceIn)),
    spaceDrift: seg(p, T.morph[0], T.moonSwap),
    spaceCap: Math.min(smooth(seg(p, ...T.spaceCapIn)), 1 - smooth(seg(p, ...T.spaceCapOut))),
    spaceOut: easeInOut(seg(p, ...T.spaceOut)),
    pageIn: smooth(seg(p, ...T.pageIn)),
    bookPull: easeInOut(seg(p, ...T.bookPull)),
    bookDrift: seg(p, T.bookPull[1], T.storyOut[0]),
    storyCap: Math.min(smooth(seg(p, ...T.storyCapIn)), 1 - smooth(seg(p, ...T.storyCapOut))),
    ask: smooth(seg(p, ...T.ask)),
    look: smooth(seg(p, ...T.look)),
    clue: smooth(seg(p, ...T.clue)),
    storyOut: easeInOut(seg(p, ...T.storyOut)),
    dissolve: smooth(seg(p, ...T.dissolve)),
    flight: easeInOut(seg(p, ...T.flight)),
    heroIn: smooth(seg(p, ...T.heroIn)),
  };
}
export type Tweens = ReturnType<typeof tweens>;
