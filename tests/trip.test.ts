import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { beatOf, MATH, orangesAt, sceneAt, SCREENS, STORY_END, T, tweens } from "@/components/landing/trip/timeline";
import { align, ART, awningSim, clothCover, EGYPT, egyptLayer, MARKET, marketLayer, marketSpots, orangePos, view } from "@/components/landing/trip/layout";
import { CHALK } from "@/components/landing/trip/art";

/**
 * The field trip's timeline and camera (founder brief, 5 Dec 2026): everything is a pure function of the scroll position, so scrolling up
 * retraces the path and a flick lands on the right scene with the right object state. The browser checks are scripts/trip-smoke.mjs
 * (behaviour) and scripts/trip-film.mjs (filmstrips to LOOK at).
 */
const VIEWS = [[1440, 900], [1920, 1080], [1280, 720], [1024, 768], [2560, 1080], [390, 844], [360, 640], [430, 932], [768, 1024]].map(([w, h]) => view(w, h));
const steps = (n = 4800) => Array.from({ length: n + 1 }, (_, i) => (i / n) * STORY_END);

describe("timeline: one progress value, pure and ordered", () => {
  it("every window is inside the story, starts before it ends, and the scenes come in order", () => {
    for (const [k, w] of Object.entries(T)) { if (typeof w === "number") continue; expect(w[0], k).toBeLessThan(w[1]); expect(w[0], k).toBeGreaterThanOrEqual(0); expect(w[1], k).toBeLessThanOrEqual(STORY_END); }
    expect(sceneAt(0)).toBe("classroom"); expect(sceneAt(0.12)).toBe("egypt"); expect(sceneAt(0.3)).toBe("market"); expect(sceneAt(STORY_END)).toBe("market");
    expect(steps(480).map(sceneAt).filter((s, i, a) => s !== a[i - 1])).toEqual(["classroom", "egypt", "market"]);
    expect([beatOf("classroom"), beatOf("egypt"), beatOf("market")]).toEqual([1, 2, 3]);
    expect(SCREENS * STORY_END).toBeCloseTo(5.76); // trip.css sets the track to 6.76 screens (one screen plus the scrolling)
    expect(fs.readFileSync("src/components/landing/trip/trip.css", "utf8")).toMatch(/\.lp-pin \.lp-trip \{ height: calc\(100vh \* 6\.76\); height: calc\(100svh \* 6\.76\); \}/);
  });
  it("the same position always gives the same frame (no time, no history), and the ends are settled", () => {
    for (const p of [0, 0.05, 0.1, 0.2, 0.29, 0.4, STORY_END]) expect(tweens(p)).toEqual(tweens(p));
    const a = tweens(0), z = tweens(STORY_END);
    expect([a.dolly, a.heroOut, a.veil, a.egyptIn, a.cloth, a.marketIn, a.equation]).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect([z.marketIn, z.marketCap, z.equation, z.cloth]).toEqual([1, 1, 1, 0]);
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

describe("assets and licences", () => {
  it("sprites are small, and every new asset has its ASSET_LICENSES row", () => {
    const rows = fs.readFileSync("ASSET_LICENSES.md", "utf8");
    for (const need of ["Field-trip sprites", "Field-trip scenery", "Cinzel Decorative"]) expect(rows, need).toContain(need);
    for (const f of fs.readdirSync("public/assets/landing/trip")) expect(fs.statSync(`public/assets/landing/trip/${f}`).size, f).toBeLessThanOrEqual(45 * 1024);
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> };
    expect(pkg.dependencies["@fontsource/cinzel-decorative"]).toMatch(/^\d+\.\d+\.\d+$/); // pinned exactly
  });
});
