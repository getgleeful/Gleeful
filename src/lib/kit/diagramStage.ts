/**
 * A teaching diagram (src/lib/widgets/spec.ts DiagramSpec) set out on the show table: each part is the picture of our own 3D model of it
 * (or a drawn icon when we have no model yet), joined by arrows or wires, with glowing current when a circuit is complete.
 * The parts always stand in ONE row (the camera sees the table from a low angle, so a ring would hide its own parts); a cycle or loop closes
 * with a return arrow or wire along the front edge. Pure geometry in table units (x across, z toward the child; the table is TABLE.w by TABLE.d). Nothing here comes from the model
 * except the already-validated spec. Used by src/components/scene/KitTable.tsx; the flat picture in WidgetPanel is the fallback.
 */
import { DIAGRAM_ICONS, type DiagramSpec } from "@/lib/widgets/spec";
import { WORLDS } from "@/lib/worlds/registry";
import { kitThingById, resolveThing, type KitThing } from "./things";

type XZ = [number, number];
export interface StagePart { x: number; z: number; size: number; label: string; thing: KitThing | null; emoji: string | null; off: boolean; /** a bulb that is on */ glow: boolean }
export interface StageLink { from: number; to: number; /** points along the link on the table top, from its first part to the next */ pts: XZ[]; broken: boolean; arrow: boolean; /** a broken link: the two short pieces of wire that are left, each at one end (empty when the link is whole) */ stubs: [XZ[], XZ[]] | null }
export interface StagePlan { layout: DiagramSpec["layout"]; parts: StagePart[]; links: StageLink[]; /** current / energy runs along the links */ flow: boolean; lit: boolean; /** the link that is broken, if any */ gap?: number; /** distance between neighbouring parts, so name cards can fit between them */ spacing: number }

/** Icons whose everyday name differs from the library id. */
const ICON_ALIAS: Record<string, string> = { rain: "rain_cloud", water: "water_drop", fire: "flame" };
export function thingForIcon(icon: string): KitThing | null {
  return kitThingById(ICON_ALIAS[icon] ?? icon) ?? resolveThing(icon);
}

/** The table shows a diagram only when at least half of its parts have a picture of our own; otherwise the flat drawing does the job better. */
export function onTable(spec: DiagramSpec): boolean {
  return spec.parts.filter((p) => thingForIcon(p.icon)).length * 2 >= spec.parts.length;
}

/**
 * ONE answer to "does this diagram stand on the show table?", used by the picture panel, the table and the camera, so they can never disagree
 * (a diagram on screen as a caption with nothing on the table, or the table drawn while the flat picture also shows).
 * It needs pictures of our own, a world that has a station, and no world trip or story scene in the way of the table shot.
 */
export function diagramOnStage(spec: DiagramSpec, world: string, view: { transit: unknown; scene: unknown }): boolean {
  if (view.transit || view.scene) return false;
  return onTable(spec) && world in WORLDS && !!WORLDS[world as keyof typeof WORLDS].station;
}

/** The row stands on the front half of the table, clear of the tutor's hands behind it. */
const ROW = 0.1;
const even = (n: number, span: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -span / 2 + (i * span) / (n - 1)));
const dist = (a: XZ, b: XZ) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Drop the points of a path that lie within r of its ends, so a link starts and stops at the pictures' edges. */
function trim(pts: XZ[], r: number): XZ[] {
  const a = pts[0], b = pts[pts.length - 1];
  const keep = pts.filter((p) => dist(p, a) >= r && dist(p, b) >= r);
  if (keep.length >= 2) return keep;
  const mid = pts[Math.floor(pts.length / 2)];
  return [mid, mid];
}

/** The part of a path between two fractions of its length (0 to 1), with the cut ends worked out exactly. Empty if the path has no length. */
export function slicePath(pts: XZ[], f0: number, f1: number): XZ[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const total = cum[cum.length - 1];
  if (!(total > 1e-6)) return [];
  const at = (d: number): XZ => {
    let i = 1;
    while (i < pts.length - 1 && cum[i] < d) i++;
    const seg = cum[i] - cum[i - 1] || 1, u = Math.min(1, Math.max(0, (d - cum[i - 1]) / seg));
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u];
  };
  const a = f0 * total, b = f1 * total;
  return [at(a), ...pts.filter((_, i) => cum[i] > a + 1e-6 && cum[i] < b - 1e-6), at(b)];
}

export function stagePlan(spec: DiagramSpec): StagePlan {
  const n = spec.parts.length;
  const size = spec.layout === "chain" ? (n <= 3 ? 0.36 : n === 4 ? 0.32 : 0.28) : n <= 4 ? 0.3 : 0.27;
  const at: XZ[] = even(n, Math.min(1.64, (n - 1) * 0.46)).map((x) => [x, ROW] as XZ);

  const bulbOn = (i: number) => DIAGRAM_ICONS[spec.parts[i].icon] === DIAGRAM_ICONS.bulb && !spec.parts[i].off;
  const complete = spec.gap === undefined && !spec.parts.some((p) => p.off);
  const hasBulb = spec.parts.some((p) => p.icon === "bulb");
  // A bulb only lights when something powers the loop (a battery or a plug) and nothing is broken or switched off.
  const hasPower = spec.parts.some((p) => p.icon === "battery" || p.icon === "plug");
  const lit = spec.layout === "loop" && hasBulb && hasPower && complete;

  const parts: StagePart[] = spec.parts.map((p, i) => ({
    x: at[i][0], z: at[i][1], size, label: p.label, thing: thingForIcon(p.icon),
    emoji: DIAGRAM_ICONS[p.icon] ?? null, off: !!p.off || (hasBulb && spec.layout === "loop" && p.icon === "bulb" && !lit), glow: lit && bulbOn(i),
  }));

  const count = spec.layout === "chain" ? n - 1 : n;
  const FRONT = 0.37, FOOT = ROW + 0.07; // the return path runs along the front edge, from under the last part to under the first
  const links: StageLink[] = Array.from({ length: count }, (_, k) => {
    const j = (k + 1) % n;
    let pts: XZ[];
    if (k < n - 1) {
      pts = trim(Array.from({ length: 9 }, (_, s) => [at[k][0] + ((at[j][0] - at[k][0]) * s) / 8, ROW] as XZ), size * 0.38);
    } else {
      const x0 = at[n - 1][0], x1 = at[0][0], leg = (a: number, b: number, x: number) => Array.from({ length: 6 }, (_, s) => [x, a + ((b - a) * s) / 5] as XZ);
      const across = Array.from({ length: 9 }, (_, s) => [x0 + ((x1 - x0) * s) / 8, FRONT] as XZ);
      pts = [...leg(FOOT, FRONT, x0), ...across.slice(1, -1), ...leg(FRONT, FOOT + 0.05, x1)];
    }
    const broken = spec.gap === k;
    // A broken link keeps a short stub at each end (a third of the way in, at most) and a clear gap between, whatever the link's length.
    const stubs: [XZ[], XZ[]] | null = broken ? [slicePath(pts, 0, 0.3), slicePath(pts, 0.7, 1)] : null;
    return { from: k, to: j, pts, broken, arrow: spec.layout !== "loop", stubs };
  });
  return { layout: spec.layout, parts, links, flow: spec.layout === "loop" ? lit || (!hasBulb && complete) : true, lit, spacing: n > 1 ? Math.abs(at[1][0] - at[0][0]) : 1, ...(spec.gap !== undefined ? { gap: spec.gap } : {}) };
}
