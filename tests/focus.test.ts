import { describe, expect, it } from "vitest";
import { BESIDE, focusOnTutorLine, focusShot, NO_FOCUS, standBeside, type Footprint, type Shot } from "@/lib/scene/focus";
import { parseSceneCommand } from "@/lib/scene/commands";
import { contextFor, WORLDS } from "@/lib/worlds/registry";

/** Founder, 12 Dec 2026: Leo "actually walks up to the bin and the camera focuses on it, then zooms back out and focuses again on Leo". */
const bins: Footprint = { x: -1.3, z: -4.8, w: 1.1, d: 0.4, h: 0.62, lift: 0 };
const earth: Footprint = { x: -5, z: -24, w: 3.2, d: 3.2, h: 3.2, lift: 4.2 };
const base: Shot = { px: 0, py: 1.65, pz: 3.1, lx: 0, ly: 1.05, lz: -2.2, fov: 42 };

describe("how long the lesson looks at a thing", () => {
  it("a pointed-at thing lasts for that tutor turn, then the camera comes back", () => {
    const f = { target: "bins", turn: 5, holds: 0 };
    expect(focusOnTutorLine(f, 5)).toBe(f);
    expect(focusOnTutorLine(f, 6)).toBeNull();
    expect(focusOnTutorLine(null, 6)).toBeNull();
  });
  it("a tapped thing holds through the reply about it, and no longer", () => {
    const tapped = { target: "bins", turn: 5, holds: 1 };
    const during = focusOnTutorLine(tapped, 6);
    expect(during).toEqual({ target: "bins", turn: 6, holds: 0 });
    expect(focusOnTutorLine(during, 6)).toBe(during); // more sentences of the same reply
    expect(focusOnTutorLine(during, 7)).toBeNull();
  });
  it("the floor and the board are never a focus", () => { for (const t of ["ground", "board"]) expect(NO_FOCUS.has(t)).toBe(true); });
});

describe("where the tutor stands: beside the thing, never in front of it", () => {
  it("on the side nearer the middle, a step toward the child, clear of the thing", () => {
    const [x, z] = standBeside(bins, { x: -0.15, z: -0.6 })!;
    expect(x).toBeGreaterThan(bins.x + bins.w / 2 + 0.4); // right of the bins (toward the middle), not overlapping them
    expect(z).toBeGreaterThan(bins.z); // a little nearer the camera
    expect(Math.abs(x - bins.x)).toBeGreaterThan(bins.w / 2); // never between the camera and the thing
    const right: Footprint = { ...bins, x: 2.4 };
    expect(standBeside(right, { x: 0, z: -0.6 })![0]).toBeLessThan(right.x - right.w / 2 - 0.4);
  });
  it("no walk to things in the sky, buildings, the far background, or where he already stands", () => {
    expect(standBeside(earth, { x: 0, z: 0 })).toBeNull();
    expect(standBeside({ x: 0.7, z: -13.5, w: 5, d: 4, h: 5.2, lift: 0 }, { x: 0, z: 0 })).toBeNull();
    expect(standBeside({ ...bins, x: 9, z: -9 }, { x: 0, z: 0 })).toBeNull();
    const [x, z] = standBeside(bins, { x: 0, z: 0 })!;
    expect(standBeside(bins, { x, z })).toBeNull();
    expect(standBeside({ ...bins, w: NaN }, { x: 0, z: 0 })).toBeNull();
    expect(standBeside({ x: 0.8, z: -8.6, w: 1.2, d: 0.6, h: 1.25, lift: 0 }, { x: -0.15, z: -0.6 })).toBeNull(); // the bench child from the arrival spot: too far to walk in one sentence
  });
});

describe("the camera for a focus", () => {
  it("with a place to stand: moves in, looks between the thing and the tutor, both fit on a phone and on a laptop", () => {
    const stand = standBeside(bins, { x: -0.15, z: -0.6 })!;
    for (const aspect of [390 / 844, 1280 / 800]) {
      const s = focusShot(bins, stand, { ...base, fov: aspect < 0.9 ? 60 : 42 }, aspect);
      expect(s.lx).toBeGreaterThan(bins.x); expect(s.lx).toBeLessThan(stand[0]);
      expect(s.pz - s.lz).toBeGreaterThanOrEqual(2.2); expect(s.pz - s.lz).toBeLessThanOrEqual(7.5);
      expect(s.pz).toBeLessThan(base.pz); // closer than the usual shot
      const halfW = Math.tan((s.fov * Math.PI) / 360) * (s.pz - s.lz) * aspect;
      expect(halfW).toBeGreaterThan(Math.abs(stand[0] - bins.x) / 2 + 0.2); // both inside the frame
    }
  });
  it("a far thing: the camera stays, turns to it and zooms the lens; never wider than the usual shot", () => {
    const s = focusShot(earth, null, base, 1280 / 800);
    expect([s.px, s.py, s.pz]).toEqual([base.px, base.py, base.pz]);
    expect([s.lx, s.lz]).toEqual([earth.x, earth.z]);
    expect(s.ly).toBeCloseTo(earth.lift + earth.h / 2);
    expect(s.fov).toBeLessThan(base.fov); expect(s.fov).toBeGreaterThanOrEqual(12);
    expect(focusShot({ ...earth, z: -1, x: 0, lift: 0 }, null, base, 1.6).fov).toBeLessThanOrEqual(base.fov);
  });
});

describe("the walk-beside spot is the app's own: the AI cannot send it", () => {
  it.each(Object.keys(WORLDS) as (keyof typeof WORLDS)[])("%s refuses a made-up beside spot", (w) => {
    const target = Object.keys(WORLDS[w].targets)[0];
    expect(parseSceneCommand("moveTeacherTo", { spot: BESIDE + target }, contextFor(w)).ok).toBe(false);
  });
});
