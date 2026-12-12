import { describe, expect, it } from "vitest";
import { MOTIONS, MOTION_REACH, motionAt } from "@/lib/worlds/motion";
import { WORLDS, worldHasSky } from "@/lib/worlds/registry";

/** Gaddi, 11 Dec 2026: "change the bird floating and make the animals and bugs move". */
describe("animal motion", () => {
  it.each(MOTIONS.map((k) => [k]))("%s stays near its spot, above the ground and finite", (k) => {
    const reach = MOTION_REACH[k];
    for (const seed of [0, 0.37, 0.9]) for (let t = 0; t < 120; t += 0.05) {
      const m = motionAt(k, t, seed);
      for (const v of [m.x, m.y, m.z, m.heading, m.sx, m.pitch]) expect(Number.isFinite(v)).toBe(true);
      expect(Math.hypot(m.x, m.z)).toBeLessThanOrEqual(reach.r + 1e-6);
      expect(m.y).toBeGreaterThanOrEqual(reach.yMin - 1e-6);
      expect(m.y).toBeLessThanOrEqual(reach.yMax + 1e-6);
      expect(m.sx).toBeGreaterThan(0.2);
    }
  });
  it.each(MOTIONS.map((k) => [k]))("%s never jumps (no teleport between frames)", (k) => {
    let prev = motionAt(k, 0, 0.5);
    for (let t = 1 / 60; t < 60; t += 1 / 60) {
      const m = motionAt(k, t, 0.5);
      expect(Math.hypot(m.x - prev.x, m.y - prev.y, m.z - prev.z), `${k} at ${t.toFixed(2)}`).toBeLessThan(0.12);
      prev = m;
    }
  });
  it("the garden bird is on the grass most of the time (it used to hang in the air)", () => {
    const bird = WORLDS.garden.place!.props.find((p) => p.id === "bird")!;
    expect(bird.y ?? 0).toBe(0);
    expect(bird.move).toBe("ground_bird");
    let down = 0, n = 0;
    for (let t = 0; t < 32; t += 0.1, n++) if (motionAt("ground_bird", t).y < 0.1) down++;
    expect(down / n).toBeGreaterThan(0.7);
  });
  it("every garden animal moves; trees, pots and leaves do not", () => {
    const props = WORLDS.garden.place!.props;
    for (const id of ["bee", "butterfly", "caterpillar", "snail", "ladybird", "ant", "worm", "spider", "bird"]) expect(props.find((p) => p.id === id)?.move, id).toBeTruthy();
    for (const id of ["tree", "tree_2", "flowers", "flowers_2", "leaf"]) expect(props.find((p) => p.id === id)?.move, id).toBeUndefined();
  });
});

describe("the Snowy Town (Gaddi, 11 Dec 2026: snow belongs in a snowy town, not a sunny garden)", () => {
  it("snow questions go to the Snowy Town; rain and storms still go to the garden, heat to the desert", async () => {
    const { weatherWorld } = await import("@/lib/weather/spec");
    expect(weatherWorld("snow")).toBe("winter");
    expect(weatherWorld("rain")).toBe("garden");
    expect(weatherWorld("heat")).toBe("desert");
  });
  it("it always snows there, it says it is pretend, and every fact has a source", () => {
    const w = WORLDS.winter;
    expect(w.place?.snowing).toBe(true);
    expect(w.simulationNotice).toMatch(/Pretend/);
    const ids = new Set(w.sources.map((s) => s.id));
    for (const f of w.facts) expect(ids.has(f.sourceId), f.id).toBe(true);
    for (const it of Object.values(w.interactive)) for (const id of it.inspect.factIds) expect(w.facts.some((f) => f.id === id), id).toBe(true);
  });
});

describe("moving animals stay clear of the tutor (tester, 12 Dec 2026: the shark swam behind Leo's head on a phone)", () => {
  it("no moving animal's path comes within 0.6 m (sideways) of the tutor's line of sight", async () => {
    const { MOTION_REACH } = await import("@/lib/worlds/motion");
    for (const w of Object.values(WORLDS)) for (const p of w.place?.props ?? []) {
      if (!p.move) continue;
      expect(Math.abs(p.x) - MOTION_REACH[p.move].r, `${w.id}.${p.id}`).toBeGreaterThanOrEqual(0.6);
    }
  });
});

describe("sky and clouds only where there is air (practice, 12 Dec 2026: the Moon had clouds)", () => {
  it("no sky on the Moon, on Mars or under the sea; a sky on the street, in the snow and in the garden", () => {
    for (const id of ["moon", "mars", "ocean"] as const) expect(worldHasSky(WORLDS[id]), id).toBe(false);
    for (const id of ["kindness", "winter", "garden", "city", "desert"] as const) expect(worldHasSky(WORLDS[id]), id).toBe(true);
    for (const w of Object.values(WORLDS)) if (w.helmet) expect(worldHasSky(w), w.id).toBe(false);
  });
});
