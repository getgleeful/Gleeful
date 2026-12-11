/**
 * Which era prop is drawn from which shipped file (time-travel scenes, step 3). Pure data, client and server safe.
 * Manifest-driven: a prop with a row here AND a matching entry in src/lib/assets/manifest.ts is loaded from its file;
 * a prop without one (or whose file is over the era's download budget, or every prop of an era with no files yet) is drawn by CODE as
 * a simple shape from the generic kit, so a missing file never leaves a hole and never breaks a story. Ids only, no URLs.
 */
import { assetById } from "@/lib/assets/manifest";
import { eraById, GENERIC, propOf, PRIM_COLORS, type Era, type PrimShape } from "./eras";

/** Per-era files: prop id -> manifest id and the height (metres, Leo is 1.9) the prop is scaled to. */
export interface EraFile { asset: string; h: number }
/**
 * Download budget for ONE era (docs/TIME_TRAVEL.md section 3: at most 2.0 MB per era on a phone). The rows below are in LOAD
 * PRIORITY order: an era loads its files from the top while the total manifest size stays within this budget; a prop whose file
 * did not make the cut is drawn as its kit stand-in (STAND_IN), exactly like a prop that has no file. Never raise this to fit more
 * files: change the order instead (4 Dec 2026: Egypt has 9 files, 2.51 MB; the first 7 load, 1.88 MB; basket and map_scroll use the kit).
 */
export const ERA_MAX_KB = 2048;
const FILES: ReadonlyMap<string, ReadonlyMap<string, EraFile>> = new Map([
  ["egypt", new Map<string, EraFile>([
    // icons first: what makes it read "ancient Egypt" from the wide arrival shot, then the props a child meets beside Leo
    ["pyramid", { asset: "tp_eg_pyramid", h: 10 }],
    ["sphinx", { asset: "tp_eg_sphinx", h: 2.06 }], // 3 m long
    ["pharaoh", { asset: "tp_eg_pharaoh", h: 1.5 }],
    ["obelisk", { asset: "tp_eg_obelisk", h: 5 }],
    ["palm_tree", { asset: "tp_eg_palm_tree", h: 5 }],
    ["reed_boat", { asset: "tp_eg_reed_boat", h: 1.3 }], // 4 m long
    ["treasure_chest", { asset: "tp_eg_treasure_chest", h: 0.8 }],
    // over the 2 MB budget today (kit stand-ins draw them): kept in priority order so they load if the files above shrink
    ["basket", { asset: "tp_eg_basket", h: 0.7 }],
    ["map_scroll", { asset: "tp_eg_map_scroll", h: 0.55 }],
  ])],
]);
/** The files an era actually loads: its rows in priority order, while the total stays within ERA_MAX_KB (a row without a manifest file is skipped). */
const BUDGETED: ReadonlyMap<string, ReadonlyMap<string, EraFile>> = new Map([...FILES].map(([era, rows]) => {
  let kb = 0;
  const keep = new Map<string, EraFile>();
  for (const [prop, f] of rows) {
    const a = assetById(f.asset);
    if (!a || !a.file || kb + a.kb > ERA_MAX_KB) continue;
    kb += a.kb; keep.set(prop, f);
  }
  return [era, keep] as const;
}));

/** A shape in the fixed kit, picked by code from the prop id. Anything unlisted falls back to a plain box in the slot's colour. */
const STAND_IN: ReadonlyMap<string, { shape: PrimShape; color: keyof typeof PRIM_COLORS; h: number }> = new Map([
  ["sphinx", { shape: "box", color: "sand", h: 1.6 }], ["basket", { shape: "box", color: "clay", h: 0.6 }], ["map_scroll", { shape: "box", color: "cloth", h: 0.35 }], ["treasure_chest", { shape: "box", color: "wood", h: 0.8 }], ["palm_tree", { shape: "palm", color: "leaf", h: 3.6 }], ["obelisk", { shape: "pillar", color: "stone", h: 4 }], ["reed_boat", { shape: "boat", color: "wood", h: 0.9 }],
  ["colosseum", { shape: "tower", color: "stone", h: 5 }], ["column", { shape: "pillar", color: "stone", h: 2.6 }], ["castle", { shape: "tower", color: "stone", h: 5 }], ["temple", { shape: "tower", color: "stone", h: 4 }],
  ["yurt", { shape: "tent", color: "cloth", h: 2.2 }], ["caravel", { shape: "boat", color: "wood", h: 2.4 }], ["galleon", { shape: "boat", color: "wood", h: 2.6 }], ["voyaging_canoe", { shape: "boat", color: "wood", h: 1 }],
  ["longship", { shape: "boat", color: "wood", h: 2 }], ["longhouse", { shape: "tent", color: "clay", h: 2.4 }], ["great_wall", { shape: "tower", color: "stone", h: 4 }], ["pagoda", { shape: "tower", color: "clay", h: 4 }],
  ["step_temple", { shape: "cone", color: "stone", h: 4.5 }], ["olive_tree", { shape: "tree", color: "leaf", h: 3 }], ["ceiba_tree", { shape: "tree", color: "leaf", h: 4 }],
]);
/** Height (metres) of each kit shape; Leo is 1.9. */
export const PRIM_H: Readonly<Record<PrimShape, number>> = { box: 0.9, sphere: 0.9, cone: 1.8, pillar: 2.4, tree: 3, boat: 0.9, tent: 1.8, tower: 4, palm: 3.6, pine: 3, snowman: 1.1, house: 3.2, lamp: 2.4 };
/** Backdrop props are bigger than anything beside Leo; the default stand-in follows the slot. */
const SLOT_H = { backdrop: 4.5, far: 3, left: 1.4, right: 1.4, front: 0.7 } as const;

export type PropDraw = { kind: "file"; asset: string; url: string; h: number } | { kind: "prim"; shape: PrimShape; color: keyof typeof PRIM_COLORS; h: number };

/** How one prop id of this era is drawn, or null when the id is not allowed in this era (the validated table decides, never the caller). */
export function propDraw(eraId: unknown, propId: unknown): PropDraw | null {
  const era = eraById(eraId);
  if (!era || typeof propId !== "string") return null;
  const p = propOf(era, propId);
  if (!p) return null;
  const f = BUDGETED.get(era.id)?.get(propId);
  const a = f ? assetById(f.asset) : undefined;
  if (f && a && a.file) return { kind: "file", asset: a.id, url: `/assets/${a.file}`, h: f.h };
  if (p.prim) return { kind: "prim", shape: p.prim.shape, color: p.prim.color, h: PRIM_H[p.prim.shape] };
  const s = STAND_IN.get(propId);
  if (s) return { kind: "prim", shape: s.shape, color: s.color, h: s.h };
  return { kind: "prim", shape: "box", color: "clay", h: SLOT_H[p.slot] };
}

/** Every file an era loads (within ERA_MAX_KB, priority order; for the preload and the size tests). */
export function eraFiles(eraId: string): readonly EraFile[] {
  const m = BUDGETED.get(eraId);
  return m ? [...m.values()] : [];
}
/** An era is "scene ready" when every file row has a manifest entry (its `assets` flag in eras.ts says the same). */
export const eraHasFiles = (era: Era): boolean => eraFiles(era.id).length > 0 && eraFiles(era.id).every((f) => !!assetById(f.asset)?.file);
/** The era the stage draws: unknown id -> generic row. */
export const stageEra = (id: unknown): Era => (eraById(id) ?? GENERIC);
