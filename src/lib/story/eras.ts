/**
 * The FIXED era table for time-travel story scenes (docs/TIME_TRAVEL.md, step 1). Pure data, safe on client and server.
 * The model may only NAME ids from this table (an era, up to 2 props per beat, a camera preset); code places everything
 * and drops anything unknown. Lookups go through Maps / Object.hasOwn, so "__proto__" and "constructor" are just unknown
 * ids. Nothing here loads a file: props are ids only until step 2 adds assets (`assets: false` = cards only for now).
 * Same style as visuals.ts: one table, one safe lookup, the prompt is built from the table.
 */
import type { SettingId } from "@/lib/scene/frame";

export const CAM_IDS = ["wide", "medium", "close"] as const;
export type CamId = (typeof CAM_IDS)[number];
const CAM_SET: ReadonlySet<string> = new Set(CAM_IDS);
export const isCamId = (v: unknown): v is CamId => typeof v === "string" && CAM_SET.has(v);

/** [portrait, landscape] pair, like SHOT in CameraRig: camera distance and look-at height, both in metres (Leo is 1.9 m; tuned in step 3 from screenshots). */
export type CamPreset = readonly [portrait: readonly [dist: number, lookY: number], landscape: readonly [dist: number, lookY: number]];
export const CAMS: Readonly<Record<CamId, CamPreset>> = {
  wide: [[9.2, 1.1], [9.0, 1.0]],
  medium: [[6.4, 1.05], [5.8, 1.0]],
  close: [[3.9, 1.35], [3.4, 1.35]],
};

export const SLOT_NAMES = ["backdrop", "left", "right", "front", "far"] as const;
export type SlotName = (typeof SLOT_NAMES)[number];
/** [x, z, scale] in era-group space. Code places props; the model never gives numbers. */
export type Slot = readonly [x: number, z: number, scale: number];

export const MAX_PROPS_PER_BEAT = 2;
export const MAX_PROPS_ON_STAGE = 5;
export const MAX_PROPS_PER_ERA = 9;

/** Fixed colour palette for the primitive kit (code picks the colour from the id; the model never gives one). */
export const PRIM_COLORS = { sand: "#dcc08a", stone: "#b9afa0", clay: "#c4854d", leaf: "#7fa95f", sea: "#6a9ec4", cloth: "#eee2c8", wood: "#9a6b3d", sun: "#f0c05a" } as const;
export type PrimShape = "box" | "sphere" | "cone" | "pillar" | "tree" | "boat" | "tent" | "tower"
  /** Not in the model-visible kit: only an era stand-in table (eraAssets.ts) uses it (the Egypt palm), drawn in code until a file exists. */
  | "palm"
  /** Not in the model-visible kit either: the winter town draws these in code (registry.ts `winter`). */
  | "pine" | "snowman" | "house" | "lamp";
export interface EraProp { id: string; slot: SlotName; enter: "pop" | "rise" | "fade"; /** Set only for the generic kit: a simple shape drawn by code, no file. */ prim?: { shape: PrimShape; color: keyof typeof PRIM_COLORS } }
export interface Era {
  id: string;
  /** Our text, shown on screen. */
  label: string;
  setting: SettingId;
  slots: Readonly<Record<SlotName, Slot>>;
  props: readonly EraProp[];
  /** true = a serious era: no props, cards only. */
  sober: boolean;
  /** false until step 2 ships its files: the era id is valid but the stage shows cards. */
  assets: boolean;
  /** Words that pick this era when the model named none (whole-word, lower case). */
  keywords: readonly string[];
}

const SLOTS: Era["slots"] = { backdrop: [3.5, -30, 1], left: [-2.3, -1.2, 1], right: [2.3, -1.2, 1], front: [1.15, 0.8, 1], far: [-3.4, -8, 1] };
const prim = (id: PrimShape, slot: SlotName, color: keyof typeof PRIM_COLORS): EraProp => ({ id, slot, enter: "pop", prim: { shape: id, color } });
const p = (id: string, slot: SlotName, enter: EraProp["enter"] = "pop"): EraProp => ({ id, slot, enter });

/** The fallback tier: used when no named era fits or its files are not ready. Neutral backdrop plus a small fixed kit of simple shapes. */
export const GENERIC_ERA_ID = "generic";
export const GENERIC: Era = {
  id: GENERIC_ERA_ID, label: "A pretend place", setting: "countryside", slots: SLOTS, sober: false, assets: true, keywords: [],
  props: [prim("box", "right", "clay"), prim("sphere", "left", "sun"), prim("cone", "far", "sand"), prim("pillar", "left", "stone"), prim("tree", "far", "leaf"), prim("boat", "front", "wood"), prim("tent", "right", "cloth"), prim("tower", "backdrop", "stone")],
};

export const ERAS: readonly Era[] = [
  { id: "egypt", label: "Ancient Egypt, about 2500 BC", setting: "desert", slots: SLOTS, sober: false, assets: true,
    props: [p("pyramid", "backdrop", "rise"), p("pharaoh", "right"), p("basket", "front"), p("treasure_chest", "left"), p("map_scroll", "front", "fade"), p("sphinx", "left"), p("palm_tree", "far", "rise"), p("obelisk", "far", "rise"), p("reed_boat", "left")],
    keywords: ["egypt", "egyptian", "egyptians", "pharaoh", "pharaohs", "pyramid", "pyramids", "sphinx", "nile", "cleopatra", "tutankhamun"] },
  { id: "rome", label: "Ancient Rome, about 100 AD", setting: "ancient_city", slots: SLOTS, sober: false, assets: false,
    props: [p("colosseum", "backdrop", "rise"), p("column", "left", "rise"), p("chariot", "right"), p("amphora", "front"), p("laurel", "front", "fade")],
    keywords: ["rome", "roman", "romans", "colosseum", "gladiator", "gladiators", "caesar", "aqueduct"] },
  { id: "medieval", label: "Medieval Europe, about 1200 AD", setting: "ancient_city", slots: SLOTS, sober: false, assets: false,
    props: [p("castle", "backdrop", "rise"), p("knight", "right"), p("cart", "left"), p("banner_pole", "far", "rise")],
    keywords: ["medieval", "castle", "castles", "knight", "knights", "middle ages", "cathedral"] },
  { id: "greek", label: "Ancient Greece, about 450 BC", setting: "ancient_city", slots: SLOTS, sober: false, assets: false,
    props: [p("temple", "backdrop", "rise"), p("philosopher", "right"), p("vase", "front"), p("olive_tree", "far", "rise"), p("scroll", "front", "fade")],
    keywords: ["greece", "greek", "greeks", "athens", "parthenon", "olympic", "olympics", "socrates", "philosopher", "philosophers"] },
  { id: "silk_road", label: "The Silk Road, about 1000 AD", setting: "desert", slots: SLOTS, sober: false, assets: false,
    props: [p("yurt", "backdrop", "rise"), p("camel", "right"), p("silk_bale", "front"), p("lantern", "left")],
    keywords: ["silk road", "caravan", "caravans", "camel", "camels", "marco polo", "samarkand"] },
  { id: "pacific", label: "The Pacific Ocean, about 1500 AD", setting: "seaside", slots: SLOTS, sober: false, assets: false,
    props: [p("voyaging_canoe", "right"), p("caravel", "backdrop", "rise"), p("galleon", "far", "rise"), p("palm_tree", "left", "rise")],
    keywords: ["pacific", "polynesia", "polynesian", "navigator", "navigators", "voyaging", "canoe", "galleon", "magellan", "caravel"] },
  { id: "china", label: "Ancient China, about 200 BC", setting: "ancient_city", slots: SLOTS, sober: false, assets: false,
    props: [p("great_wall", "backdrop", "rise"), p("pagoda", "left", "rise"), p("lantern", "front"), p("dragon_boat", "right")],
    keywords: ["china", "chinese", "great wall", "pagoda", "dynasty", "dynasties", "terracotta", "emperor qin"] },
  { id: "maya", label: "The Maya, about 700 AD", setting: "ancient_city", slots: SLOTS, sober: false, assets: false,
    props: [p("step_temple", "backdrop", "rise"), p("jaguar_statue", "left"), p("maize_basket", "front"), p("ceiba_tree", "far", "rise")],
    keywords: ["maya", "mayan", "mayans", "chichen itza", "tikal", "yucatan"] },
  { id: "viking", label: "The Viking Age, about 900 AD", setting: "seaside", slots: SLOTS, sober: false, assets: false,
    props: [p("longship", "backdrop", "rise"), p("round_shield", "front"), p("longhouse", "left", "rise"), p("rune_stone", "right")],
    keywords: ["viking", "vikings", "longship", "longships", "norse", "scandinavia"] },
];

export type EraId = string;
export const ERA_IDS: readonly string[] = [...ERAS.map((e) => e.id), GENERIC_ERA_ID];
const ERA_BY_ID: ReadonlyMap<string, Era> = new Map([...ERAS, GENERIC].map((e) => [e.id, e]));
const PROPS_BY_ERA: ReadonlyMap<string, ReadonlyMap<string, EraProp>> = new Map([...ERAS, GENERIC].map((e) => [e.id, new Map(e.props.map((x) => [x.id, x]))]));

export const eraById = (id: unknown): Era | undefined => (typeof id === "string" ? ERA_BY_ID.get(id) : undefined);
/** A prop of this era, else (fallback kit) a primitive of the generic row. */
export const propOf = (era: Era, id: unknown): EraProp | undefined => (typeof id === "string" ? (PROPS_BY_ERA.get(era.id)?.get(id) ?? PROPS_BY_ERA.get(GENERIC_ERA_ID)?.get(id)) : undefined);
/** What the stage may actually draw: an era whose files are not ready plays as the generic row. */
export const playableEra = (e: Era): Era => (e.assets ? e : GENERIC);

/** Coarse topic buckets for the miss counter (enum ids only, never child text): which assets to make next. */
export const MISS_CATEGORIES = ["space", "ocean", "jungle", "desert", "mountain", "farm", "city", "castle", "animals", "other"] as const;
export type MissCategory = (typeof MISS_CATEGORIES)[number];
const MISS_WORDS: ReadonlyArray<readonly [MissCategory, RegExp]> = [
  ["space", /\b(space|planet|planets|moon|mars|star|stars|rocket|astronaut|galaxy|sun)\b/i],
  ["ocean", /\b(ocean|sea|ship|ships|island|islands|whale|whales|reef|boat|boats|titanic|pirate|pirates)\b/i],
  ["jungle", /\b(jungle|rainforest|forest|amazon|tree|trees)\b/i],
  ["desert", /\b(desert|sahara|oasis|dune|dunes)\b/i],
  ["mountain", /\b(mountain|mountains|volcano|everest|glacier|alps|andes)\b/i],
  ["farm", /\b(farm|farmer|farmers|harvest|village|rice)\b/i],
  ["city", /\b(city|cities|town|market|bridge|tower|railway|train|factory)\b/i],
  ["castle", /\b(castle|king|queen|palace|emperor|empire|temple)\b/i],
  ["animals", /\b(animal|animals|dinosaur|dinosaurs|bird|birds|elephant|lion|tiger|insect|butterfly)\b/i],
];
export const missCategory = (text: string): MissCategory => (text.length <= 4000 ? (MISS_WORDS.find(([, re]) => re.test(text))?.[0] ?? "other") : "other");
export const MISS_REASONS = ["no_era_keyword", "unknown_era_id", "unknown_prop_id"] as const;
export type MissReason = (typeof MISS_REASONS)[number];
export interface EraMiss { reason: MissReason; category: MissCategory }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
const KEYWORD_RE: ReadonlyArray<readonly [Era, RegExp]> = ERAS.map((e) => [e, new RegExp(`(?<![\\p{L}\\p{N}])(?:${e.keywords.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "iu")] as const);
/** The zero-cost fallback: the first era whose keyword appears as a whole word in the text. No model call. */
export function eraFromText(text: unknown): Era | undefined {
  if (typeof text !== "string" || text.length > 4000) return undefined;
  for (const [e, re] of KEYWORD_RE) if (re.test(text)) return e;
  return undefined;
}

/**
 * Words too general to prove an era ("camels" is not the Silk Road, "castle" is not medieval Europe). They stay in `keywords` for the
 * (unused by staging) topic guess but never justify a dated scene.
 */
const WEAK = new Set(["camel", "camels", "navigator", "navigators", "dynasty", "dynasties", "castle", "castles", "knight", "knights", "philosopher", "philosophers", "olympic", "olympics", "canoe", "caravan", "caravans", "voyaging", "galleon", "caravel", "emperor", "pagoda", "scandinavia"]);
const STRONG_RE: ReadonlyMap<string, RegExp> = new Map(ERAS.map((e) => {
  const words = [...e.keywords.filter((k) => !WEAK.has(k)), e.id.replace("_", " ")];
  return [e.id, new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "iu")] as const;
}));
/** Does this text (the child's QUESTION) name the era with a strong word? The allow-list for showing a dated scene. */
export function eraNamedIn(era: Era, text: unknown): boolean {
  if (typeof text !== "string" || text.length > 4000) return false;
  return STRONG_RE.get(era.id)?.test(text) ?? false;
}

/** The prompt lines for both prompts (small: ids only, about 40 tokens). */
export const ERA_PROMPT = `Optional staging (ids only, skip if unsure): era (${ERA_IDS.join(" ")}), per beat props (max ${MAX_PROPS_PER_BEAT}) and cam (${CAM_IDS.join(" ")}). Props by era: ${ERAS.map((e) => `${e.id}: ${e.props.map((x) => x.id).join(" ")}`).join("; ")}; any era: ${GENERIC.props.map((x) => x.id).join(" ")}.`;
