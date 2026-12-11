import { vi } from "vitest";
vi.mock("server-only", () => ({}));
import { describe, expect, it } from "vitest";
import { WORLDS } from "@/lib/worlds/registry";

/** Founder, 11 Dec 2026: "there should be 3-5 situations per world e.g. in the market it shouldn't just be apples and oranges". */
describe("situations per world", () => {
  it("every world you can travel to has 3 to 5 different situations", () => {
    for (const w of Object.values(WORLDS)) {
      if (w.id === "classroom" || w.id === "mars") continue; // home base; Mars has its own guided lesson
      const s = w.situations ?? [];
      expect(s.length, w.id).toBeGreaterThanOrEqual(3);
      expect(s.length, w.id).toBeLessThanOrEqual(5);
      expect(new Set(s.map((x) => x.id)).size, w.id).toBe(s.length);
      for (const x of s) expect(x.idea.length, `${w.id}.${x.id}`).toBeLessThan(200);
    }
  });
  it("the market is more than oranges: the bakery, flower stall and toy shop can be pointed at", async () => {
    const m = WORLDS.market;
    for (const id of ["bakery", "flower_stall", "toy_shop"]) expect(m.targets[id], id).toBeTruthy();
    expect(m.situations!.some((x) => /bakery/.test(x.idea))).toBe(true);
    expect(m.situations!.some((x) => /coins?/.test(x.idea))).toBe(true);
  });
  it("the brain hears the situations and is told to vary them", async () => {
    const { buildSystem } = await import("@/lib/brain/server/prompt");
    const sys = buildSystem({ v: 1, learnerId: "l", sessionId: "s", tz: "UTC", world: "market", teacher: "leo", session: 1, input: { kind: "text", text: "hi" }, hintsUsed: 0, history: [], skills: [] } as never);
    expect(sys).toMatch(/situations here \(vary them/);
    expect(sys).toMatch(/the toy shop: count coins/);
  });
});
