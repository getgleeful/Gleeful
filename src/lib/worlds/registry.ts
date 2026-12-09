/**
 * Worlds are DATA. A world declares where the teacher can stand, what can be
 * pointed at or tapped, which questions it can ask, its facts and sources, and
 * how to travel there. The renderer maps a world's `environment` to a prepared
 * scene component; the brain (scripted now, Claude later) can only reference
 * ids declared here. Adding a subject = adding a world entry + (if needed) a
 * new reusable environment. Nothing here is executable.
 */
import type { Action } from "@/lib/scene/commands";

export type WorldId = "classroom" | "mars" | "market" | "rainforest";
export type Environment = "classroom" | "planet_surface" | "market" | "place";
/** How the camera frames a world: indoors (close) or outdoors (higher, wider). */
export type Framing = "indoor" | "outdoor";
export type Transit = "space_flight" | "fade";

export interface Source { id: string; title: string; url: string; note?: string }
export interface Fact { id: string; text: string; sourceId: string }
export interface QuestionOption { id: string; label: string; correct: boolean; keywords: string[] }
export interface Question { id: string; skill: string; prompt: string; options: QuestionOption[]; hint: string; explain: string }
export interface Interactive { label: string; inspect: { title: string; body: string; factIds: string[]; hint?: string; closeLabel?: string } }

/**
 * Where the show moves (count, share, sort: src/lib/kit) happen in a world, built from the world's own kind of furniture:
 * a table in the classroom, a market counter with baskets, a rover tray with sample bins on Mars (founder, 9 Dec 2026:
 * "not just the table, we want this to be as immersive as we can"). The tutor walks to `show_spot` (one of `spots`) behind it.
 */
export interface Station { x: number; z: number; look: "table" | "stall" | "rover" | "log" }

/**
 * A world drawn by the WORLD BUILDER (src/components/scene/PlaceScene.tsx) from data alone (founder, 9 Dec 2026: "New
 * worlds. Every new topic!"). `id` is the prop's target id (pointAt, inviteTap, a tap); `asset` is a manifest id with a
 * file, or `prim` is a simple shape from the fixed kit. `h` is its height in metres; `y` lifts it (a frog on a log).
 */
export interface PlaceProp {
  id: string; x: number; z: number; h: number; y?: number; rotY?: number;
  asset?: string;
  prim?: { shape: "box" | "sphere" | "cone" | "pillar" | "tree" | "boat" | "tent" | "tower"; color: "sand" | "stone" | "clay" | "leaf" | "sea" | "cloth" | "wood" | "sun" };
}
export interface Place { ground: string; props: PlaceProp[] }

export interface WorldDef {
  id: WorldId;
  title: string;
  subject: string;
  /**
   * What this world SHOWS, in the tutor's words (prompt: `bestFor`), and, for SKILL worlds only, the plain whole words in a
   * child's line that mean "take me there" (`goWords`, lower case). Visual learning is the product: when a topic fits a
   * world, the tutor takes the child there first instead of only talking (founder, 9 Dec 2026). Worlds about people,
   * places and things (Mars) have no goWords: those questions are stories first, and a forced trip would fight the story rules.
   */
  bestFor?: string;
  goWords?: string[];
  /** Shown on screen while inside the world. Required for anything simulated. */
  simulationNotice?: string;
  environment: Environment;
  framing: Framing;
  /** Background colour behind the world (also the travel flash colour). */
  background: string;
  /** Texture key for the planet seen while flying here (space_flight only). */
  planet?: "mars";
  /** How to arrive here from the hub. */
  transit: Transit;
  /** The teacher wears a space helmet here (honesty: no unprotected humans in space). */
  helmet: boolean;
  arrivalSpot: string;
  /**
   * Whole-body actions the teacher may act out here. Default safe set is run/jump/eat/sit/clap.
   * Add "swim" only where the scene has water and "climb" only where something is climbable
   * (neither exists in any world yet). Mars has no "eat": the teacher wears a helmet there.
   */
  actions: Action[];
  spots: Record<string, [x: number, z: number]>;
  /** Set for worlds drawn from data by the world builder (environment "place"). */
  place?: Place;
  /** The show spot for count / share / sort, if this world has one (needs a `show_spot` in `spots`). */
  station?: Station;
  /** Things the teacher may point at. Positions are live (from the scene); labels are for the brain. */
  targets: Record<string, string>;
  interactive: Record<string, Interactive>;
  questions: Record<string, Question>;
  facts: Fact[];
  sources: Source[];
  reviewStatus: "pending human review" | "reviewed";
}

const CCSS_G3_OA: Source = {
  id: "ccss_math_3_oa", title: "Common Core State Standards, Grade 3, Operations & Algebraic Thinking (3.OA.A.2, 3.OA.A.3, 3.OA.B.6)",
  url: "https://www.thecorestandards.org/Math/Content/3/OA/",
  note: "Division as sharing into equal groups or making groups of a size; division as an unknown-factor problem.",
};
const NASA_MARS: Source = { id: "nasa_spaceplace_mars", title: "All About Mars — NASA Space Place", url: "https://spaceplace.nasa.gov/all-about-mars/en/" };

const NATGEO_RAINFOREST: Source = { id: "natgeo_edu_rainforest", title: "Rain Forest — National Geographic Education", url: "https://education.nationalgeographic.org/resource/rain-forest/" };
const NATGEO_KIDS_RAINFOREST: Source = { id: "natgeo_kids_rainforest", title: "Rainforest Habitat — National Geographic Kids", url: "https://kids.nationalgeographic.com/nature/habitats/article/rain-forest" };
const ADW_TARSIER: Source = { id: "adw_philippine_tarsier", title: "Tarsius syrichta (Philippine tarsier) — Animal Diversity Web, University of Michigan", url: "https://animaldiversity.org/accounts/Tarsius_syrichta" };
const BRITANNICA_TARSIER: Source = { id: "britannica_kids_tarsier", title: "Tarsier — Britannica Kids", url: "https://kids.britannica.com/students/article/tarsier/71331" };
const RA_SUMATRAN_TIGER: Source = { id: "ra_sumatran_tiger", title: "Sumatran Tiger — Rainforest Alliance", url: "https://rainforest-alliance.org/species/sumatran-tiger" };

export const WORLDS: Record<WorldId, WorldDef> = {
  classroom: {
    id: "classroom",
    title: "Classroom",
    subject: "hub",
    environment: "classroom",
    framing: "indoor",
    background: "#f3e7d3",
    transit: "fade",
    helmet: false,
    arrivalSpot: "center",
    actions: ["run", "jump", "hop", "eat", "sit", "clap"],
    spots: { center: [-0.15, -0.7], board_side: [-1.35, -1.75], desk_side: [0.95, -0.9], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "table" },
    targets: { board: "the classroom board", mars_globe: "a small globe of planet Earth on the desk (our home planet, not Mars)", bookshelf: "the bookshelf", window: "the window" },
    interactive: {},
    questions: {
      q_red_recall: {
        id: "q_red_recall", skill: "science.mars.red_color",
        prompt: "Quick check, no hints: what makes Mars look red?",
        options: [
          { id: "fire", label: "Lots of fire", correct: false, keywords: ["fire", "burn", "lava", "hot"] },
          { id: "rust", label: "Iron that has rusted", correct: true, keywords: ["rust", "iron", "oxid"] },
          { id: "paint", label: "Red dust from rovers", correct: false, keywords: ["rover", "paint", "robot"] },
        ],
        hint: "", // later checks are deliberately unassisted
        explain: "Mars looks red because iron in its rocks and dust has rusted.",
      },
      q_share_recall: {
        id: "q_share_recall", skill: "math.division.equal_share",
        prompt: "Quick check, no hints: 10 cookies shared equally on 2 plates. How many on each plate?",
        options: [
          { id: "two", label: "2", correct: false, keywords: ["=2", "=two", "~to", "~too"] },
          { id: "five", label: "5", correct: true, keywords: ["=5", "=five"] },
          { id: "eight", label: "8", correct: false, keywords: ["=8", "=eight", "~ate"] },
        ],
        hint: "",
        explain: "10 shared equally into 2 groups is 5 in each, because 2 groups of 5 make 10.",
      },
      q_floor_recall: {
        id: "q_floor_recall", skill: "science.habitats.rainforest_layers",
        prompt: "Quick check, no hints: in a rainforest, where do fallen leaves rot quickly in the dark?",
        options: [
          { id: "floor", label: "On the forest floor", correct: true, keywords: ["floor", "ground", "bottom"] },
          { id: "canopy", label: "Up in the canopy", correct: false, keywords: ["canopy", "top"] },
          { id: "sky", label: "In the sky", correct: false, keywords: ["sky", "cloud"] },
        ],
        hint: "",
        explain: "The forest floor is dark and damp, and leaves that fall there rot quickly.",
      },
    },
    facts: [],
    sources: [],
    reviewStatus: "pending human review",
  },
  mars: {
    id: "mars",
    title: "Mars",
    subject: "science",
    bestFor: "Mars, the red planet, rovers, craters and volcanoes on Mars: the child stands on Mars and taps a rock, a crater and a volcano",
    simulationNotice: "Virtual field trip · a simulation, not real Mars",
    environment: "planet_surface",
    framing: "outdoor",
    background: "#d8a47e",
    planet: "mars",
    transit: "space_flight",
    helmet: true,
    arrivalSpot: "landing",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { landing: [0, 0], rock_side: [0.55, -0.55], crater_edge: [-2.9, -4.9], mountain_view: [3.0, -4.2], show_spot: [0.1, -0.15] },
    station: { x: 0.1, z: 1.05, look: "rover" },
    targets: { rock_1: "a reddish rock near you", crater: "a crater", mountain: "Olympus Mons, a giant volcano far away", ground: "the red dusty ground", sky: "the Martian sky" },
    interactive: {
      rock_1: {
        label: "Rock",
        inspect: {
          title: "Rusty iron minerals",
          body: "This rock and its dust contain iron. Over a very long time the iron rusted, which gives Mars its reddish colour.",
          factIds: ["red"],
          hint: "Drag the rock to spin it.",
        },
      },
    },
    questions: {
      q_red: {
        id: "q_red", skill: "science.mars.red_color",
        prompt: "So, why do you think Mars looks red?",
        options: [
          { id: "hot", label: "Because it is very hot", correct: false, keywords: ["hot", "heat", "fire", "burn"] },
          { id: "rust", label: "Because iron has rusted", correct: true, keywords: ["rust", "iron", "oxid"] },
          { id: "sun", label: "Because the Sun paints it", correct: false, keywords: ["sun", "light", "paint"] },
        ],
        hint: "Mars is actually very cold. Think about what happens to an iron bike left out in the rain.",
        explain: "Mars looks red because iron in its rocks and dust has rusted, a bit like an old bike left in the rain.",
      },
    },
    facts: [
      { id: "fourth", text: "Mars is the fourth planet from the Sun.", sourceId: NASA_MARS.id },
      { id: "red", text: "Mars looks red because iron minerals in its rocks and dust have rusted (oxidised).", sourceId: NASA_MARS.id },
      { id: "air", text: "Mars has a very thin atmosphere, mostly carbon dioxide. People could not breathe there and would need spacesuits.", sourceId: NASA_MARS.id },
      { id: "cold", text: "Mars is a cold desert planet.", sourceId: NASA_MARS.id },
      { id: "visitors", text: "Only robots, such as rovers, have visited Mars so far.", sourceId: NASA_MARS.id },
      { id: "volcano", text: "Mars has the largest volcano in the solar system, Olympus Mons. Mars's volcanoes are not active now.", sourceId: NASA_MARS.id },
      { id: "craters", text: "Craters on Mars were made when space rocks crashed into its surface.", sourceId: NASA_MARS.id },
    ],
    sources: [NASA_MARS],
    reviewStatus: "pending human review",
  },
  market: {
    id: "market",
    title: "Fair Share Market",
    subject: "math",
    bestFor: "division, dividing, sharing equally, equal groups, how many in each group: the child watches 12 oranges dealt into 3 baskets one at a time",
    goWords: ["division", "divide", "divides", "dividing", "divided", "share equally", "sharing equally", "shared equally", "equal share", "equal shares", "equal groups", "equal sharing"],
    simulationNotice: "Pretend market · a practice scene",
    environment: "market",
    framing: "indoor",
    background: "#ffe6bf",
    transit: "fade",
    helmet: false,
    arrivalSpot: "center",
    actions: ["run", "jump", "hop", "eat", "sit", "clap"],
    spots: { center: [-0.15, -0.7], stall_side: [-0.35, -0.9], basket_side: [2.25, -0.9], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "stall" },
    targets: { crate: "a crate of 12 oranges", basket_1: "the first basket", basket_2: "the second basket", basket_3: "the third basket", stall: "the market stall" },
    interactive: {
      crate: {
        label: "Crate of oranges",
        inspect: {
          title: "Sharing 12 oranges",
          body: "Watch the oranges go into the 3 baskets one at a time, round and round, so every basket gets the same number.",
          factIds: ["equal", "each"],
          hint: "Watch the oranges move.",
          closeLabel: "Close",
        },
      },
    },
    questions: {
      q_share: {
        id: "q_share", skill: "math.division.equal_share",
        prompt: "12 oranges shared equally into 3 baskets. How many in each basket?",
        options: [
          { id: "three", label: "3", correct: false, keywords: ["=3", "=three"] },
          { id: "four", label: "4", correct: true, keywords: ["=4", "=four", "~for"] },
          { id: "six", label: "6", correct: false, keywords: ["=6", "=six"] },
        ],
        hint: "Count the oranges in just one basket. Every basket has the same number.",
        explain: "12 shared equally into 3 baskets is 4 in each, because 3 groups of 4 make 12.",
      },
    },
    facts: [
      { id: "equal", text: "Sharing equally means every group gets the same number.", sourceId: CCSS_G3_OA.id },
      { id: "each", text: "Division can tell how many are in each group: 12 ÷ 3 = 4 means 12 shared equally into 3 groups gives 4 in each.", sourceId: CCSS_G3_OA.id },
      { id: "groups", text: "Division can also tell how many groups: 12 ÷ 4 = 3 means 12 put into groups of 4 makes 3 groups.", sourceId: CCSS_G3_OA.id },
      { id: "unknown_factor", text: "Multiplication checks division: 12 ÷ 3 = 4 because 3 × 4 = 12.", sourceId: CCSS_G3_OA.id },
    ],
    sources: [CCSS_G3_OA],
    reviewStatus: "pending human review",
  },
  rainforest: {
    id: "rainforest",
    title: "Rainforest",
    subject: "science",
    // No goWords: like Mars, a place world. "Tell me about the rainforest" is a story question, and the story rules strip a trip,
    // so an automatic "let's go there" would announce a trip that never happens (lesson 112). The tutor picks it from bestFor.
    bestFor: "rainforests, the layers of a rainforest (emergent, canopy, understory, forest floor), rainforest animals such as the Philippine tarsier, the Sumatran tiger and tree frogs: the child stands on a pretend rainforest floor and taps the animals (animals from different Southeast Asian forests are shown together; say so)",
    simulationNotice: "Pretend rainforest · animals from different forests shown together",
    environment: "place",
    framing: "outdoor",
    background: "#cfe3c2",
    transit: "fade",
    helmet: false,
    arrivalSpot: "trail",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { trail: [-0.15, -0.6], tarsier_side: [-1.05, -1.25], frog_side: [0.85, -1.0], tiger_view: [0.9, -1.7], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "log" },
    place: {
      ground: "#5f7d3e",
      props: [
        { id: "big_tree", prim: { shape: "tree", color: "leaf" }, x: -3.4, z: -4.6, h: 6.5 },
        { id: "tree_2", prim: { shape: "tree", color: "leaf" }, x: 3.6, z: -5.2, h: 7.2 },
        { id: "tree_3", prim: { shape: "tree", color: "leaf" }, x: -1.2, z: -6.8, h: 8.5 },
        { id: "tree_4", prim: { shape: "tree", color: "leaf" }, x: 1.4, z: -7.6, h: 6 },
        { id: "palm", asset: "tp_eg_palm_tree", x: -2.6, z: -2.4, h: 3.1 },
        { id: "trunk", prim: { shape: "pillar", color: "wood" }, x: -1.6, z: -1.6, h: 0.75 },
        { id: "tarsier", asset: "tp_tarsier", x: -1.6, z: -1.6, h: 0.32, y: 0.75, rotY: 0.5 },
        { id: "frog", asset: "tp_tree_frog", x: 1.35, z: -1.2, h: 0.24, rotY: -0.5 },
        { id: "tiger", asset: "tp_tiger", x: 2.6, z: -3.0, h: 1.0, rotY: -0.7 },
      ],
    },
    targets: {
      tarsier: "a Philippine tarsier clinging to a tree trunk",
      frog: "a green tree frog",
      tiger: "a tiger in the trees (a Sumatran tiger)",
      big_tree: "a tall rainforest tree reaching up to the canopy",
      palm: "a palm tree",
      ground: "the dark, damp forest floor",
    },
    interactive: {
      tarsier: {
        label: "Philippine tarsier",
        inspect: {
          title: "The Philippine tarsier",
          body: "This tiny animal lives in the Philippines. It hunts at night, and its eyes are huge for its body.",
          factIds: ["tarsier_night", "tarsier_eyes", "tarsier_food"],
          hint: "Look at its eyes.",
          closeLabel: "Close",
        },
      },
      tiger: {
        label: "Sumatran tiger",
        inspect: {
          title: "The Sumatran tiger",
          body: "The smallest tigers live in the forests of Sumatra, an island in Indonesia.",
          factIds: ["tiger_where", "tiger_swim"],
          hint: "Look at its stripes.",
          closeLabel: "Close",
        },
      },
    },
    questions: {
      q_floor: {
        id: "q_floor", skill: "science.habitats.rainforest_layers",
        prompt: "Which part of the rainforest is the darkest?",
        options: [
          { id: "floor", label: "The forest floor", correct: true, keywords: ["floor", "ground", "bottom"] },
          { id: "canopy", label: "The canopy", correct: false, keywords: ["canopy", "top", "leaves"] },
          { id: "emergent", label: "The tallest treetops", correct: false, keywords: ["emergent", "tallest", "treetops"] },
        ],
        hint: "The leaves high up block the sunlight. Where does the least light reach?",
        explain: "The forest floor is the darkest part, because the leaves high above block most of the sunlight.",
      },
    },
    facts: [
      { id: "layers", text: "Most rainforests have four layers: the emergent layer, the canopy, the understory and the forest floor.", sourceId: NATGEO_RAINFOREST.id },
      { id: "floor_dark", text: "The forest floor is the darkest layer of the rainforest. Leaves that fall there rot quickly.", sourceId: NATGEO_RAINFOREST.id },
      { id: "canopy_animals", text: "Most rainforest animals live in the canopy. Below it is the understory, where small trees and plants that need less light grow.", sourceId: NATGEO_KIDS_RAINFOREST.id },
      { id: "tarsier_night", text: "Philippine tarsiers live in trees and are nocturnal: they sleep in the day and hunt at night.", sourceId: ADW_TARSIER.id },
      { id: "tarsier_eyes", text: "For the size of its body, the tarsier has the biggest eyes of any mammal, and it can turn its head half way round.", sourceId: ADW_TARSIER.id },
      { id: "tarsier_food", text: "Tarsiers eat only animals, such as insects and lizards. They cling upright to trees and press their tail against the trunk.", sourceId: BRITANNICA_TARSIER.id },
      { id: "tiger_where", text: "Sumatran tigers are the smallest tigers. In the wild they live only on Sumatra, an island in Indonesia, from lowland to mountain forests.", sourceId: RA_SUMATRAN_TIGER.id },
      { id: "tiger_swim", text: "Sumatran tigers have webbing between their toes, which makes them good swimmers.", sourceId: RA_SUMATRAN_TIGER.id },
    ],
    sources: [NATGEO_RAINFOREST, NATGEO_KIDS_RAINFOREST, ADW_TARSIER, BRITANNICA_TARSIER, RA_SUMATRAN_TIGER],
    reviewStatus: "pending human review",
  },
};

export const WORLD_IDS = Object.keys(WORLDS) as WorldId[];
export const isWorldId = (v: unknown): v is WorldId => typeof v === "string" && (WORLD_IDS as string[]).includes(v);

/** While flying between worlds only the destination planet can be pointed at. */
export const TRANSIT_TARGETS = { destination: "the planet we are flying to" };

export interface CommandContext {
  world: WorldId | "transit";
  targets: string[];
  spots: string[];
  /** Action ids this world allows ([] while travelling). */
  actions: string[];
  interactive: string[];
  questions: string[];
  /** This world has a show spot for count / share / sort. */
  station: boolean;
}

export function contextFor(world: WorldId | "transit"): CommandContext {
  if (world === "transit") return { world, targets: Object.keys(TRANSIT_TARGETS), spots: [], actions: [], interactive: [], questions: [], station: false };
  const w = WORLDS[world];
  return {
    world,
    targets: Object.keys(w.targets),
    spots: Object.keys(w.spots),
    actions: [...w.actions],
    interactive: Object.keys(w.interactive),
    questions: Object.keys(w.questions),
    station: !!w.station && "show_spot" in w.spots,
  };
}

/** Words that make a "divide / division" line NOT about sharing numbers (biology, sport, armies), or about a worry at home. */
const NOT_THE_SKILL = /\b(cell|cells|league|football|soccer|basketball|team|army|soldier|soldiers|mom|mum|mama|dad|papa|parents|scared|afraid|sad|cry|crying|fight|fighting|hurt|angry|divorce)\b/;
/**
 * The prepared world that SHOWS the skill the child is asking about, if there is one and we are not already there.
 * Whole-word matching on the registry's `goWords`; no model involved, so it cannot be talked into a wrong trip.
 * It is for a child who BRINGS the topic, so it stays quiet when the line has a number in it (that is an answer or a sum
 * to work on, e.g. "12 divided by 3 is 5, right?") and when the words point somewhere else (NOT_THE_SKILL).
 */
export function worldForTopic(text: string, here: WorldId | "transit"): WorldId | null {
  if (here === "transit") return null;
  const low = text.toLowerCase();
  if (/\d/.test(low) || low.includes("÷") || NOT_THE_SKILL.test(low)) return null;
  const t = ` ${low.replace(/[^a-z]+/g, " ").trim()} `;
  for (const w of Object.values(WORLDS)) {
    if (w.id === here || !w.goWords) continue;
    if (w.goWords.some((g) => t.includes(` ${g} `))) return w.id;
  }
  return null;
}
