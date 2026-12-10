import { describe, expect, it } from "vitest";
import { diagramOnStage, onTable, slicePath, stagePlan, thingForIcon } from "@/lib/kit/diagramStage";
import { TABLE } from "@/lib/kit/layout";
import type { DiagramSpec } from "@/lib/widgets/spec";

const circuit = (gap?: number, offBulb = false): DiagramSpec => ({
  kind: "diagram", layout: "loop", title: "A circuit",
  parts: [{ icon: "battery", label: "Battery" }, { icon: "switch", label: "Switch" }, { icon: "bulb", label: "Bulb", ...(offBulb ? { off: true } : {}) }],
  ...(gap !== undefined ? { gap } : {}),
});
const cycle: DiagramSpec = { kind: "diagram", layout: "cycle", title: "Life cycle", parts: ["egg", "caterpillar", "chrysalis", "butterfly"].map((icon) => ({ icon, label: icon })) };

describe("diagram on the show table", () => {
  it("resolves kit pictures, including the ones whose library id differs from the icon", () => {
    expect(thingForIcon("battery")?.id).toBe("battery");
    expect(thingForIcon("rain")?.id).toBe("rain_cloud");
    expect(thingForIcon("water")?.id).toBe("water_drop");
    expect(thingForIcon("fire")?.id).toBe("flame");
    expect(thingForIcon("unicorn")).toBeNull();
  });
  it("uses the table only when at least half the parts have a picture of ours", () => {
    expect(onTable(circuit())).toBe(true);
    expect(onTable(cycle)).toBe(true);
    expect(onTable({ kind: "diagram", layout: "chain", title: "", parts: [{ icon: "heart", label: "Heart" }, { icon: "lungs", label: "Lungs" }, { icon: "sun", label: "Sun" }] })).toBe(false);
  });
  it("keeps every part and link on the table top", () => {
    for (const spec of [circuit(), cycle, { ...cycle, layout: "chain" as const }]) {
      const plan = stagePlan(spec);
      for (const p of plan.parts) { expect(Math.abs(p.x)).toBeLessThanOrEqual(TABLE.w / 2 - 0.1); expect(Math.abs(p.z)).toBeLessThanOrEqual(TABLE.d / 2 - 0.15); }
      for (const l of plan.links) for (const [x, z] of l.pts) { expect(Math.abs(x)).toBeLessThanOrEqual(TABLE.w / 2); expect(Math.abs(z)).toBeLessThanOrEqual(TABLE.d / 2); }
    }
  });
  it("a complete circuit lights the bulb and lets current flow", () => {
    const plan = stagePlan(circuit());
    expect(plan.lit).toBe(true);
    expect(plan.flow).toBe(true);
    expect(plan.parts.find((p) => p.label === "Bulb")?.glow).toBe(true);
    expect(plan.parts.find((p) => p.label === "Bulb")?.off).toBe(false);
  });
  it("a broken circuit keeps the bulb dark, shows the break and stops the current", () => {
    for (const plan of [stagePlan(circuit(1)), stagePlan(circuit(undefined, true))]) {
      expect(plan.lit).toBe(false);
      expect(plan.flow).toBe(false);
      expect(plan.parts.find((p) => p.label === "Bulb")?.glow).toBe(false);
      expect(plan.parts.find((p) => p.label === "Bulb")?.off).toBe(true);
    }
    const broken = stagePlan(circuit(1));
    expect(broken.links.filter((l) => l.broken)).toHaveLength(1);
    expect(broken.links[1].broken).toBe(true);
  });
  it("a life cycle closes back on itself with arrows and always has flow", () => {
    const plan = stagePlan(cycle);
    expect(plan.links).toHaveLength(4);
    expect(plan.links[3].to).toBe(0);
    expect(plan.links.every((l) => l.arrow)).toBe(true);
    expect(plan.flow).toBe(true);
    expect(plan.lit).toBe(false);
  });
});

describe("diagram on the show table: rules added after review", () => {
  const view = { transit: null, scene: null };
  it("one predicate decides table versus flat picture, and gives way to a trip or a story scene", () => {
    expect(diagramOnStage(circuit(), "classroom", view)).toBe(true);
    expect(diagramOnStage(circuit(), "mars", view)).toBe(true);
    expect(diagramOnStage(circuit(), "classroom", { transit: { to: "mars" }, scene: null })).toBe(false);
    expect(diagramOnStage(circuit(), "classroom", { transit: null, scene: { id: 1 } })).toBe(false);
    expect(diagramOnStage(circuit(), "no-such-world", view)).toBe(false);
    expect(diagramOnStage({ kind: "diagram", layout: "chain", title: "", parts: [{ icon: "heart", label: "a" }, { icon: "lungs", label: "b" }, { icon: "sun", label: "c" }] }, "classroom", view)).toBe(false);
  });
  it("a bulb lights only when something powers the loop", () => {
    expect(stagePlan(circuit()).lit).toBe(true);
    const noPower: DiagramSpec = { kind: "diagram", layout: "loop", title: "", parts: [{ icon: "switch", label: "Switch" }, { icon: "bulb", label: "Bulb" }, { icon: "switch", label: "Switch" }] };
    const plan = stagePlan(noPower);
    expect(plan.lit).toBe(false);
    expect(plan.parts.some((p) => p.glow)).toBe(false);
    expect(plan.parts[1].off).toBe(true);
    expect(stagePlan({ ...circuit(), parts: circuit().parts.map((p) => (p.icon === "battery" ? { icon: "plug", label: "Plug" } : p)) }).lit).toBe(true);
  });
  it("a broken link leaves a stub at each end with a gap between, even on a two-part chain", () => {
    const two: DiagramSpec = { kind: "diagram", layout: "chain", title: "", parts: [{ icon: "sun", label: "Sun" }, { icon: "sprout", label: "Plant" }], gap: 0 };
    for (const spec of [circuit(1), two]) {
      const link = stagePlan(spec).links.find((l) => l.broken)!;
      expect(link.stubs).not.toBeNull();
      const [a, b] = link.stubs!;
      expect(a.length).toBeGreaterThanOrEqual(2);
      expect(b.length).toBeGreaterThanOrEqual(2);
      const first = link.pts[0], last = link.pts[link.pts.length - 1];
      expect(Math.hypot(a[0][0] - first[0], a[0][1] - first[1])).toBeLessThan(1e-6);
      expect(Math.hypot(b[b.length - 1][0] - last[0], b[b.length - 1][1] - last[1])).toBeLessThan(1e-6);
      const ea = a[a.length - 1], sb = b[0];
      expect(Math.hypot(sb[0] - ea[0], sb[1] - ea[1])).toBeGreaterThan(0.02); // a visible gap
    }
    expect(stagePlan(circuit()).links.every((l) => l.stubs === null)).toBe(true);
  });
  it("slicePath copes with an empty or zero-length path", () => {
    expect(slicePath([[0, 0], [0, 0]], 0, 0.3)).toEqual([]);
    expect(slicePath([], 0, 1)).toEqual([]);
  });
});
