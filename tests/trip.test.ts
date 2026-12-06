import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { beatOf, classroomShown, foxAt, MATH, moonAt, orangesAt, sceneAt, SCREENS, STORY_END, T, tweens } from "@/components/landing/trip/timeline";
import { align, ART, awningSim, bigMoon, BOOK, bookSim, bookWidth, clothCover, EGYPT, egyptLayer, MARKET, marketLayer, marketSpots, orangePos, orbitPoint, phasePath, spaceLabels, blockSpots, spaceSpots, spaceSystem, storySpots, view } from "@/components/landing/trip/layout";
import { TRIP_STORYBOOK } from "@/components/scene/CameraRig";
import { ASK_NOTE, EGYPT_COPY, FINALE_COPY, HERO_COPY, MARKET_COPY, SPACE_COPY, STORY_COPY } from "@/components/landing/trip/copy";
import { CHALK } from "@/components/landing/trip/art";

/**
 * The field trip's timeline and camera (founder brief, 5 Dec 2026): everything is a pure function of the scroll position, so scrolling up
 * retraces the path and a flick lands on the right scene with the right object state. The browser checks are scripts/trip-smoke.mjs
 * (behaviour) and scripts/trip-film.mjs (filmstrips to LOOK at).
 */
const VIEWS = [[1440, 900], [1920, 1080], [1280, 720], [1024, 768], [2560, 1080], [390, 844], [360, 640], [430, 932], [768, 1024]].map(([w, h]) => view(w, h));
const steps = (n = 4800) => Array.from({ length: n + 1 }, (_, i) => (i / n) * 0.48);
const all = (n = 2000) => Array.from({ length: n + 1 }, (_, i) => i / n);

describe("timeline: one progress value, pure and ordered", () => {
  it("every window is inside the story, starts before it ends, and the scenes come in order", () => {
    for (const [k, w] of Object.entries(T)) { if (typeof w === "number") continue; expect(w[0], k).toBeLessThan(w[1]); expect(w[0], k).toBeGreaterThanOrEqual(0); expect(w[1], k).toBeLessThanOrEqual(STORY_END); }
    expect(sceneAt(0)).toBe("classroom"); expect(sceneAt(0.12)).toBe("egypt"); expect(sceneAt(0.3)).toBe("market"); expect(sceneAt(0.6)).toBe("space"); expect(sceneAt(0.8)).toBe("book"); expect(sceneAt(STORY_END)).toBe("classroom");
    expect(all(1000).map(sceneAt).filter((s, i, a) => s !== a[i - 1])).toEqual(["classroom", "egypt", "market", "space", "book", "classroom"]);
    expect([beatOf("classroom"), beatOf("egypt"), beatOf("market"), beatOf("space"), beatOf("book")]).toEqual([1, 2, 3, 4, 5]);
    expect(SCREENS * STORY_END).toBe(12); // trip.css sets the track to 13 screens (one screen plus the scrolling)
    expect(fs.readFileSync("src/components/landing/trip/trip.css", "utf8")).toMatch(/\.lp-pin \.lp-trip \{ height: calc\(100vh \* 13\); height: calc\(100svh \* 13\); \}/);
  });
  it("the same position always gives the same frame (no time, no history), and the ends are settled", () => {
    for (const p of [0, 0.05, 0.1, 0.2, 0.29, 0.4, 0.5, 0.62, 0.7, 0.8, 0.91, STORY_END]) expect(tweens(p)).toEqual(tweens(p));
    const a = tweens(0), z = tweens(STORY_END);
    expect([a.dolly, a.heroOut, a.veil, a.egyptIn, a.cloth, a.marketIn, a.equation]).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect([z.marketOut, z.spaceOut, z.storyOut, z.dissolve, z.flight, z.heroIn, z.cloth, z.marketCap, z.spaceCap, z.storyCap]).toEqual([1, 1, 1, 1, 1, 1, 0, 0, 0, 0]);
    const m = tweens(0.468); expect([m.marketIn, m.marketCap, m.equation]).toEqual([1, 1, 1]);
  });
  it("order of events: words leave before the board fills the view; the camera has arrived before the drawn board takes over; Egypt is hidden until then", () => {
    expect(T.heroOut[1]).toBeLessThan(T.dolly[1]);
    expect(T.dolly[1]).toBeLessThanOrEqual(T.veilIn[0]);
    expect(T.veilIn[1]).toBeLessThanOrEqual(T.iris[0]);
    expect(T.egyptIn[0]).toBeGreaterThanOrEqual(T.veilIn[1]);
    expect(T.egyptCapOut[1]).toBeLessThanOrEqual(T.egyptOut[0] + 0.01);
    expect(T.egyptOut[1]).toBeLessThanOrEqual(T.swap); expect(T.swap).toBeLessThanOrEqual(T.marketIn[0]);
    expect(T.oranges[1]).toBeLessThan(T.equation[0]); // a pause to count before the equation
  });
});

describe("the oranges: right count and place at every scroll position, undone in reverse", () => {
  it("one at a time, basket 1 then 2 then 3, round again, 4 in each at the end", () => {
    let last = -1; const order: number[] = [];
    for (const p of steps()) {
      const o = orangesAt(p);
      expect(o.counts.reduce((a, b) => a + b)).toBe(o.moved);
      expect(o.oranges.filter((x) => x.t > 0 && x.t < 1).length).toBeLessThanOrEqual(1); // never two in the air
      expect(Math.max(...o.counts) - Math.min(...o.counts)).toBeLessThanOrEqual(1); // shared round and round, so never unfair by more than one
      expect(o.moved).toBeGreaterThanOrEqual(last); // scrolling forward only ever adds; the same function run backwards removes in reverse order
      if (o.moved > last && o.moved > 0 && o.moved - last === 1) order.push(o.oranges.findIndex((x, i) => x.t >= 1 && i === o.moved - 1) % MATH.baskets);
      last = o.moved;
    }
    expect(order).toEqual([0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2]);
    expect(orangesAt(T.oranges[0]).moved).toBe(0);
    expect(orangesAt(T.oranges[1]).counts).toEqual([MATH.each, MATH.each, MATH.each]);
    expect(MATH.total / MATH.baskets).toBe(MATH.each);
  });
  it("an orange starts in the crate, ends in its basket, and hops along an arc (above the straight line between the two)", () => {
    for (const portrait of [false, true]) {
      const sp = marketSpots(portrait);
      for (let i = 0; i < MATH.total; i++) {
        const b = i % MATH.baskets, [x0, y0] = orangePos(portrait, i, 0, b, Math.floor(i / 3)), [x1, y1] = orangePos(portrait, i, 1, b, Math.floor(i / 3)), [, ym] = orangePos(portrait, i, 0.5, b, Math.floor(i / 3));
        expect(Math.abs(x0 - sp.crate[0])).toBeLessThan(110 * sp.scale); expect(Math.abs(x1 - sp.baskets[b][0])).toBeLessThan(60 * sp.scale);
        expect(ym).toBeLessThan((y0 + y1) / 2 - 40);
      }
    }
  });
});

describe("camera: the carrier objects line up", () => {
  it("at the hand-over the stone pyramid sits exactly on the chalk pyramid, on every screen shape", () => {
    for (const v of VIEWS) {
      const a = align(v), m = egyptLayer(v, tweens(T.egyptIn[0]), EGYPT.depth.pyramids), P = EGYPT.pyramid;
      const X = (ax: number) => m.s * ((ax - ART.w / 2) * v.k + v.W / 2) + m.x, Y = (ay: number) => m.s * ((ay - ART.h / 2) * v.k + v.H / 2) + m.y;
      expect(Y(P.baseY) - Y(P.apexY)).toBeCloseTo(a.h, 3);
      expect((Y(P.baseY) + Y(P.apexY)) / 2).toBeCloseTo(a.cy, 3);
      expect(X(P.cx)).toBeCloseTo(a.cx, 3);
      expect((2 * P.halfW) / (P.baseY - P.apexY)).toBeCloseTo(5 / 3, 2); // same proportions as the board drawing (0.5 m x 0.3 m)
      // the 3D board (2.72 m x 1.32 m) must fill the screen when the camera arrives: what the screen shows fits inside it
      const visH = 0.3 / a.hFrac, visW = visH * (v.W / v.H), cy = -0.21 + (a.cyFrac - 0.5) * visH;
      expect(visW).toBeLessThanOrEqual(2.72); expect(cy + visH / 2).toBeLessThanOrEqual(0.66); expect(cy - visH / 2).toBeGreaterThanOrEqual(-0.66);
    }
  });
  it("the chalk lines are the same on the 3D board and on the page", () => {
    const src = fs.readFileSync("src/components/scene/Classroom.tsx", "utf8");
    expect(CHALK.outline).toBe("M250 4 L496 296 L4 296 Z"); expect(src).toContain("line([[250, 4], [496, 296], [4, 296]], 7, 1, true);");
    expect(CHALK.ridge).toBe("M250 4 L318 296"); expect(src).toContain("line([[250, 4], [318, 296]], 5, 0.85);");
    expect(src).toContain("[[196, 282, 68], [142, 298, 132], [88, 306, 196], [40, 312, 254]]");
    expect(CHALK.courses).toEqual(["M196 68 H282", "M142 132 H298", "M88 196 H306", "M40 254 H312"]);
  });
  it("the Egypt cloth covers the whole screen at the end of the move, and the market awning starts with the same stripes in the same place", () => {
    for (const v of VIEWS) {
      const end = tweens(T.swap - 0.0005), start = tweens(T.swap);
      const e = egyptLayer(v, end, EGYPT.depth.canopy), C = EGYPT.cloth;
      const eX = (ax: number) => e.s * ((ax - ART.w / 2) * v.k + v.W / 2) + e.x, eY = (ay: number) => e.s * ((ay - ART.h / 2) * v.k + v.H / 2) + e.y;
      expect(eX(C.x)).toBeLessThanOrEqual(0); expect(eX(C.x + C.w)).toBeGreaterThanOrEqual(v.W); expect(eY(C.y)).toBeLessThanOrEqual(0); expect(eY(C.y + C.h)).toBeGreaterThanOrEqual(v.H);
      const a = awningSim(v, start), aX = (ax: number) => a.s * ((ax - ART.w / 2) * v.k + v.W / 2) + a.x, aY = (ay: number) => a.s * ((ay - ART.h / 2) * v.k + v.H / 2) + a.y;
      const eStripe = C.stripe * v.k * e.s, aStripe = MARKET.awning.stripe * v.k * a.s;
      expect(aStripe).toBeCloseTo(eStripe, 2); // same stripe width
      const phase = (aX(0) - eX(C.x)) / (2 * eStripe); // both are the start of a coral stripe: a whole number of periods apart
      expect(Math.abs(phase - Math.round(phase))).toBeLessThan(1e-4);
      expect(aY(MARKET.awning.bottom - 100)).toBeGreaterThanOrEqual(v.H); expect(aY(-1900)).toBeLessThanOrEqual(0); // plain cloth from top to bottom
      expect(clothCover(v)).toBeGreaterThan(1);
    }
  });
  it("nearer layers move more than far ones (parallax), in both transitions, and everything rests at the settled shot", () => {
    for (const v of VIEWS) {
      const mid1 = tweens((T.egyptIn[0] + T.egyptIn[1]) / 2 - 0.012), mid2 = tweens(T.egyptOut[0] + 0.03), D = EGYPT.depth;
      for (const tw of [mid1, mid2]) { const s = [D.sky, D.pyramids, D.mid, D.near, D.front].map((d) => Math.abs(egyptLayer(v, tw, d).s - 1)); for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]); }
      const mm = tweens(T.marketIn[0] + 0.012), M = MARKET.depth, ms = [M.back, M.shelf, M.counter, M.front].map((d) => Math.abs(marketLayer(v, mm, d).s - 1));
      for (let i = 1; i < ms.length; i++) expect(ms[i]).toBeGreaterThan(ms[i - 1]);
      const rest = egyptLayer(v, tweens(T.egyptIn[1]), D.mid); expect(rest.s).toBeCloseTo(1, 5);
      const aw = awningSim(v, tweens(T.marketIn[1])); expect(aw.s).toBeCloseTo(1, 5); expect(aw.y).toBeCloseTo(0, 5);
    }
  });
  it("the scenery never stands still while a caption is up: the hold shots keep a slow push", () => {
    const v = VIEWS[0], D = EGYPT.depth;
    expect(egyptLayer(v, tweens(0.16), D.near).s).not.toBeCloseTo(egyptLayer(v, tweens(0.2), D.near).s, 4);
    expect(marketLayer(v, tweens(0.38), MARKET.depth.counter).s).not.toBeCloseTo(marketLayer(v, tweens(0.44), MARKET.depth.counter).s, 4);
  });
});

describe("the second half: the orange, the Moon, the page, the book on the desk", () => {
  const X = (v: ReturnType<typeof view>, m: { s: number; x: number }, ax: number) => m.s * ((ax - ART.w / 2) * v.k + v.W / 2) + m.x;
  const Y = (v: ReturnType<typeof view>, m: { s: number; y: number }, ay: number) => m.s * ((ay - ART.h / 2) * v.k + v.H / 2) + m.y;
  it("windows are in order: the orange is the Moon before the pull-back; the Moon belongs to the page only after it has arrived; the canvas is awake before the classroom shows", () => {
    expect(T.marketCapOut[1]).toBeLessThanOrEqual(T.fly[0]); // the counts and the equation are gone before an orange leaves a basket
    expect(T.morph[1]).toBeLessThanOrEqual(T.spaceIn[0] + 0.005);
    expect(T.spaceOut[1]).toBeLessThanOrEqual(T.moonSwap); expect(T.pageIn[1]).toBeLessThanOrEqual(T.moonSwap); expect(T.bookPull[0]).toBeGreaterThanOrEqual(T.moonSwap);
    expect(T.storyCapOut[1]).toBeLessThan(T.storyOut[1]); expect(T.dissolve[0]).toBeGreaterThan(T.storyOut[0]); expect(T.flight[0]).toBeGreaterThanOrEqual(T.dissolve[0]);
    expect(classroomShown(0)).toBe(true); expect(classroomShown(0.5)).toBe(false); expect(classroomShown(T.storyOut[0])).toBe(true); expect(classroomShown(1)).toBe(true);
    expect(T.storyOut[0]).toBeLessThan(T.dissolve[0] - 0.03); // the 3D camera has been on the book for a while before the drawn one fades
  });
  it("the Moon's trip: starts and ends full, passes last quarter, new and first quarter in that order; the lit share matches the name", () => {
    const names = all(4000).filter((p) => p >= T.orbit[0] && p <= T.orbit[1]).map((p) => moonAt(p).name).filter((n, i, a) => n !== a[i - 1]);
    expect(names).toEqual(["Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent", "New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon"]);
    const at = (turn: number) => moonAt(T.orbit[0] + turn * (T.orbit[1] - T.orbit[0]));
    expect(at(0).lit).toBeCloseTo(1); expect(at(0.25).lit).toBeCloseTo(0.5); expect(at(0.5).lit).toBeCloseTo(0); expect(at(0.75).lit).toBeCloseTo(0.5);
    expect(at(0.75).waxing).toBe(true); expect(at(0.25).waxing).toBe(false);
    // on the diagram the Sun is to the left: full Moon is on the far side of Earth (right), new Moon between Earth and the Sun (left)
    for (const portrait of [false, true]) { const sp = spaceSpots(portrait); expect(orbitPoint(portrait, 0)[0]).toBeCloseTo(sp.earth[0] + sp.R); expect(orbitPoint(portrait, 0.5)[0]).toBeCloseTo(sp.earth[0] - sp.R); expect(orbitPoint(portrait, 0.25)[1]).toBeCloseTo(sp.earth[1] - sp.R); }
  });
  it("the view from Earth: nothing lit at new, a full disc at full, the right half at first quarter and the left half at last quarter (north of the equator)", () => {
    expect(phasePath(0, 30)).toBe("");
    expect(phasePath(0.5, 30)).toBe("M0 -30 A30 30 0 0 0 0 30 A30.00 30 0 0 0 0 -30 Z"); // left limb down, then back up round the right: the whole disc
    expect(phasePath(0.25, 30)).toMatch(/^M0 -30 A30 30 0 0 1 0 30 A0\.00 30/); // right limb, straight terminator
    expect(phasePath(0.75, 30)).toMatch(/^M0 -30 A30 30 0 0 0 0 30 A0\.00 30/); // left limb
    expect(phasePath(0.1, 30)).toMatch(/A30 30 0 0 1 0 30 A[\d.]+ 30 0 0 0 0 -30/); // a waxing crescent: the terminator curves back toward the right limb
  });
  it("carrier continuity on every screen: the big Moon is where the zoomed-in orbit Moon is, and the Moon lands exactly on the page's Moon", () => {
    for (const v of VIEWS) {
      const sp = spaceSpots(v.portrait), big = bigMoon(v), sys = spaceSystem(v, tweens(T.spaceIn[0])), [ax, ay] = orbitPoint(v.portrait, 0);
      expect(X(v, sys, ax)).toBeCloseTo(big.x, 3); expect(Y(v, sys, ay)).toBeCloseTo(big.y, 3); expect(sp.mr * v.k * sys.s).toBeCloseTo(big.r, 3);
      const rest = spaceSystem(v, tweens(T.spaceIn[1])); expect(rest.s).toBeCloseTo(1, 6);
      // the page at the swap is at rest (no pull-back yet), so the page Moon is where the carrier was sent
      const page = bookSim(v, tweens(T.moonSwap)); expect(page.s).toBeCloseTo(1, 6); expect(page.o).toBe(1);
      const b = storySpots(v.portrait), mx = X(v, page, b.moon[0]), my = Y(v, page, b.moon[1]);
      expect(mx).toBeGreaterThan(b.moon[2] * v.k); expect(mx).toBeLessThan(v.W - b.moon[2] * v.k * 0.5); expect(my).toBeLessThan(v.H * 0.4); // the upper part of the frame, on screen
    }
  });
  it("the fox: slow steps with a pause after each, never backwards, both leg poses used, and it ends past the dog", () => {
    let last = -1; const poses = new Set<number>(); let pauses = 0, prev = -1;
    for (const p of all(4000)) { const f = foxAt(p); expect(f.x).toBeGreaterThanOrEqual(last - 1e-9); if (p > T.fox[0] && p < T.fox[1] && f.x === prev) pauses++; prev = f.x; last = f.x; poses.add(f.pose); }
    expect(foxAt(T.fox[0]).x).toBe(0); expect(foxAt(T.fox[1]).x).toBe(1); expect(poses.size).toBe(2); expect(pauses).toBeGreaterThan(20);
    for (const portrait of [false, true]) { const b = storySpots(portrait); expect(b.fox[0]).toBeLessThan(b.dog); expect(b.fox[1]).toBeGreaterThan(b.dog); }
  });
  it("the book hands over to the 3D book: same proportions, and at the hand-over the drawn book is exactly as wide on screen as the camera is told", () => {
    expect(TRIP_STORYBOOK.w / TRIP_STORYBOOK.d).toBeCloseTo(BOOK.w / BOOK.h, 5);
    for (const v of VIEWS) {
      for (const p of [T.storyOut[1], (T.dissolve[0] + T.dissolve[1]) / 2 + 0.004, T.dissolve[1]]) {
        const tw = tweens(p), m = bookSim(v, tw);
        expect(BOOK.w * v.k * m.s).toBeCloseTo(bookWidth(v, tw.dissolve) * v.W, 3);
        expect(X(v, m, BOOK.cx)).toBeCloseTo(v.W / 2, 3); expect(Y(v, m, BOOK.cy)).toBeCloseTo(v.H / 2, 3);
      }
      expect(bookSim(v, tweens(T.dissolve[1])).o).toBe(0); expect(bookSim(v, tweens(T.dissolve[0])).o).toBe(1);
    }
    const src = fs.readFileSync("src/components/scene/Classroom.tsx", "utf8");
    expect(src).toContain("const W = 0.5, D = W / 3, u = W / 3540;"); expect(src).toContain("<group position={[-0.12, 0.811, 0.13]}>"); // desk at (1.75, 0, -1.25): world middle = TRIP_STORYBOOK
    expect([TRIP_STORYBOOK.x, TRIP_STORYBOOK.z]).toEqual([1.63, -1.12]);
  });
  it("words: plain buttons (Ask Leo / Ask Mia), the cost under each, the brief's sentence and meanings, no dashes anywhere", () => {
    expect([EGYPT_COPY.ask, MARKET_COPY.ask, SPACE_COPY.ask, STORY_COPY.ask]).toEqual(["Ask Leo", "Ask Mia", "Ask Leo", "Ask Mia"]);
    expect(STORY_COPY.before + STORY_COPY.word + STORY_COPY.after).toBe("When the moon rose, the fox crept past the sleeping dog.");
    expect(STORY_COPY.meaning).toBe("Moved slowly and quietly."); expect(STORY_COPY.question).toBe("Why might the fox be moving so quietly?");
    expect(STORY_COPY.clue).toBe("The dog is asleep. Maybe the fox is trying not to wake it."); expect(FINALE_COPY.h).toBe("What would you ask?");
    expect(SPACE_COPY.note).toContain("Sunlight lights up one half of the Moon. As the Moon moves around Earth, we see different amounts of that bright half.");
    for (const c of [HERO_COPY, EGYPT_COPY, MARKET_COPY, SPACE_COPY, STORY_COPY, FINALE_COPY, { ASK_NOTE }]) expect(Object.values(c).join(" ")).not.toMatch(/[\u2014\u2013]|--|eclipse|shadow/i);
  });
});

describe("assets and licences", () => {
  it("sprites are small, and every new asset has its ASSET_LICENSES row", () => {
    const rows = fs.readFileSync("ASSET_LICENSES.md", "utf8");
    for (const need of ["Field-trip sprites", "Field-trip scenery", "Cinzel Decorative"]) expect(rows, need).toContain(need);
    // 60 KB each (was 45): founder asked for sharper tutor pictures, 6 Dec 2026.
    for (const f of fs.readdirSync("public/assets/landing/trip")) expect(fs.statSync(`public/assets/landing/trip/${f}`).size, f).toBeLessThanOrEqual(60 * 1024);
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> };
    expect(pkg.dependencies["@fontsource/cinzel-decorative"]).toMatch(/^\d+\.\d+\.\d+$/); // pinned exactly
  });
});

describe("words and moving art keep apart (designer pass, 5 Dec 2026; scripts/trip-overlap.mjs checks the real page)", () => {
  it("the four phase names sit outside the Moon's path and its tap ring, and no sunlight ray runs through a side name", () => {
    for (const portrait of [false, true]) {
      const sp = spaceSpots(portrait), lab = spaceLabels(portrait), ring = 1.7 * sp.mr; // the tap ring is 3.4 Moon radii across (later.ts)
      for (const k of Object.values(lab.keys)) expect(Math.hypot(k.x - sp.earth[0], k.y - sp.earth[1]), `${portrait} ${k.anchor}`).toBeGreaterThan(sp.R + ring);
      for (const r of lab.rays.filter((x) => x.show)) for (const t of ["0", "0.5"]) expect(Math.abs(r.y - lab.keys[t].y)).toBeGreaterThan(30);
      expect(new Set(moonNames()).size).toBe(4);
    }
    function moonNames() { return Object.keys(spaceLabels(true).keys); }
  });
  it("phones: the stone and its tap ring stay inside a 390 x 844 frame for the whole pull", () => {
    const v = view(390, 844), bs = blockSpots(true), half = v.W / v.k / 2;
    for (const t of [0, 1]) { const cx = bs.x - bs.travel * t + EGYPT.ring.dx - EGYPT.focus; expect(Math.abs(cx) + bs.ring / 2).toBeLessThan(half - (t ? 20 : 0)); } // the hold drift pushes the end a little further left
    expect(blockSpots(false)).toEqual({ x: EGYPT.block.x, travel: EGYPT.block.travel, ring: EGYPT.ring.d });
  });
  it("wide screens: the crate pile and the fox stand below the words (the art is dropped clear of the caption column)", () => {
    expect(marketSpots(false).drop).toBeGreaterThanOrEqual(100);
    expect(storySpots(false).drop).toBeGreaterThanOrEqual(80);
    const b = storySpots(true); expect(b.fox[1] + 110 * b.scale).toBeLessThan(BOOK.focus + 390 / view(390, 844).k / 2); // phones: the fox's nose ends inside the frame
  });
});
