/**
 * Worlds are DATA. A world declares where the teacher can stand, what can be
 * pointed at or tapped, which questions it can ask, its facts and sources, and
 * how to travel there. The renderer maps a world's `environment` to a prepared
 * scene component; the brain (scripted now, Claude later) can only reference
 * ids declared here. Adding a subject = adding a world entry + (if needed) a
 * new reusable environment. Nothing here is executable.
 */
import type { Action } from "@/lib/scene/commands";
import type { MotionKind } from "./motion";

export type WorldId = "classroom" | "mars" | "market" | "rainforest" | "farm" | "ocean" | "garden" | "desert" | "moon" | "island" | "city" | "jungle" | "winter" | "kindness";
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
export interface Station { x: number; z: number; look: "table" | "stall" | "rover" | "log" | "crate" | "reef" | "bench" | "rug" | "lander" | "driftwood" | "cart" | "vine" | "sled" | "crate_seat" }

/**
 * A world drawn by the WORLD BUILDER (src/components/scene/PlaceScene.tsx) from data alone (founder, 9 Dec 2026: "New
 * worlds. Every new topic!"). `id` is the prop's target id (pointAt, inviteTap, a tap); `asset` is a manifest id with a
 * file, or `prim` is a simple shape from the fixed kit. `h` is its height in metres; `y` lifts it (a frog on a log).
 */
export interface PlaceProp {
  id: string; x: number; z: number; h: number; y?: number; rotY?: number;
  asset?: string;
  prim?: { shape: "box" | "sphere" | "cone" | "pillar" | "tree" | "boat" | "tent" | "tower" | "pine" | "snowman" | "house" | "lamp"; color: "sand" | "stone" | "clay" | "leaf" | "sea" | "cloth" | "wood" | "sun" };
  /** How the animal moves around its spot (lib/worlds/motion.ts). Still when the child asks for reduced motion. */
  move?: MotionKind;
  /** The animation in the file to play on a loop (a file with a skeleton: the running child). */
  clip?: string;
}
/** `water`: the world is under water: a blue-green haze that thickens with distance, and slow rising bubbles. */
/** `radius`: how far the ground reaches, in metres (default 40); an island is small, with sea all round. */
export interface Place { ground: string; props: PlaceProp[]; water?: boolean; /** Gentle snow always falling (the winter town). */ snowing?: boolean; radius?: number; /** Sea colour all round a small ground (an island). */ sea?: string }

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
  /**
   * 3 to 5 different things to do here (founder, 11 Dec 2026: "there should be 3-5 situations per world e.g. in the market it
   * shouldn't just be apples and oranges"). The tutor is told to vary them and not to repeat one the child already did.
   */
  situations?: { id: string; idea: string }[];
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

const UMN_RUMINANT: Source = { id: "umn_ruminant", title: "The ruminant digestive system — University of Minnesota Extension", url: "https://extension.umn.edu/dairy-nutrition/ruminant-digestive-system" };
const BRITANNICA_CHICKEN: Source = { id: "britannica_kids_chicken", title: "Chicken — Britannica Kids", url: "https://kids.britannica.com/students/article/chicken/603794" };
const NYAITC_SHEEP: Source = { id: "nyaitc_sheep", title: "Sheep — New York Agriculture in the Classroom", url: "https://newyork.agclassroom.org/resources/agmap/agproducts/sheep" };
const AZAITC_WOOL: Source = { id: "azaitc_wool", title: "Sheep and wool lesson — Arizona Agriculture in the Classroom", url: "https://arizona.agclassroom.org/matrix/lessons/133" };
const NOAA_DOLPHIN: Source = { id: "noaa_dolphin", title: "Is a dolphin a fish? — NOAA Ocean Service", url: "https://oceanservice.noaa.gov/facts/dolphin.html" };
const BRITANNICA_OCTOPUS: Source = { id: "britannica_kids_octopus", title: "Octopus — Britannica Kids", url: "https://kids.britannica.com/students/article/octopus/276161" };
const NATGEO_OCTOPUS: Source = { id: "natgeo_octopus", title: "Octopuses 101 — National Geographic", url: "https://www.nationalgeographic.com/animals/invertebrates/facts/octopus-facts" };
const SEATTLE_SEA_STAR: Source = { id: "seattle_aquarium_sea_star", title: "Sea star — Seattle Aquarium", url: "https://seattleaquarium.org/?p=2768" };
const BC_LIFE_CYCLE: Source = { id: "butterfly_conservation_life_cycle", title: "Life cycle of butterflies and moths — Butterfly Conservation (UK)", url: "https://www.butterfly-conservation.org/discover-and-learn/activities-and-resources/life-cycle-of-butterflies-and-moths" };
const AMNH_METAMORPHOSIS: Source = { id: "amnh_metamorphosis", title: "Butterfly metamorphosis — American Museum of Natural History", url: "https://www.amnh.org/exhibitions/butterflies/metamorphosis" };
const SFE_POLLINATORS: Source = { id: "sfe_pollinators", title: "The power of pollinators — SF Environment", url: "https://sfenvironment.org/files/fliers/files/sfe_ed_g-3_the_power_of_pollinators.pdf" };
const YALE_EARTHWORMS: Source = { id: "yale_teachers_soil", title: "Nature-inspired solutions — Yale National Initiative curriculum unit", url: "https://teachers.yale.edu/curriculum/units/2023/5/2/7" };
const SCIJINKS_SNOWFLAKES: Source = { id: "scijinks_snowflakes", title: "No two snowflakes are alike — NOAA SciJinks", url: "https://scijinks.gov/snowflakes/" };
const NSIDC_SNOW: Source = { id: "nsidc_science_of_snow", title: "Science of Snow — National Snow and Ice Data Center", url: "https://nsidc.org/learn/parts-cryosphere/snow/science-snow" };
const NATGEO_DESERT: Source = { id: "natgeo_edu_desert", title: "Desert — National Geographic Education", url: "https://education.nationalgeographic.org/resource/desert/" };
const NATGEO_DESERTS_EXPLAINED: Source = { id: "natgeo_edu_deserts_explained", title: "Deserts, explained — National Geographic Education", url: "https://education.nationalgeographic.org/resource/deserts-explained/" };
const NATGEO_COLD_DESERTS: Source = { id: "natgeo_edu_deserts", title: "Deserts (cold deserts) — National Geographic Education", url: "https://education.nationalgeographic.org/resource/deserts/" };
const STARCHILD_MOON: Source = { id: "nasa_starchild_moon", title: "The Moon: Earth's Satellite — NASA StarChild", url: "https://starchild.gsfc.nasa.gov/docs/StarChild/solar_system_level1/moon.html" };
const PLANETARY_MOON: Source = { id: "planetary_moon", title: "The Moon — The Planetary Society", url: "https://planetary.org/moon" };
const NATGEO_ISLAND: Source = { id: "natgeo_edu_island", title: "Island — National Geographic Education", url: "https://education.nationalgeographic.org/resource/island/" };
const BRITANNICA_ISLAND: Source = { id: "britannica_island", title: "Island — Britannica", url: "https://www.britannica.com/science/island" };
const NOAA_TURTLE_HATCH: Source = { id: "noaa_turtle_hatch", title: "How do baby sea turtles hatch? — NOAA Ocean Service", url: "https://oceanservice.noaa.gov/facts/turtle-hatch.html" };
const NATGEO_URBAN: Source = { id: "natgeo_edu_urban", title: "Urban area — National Geographic Education", url: "https://education.nationalgeographic.org/resource/urban-area/" };
const NATGEO_RURAL: Source = { id: "natgeo_edu_rural", title: "Rural area — National Geographic Education", url: "https://education.nationalgeographic.org/resource/rural-area/" };
const LIVESCIENCE_TRAFFIC: Source = { id: "livescience_traffic_light", title: "Who invented the traffic light? — Live Science", url: "https://www.livescience.com/57231-who-invented-the-traffic-light.html" };
const NHTSA_PEDESTRIAN: Source = { id: "nhtsa_pedestrian_safety", title: "Pedestrian Safety — NHTSA (U.S. road safety agency)", url: "https://www.nhtsa.gov/road-safety/pedestrian-safety" };
const NIEHS_THREE_RS: Source = { id: "niehs_kids_reduce_reuse_recycle", title: "Reduce, Reuse, Recycle — NIEHS Kids Environment, Kids Health", url: "https://www.niehs.nih.gov/health/kids/topics/reduce" };
const RA11476_IRR: Source = { id: "ph_ra11476_irr_gmrc", title: "Implementing Rules of Republic Act 11476 (GMRC and Values Education Act) — Supreme Court of the Philippines E-Library", url: "https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/96501" };
const WWF_AMAZON: Source = { id: "wwf_amazon_facts", title: "What animals live in the Amazon? — WWF", url: "https://www.worldwildlife.org/stories/what-animals-live-in-the-amazon-and-8-other-amazon-facts" };
const WWF_SLOTH: Source = { id: "wwf_sloth", title: "Why are sloths slow? — WWF", url: "https://www.worldwildlife.org/resources/facts/why-are-sloths-slow-and-6-other-sloth-facts/" };
const NZOO_SLOTH: Source = { id: "nzoo_sloth", title: "Why are sloths so slow? — Smithsonian's National Zoo", url: "https://www.nationalzoo.si.edu/node/11358" };
const NATGEO_JAGUAR: Source = { id: "natgeo_jaguar", title: "Jaguar — National Geographic", url: "https://www.nationalgeographic.com/animals/mammals/facts/jaguar" };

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
      q_wool_recall: {
        id: "q_wool_recall", skill: "science.animals.farm_products",
        prompt: "Quick check, no hints: which farm animal gives us wool?",
        options: [
          { id: "sheep", label: "A sheep", correct: true, keywords: ["sheep", "lamb"] },
          { id: "hen", label: "A hen", correct: false, keywords: ["hen", "chicken"] },
          { id: "pig", label: "A pig", correct: false, keywords: ["pig"] },
        ],
        hint: "",
        explain: "Sheep give us wool. It is cut off once a year, then washed and spun into yarn.",
      },
      q_mammal_recall: {
        id: "q_mammal_recall", skill: "science.animals.ocean_mammals",
        prompt: "Quick check, no hints: a dolphin breathes air with lungs. Is a dolphin a fish or a mammal?",
        options: [
          { id: "mammal", label: "A mammal", correct: true, keywords: ["mammal"] },
          { id: "fish", label: "A fish", correct: false, keywords: ["fish"] },
          { id: "insect", label: "An insect", correct: false, keywords: ["insect", "bug"] },
        ],
        hint: "",
        explain: "A dolphin is a mammal. It breathes air through the blowhole on top of its head.",
      },
      q_desert_recall: {
        id: "q_desert_recall", skill: "geography.biomes.desert",
        prompt: "Quick check, no hints: the biggest desert on Earth is covered in ice. Which desert is it?",
        options: [
          { id: "antarctica", label: "Antarctica", correct: true, keywords: ["antarctic"] },
          { id: "sahara", label: "The Sahara", correct: false, keywords: ["sahara"] },
          { id: "gobi", label: "The Gobi", correct: false, keywords: ["gobi"] },
        ],
        hint: "",
        explain: "Antarctica is the biggest desert. A desert is a place with very little rain or snow, hot or cold.",
      },
      q_snowflake_recall: {
        id: "q_snowflake_recall", skill: "science.weather.snow",
        prompt: "Quick check, no hints: where does a snowflake start to grow?",
        options: [
          { id: "cloud", label: "Inside a cold cloud", correct: true, keywords: ["cloud", "sky"] },
          { id: "ground", label: "On the cold ground", correct: false, keywords: ["ground", "floor"] },
          { id: "sea", label: "In the sea", correct: false, keywords: ["sea", "ocean", "water"] },
        ],
        hint: "",
        explain: "A snowflake grows inside a cold cloud, when water vapour freezes onto a tiny speck and becomes an ice crystal.",
      },
      q_cross_recall: {
        id: "q_cross_recall", skill: "gmrc.safety.crossing",
        prompt: "Quick check, no hints: what do you do before you cross a street?",
        options: [
          { id: "look", label: "Stop and look both ways", correct: true, keywords: ["stop", "look", "both", "ways", "walk"] },
          { id: "run", label: "Run across fast", correct: false, keywords: ["run", "fast"] },
          { id: "follow", label: "Follow my friends without looking", correct: false, keywords: ["follow", "friends"] },
        ],
        hint: "",
        explain: "Stop at the edge. If there is a crossing light, wait for the green walking figure. Look both ways for cars, and walk across when it is clear. Keep looking as you cross.",
      },
      q_moon_recall: {
        id: "q_moon_recall", skill: "science.space.moon",
        prompt: "Quick check, no hints: there is no air on the Moon. What do astronauts breathe there?",
        options: [
          { id: "bring", label: "Air they bring in their spacesuits", correct: true, keywords: ["bring", "suit", "spacesuit", "tank", "helmet", "backpack"] },
          { id: "moon_air", label: "The Moon's own air", correct: false, keywords: ["moon's", "=moon"] },
          { id: "nothing", label: "Nothing at all", correct: false, keywords: ["=nothing"] },
        ],
        hint: "",
        explain: "There is no air to breathe on the Moon, so astronauts bring their own air in their spacesuits."
      },
      q_island_recall: {
        id: "q_island_recall", skill: "geography.landforms.island",
        prompt: "Quick check, no hints: what do we call a group of islands?",
        options: [
          { id: "archipelago", label: "An archipelago", correct: true, keywords: ["archipelago"] },
          { id: "continent", label: "A continent", correct: false, keywords: ["continent"] },
          { id: "desert", label: "A desert", correct: false, keywords: ["desert"] },
        ],
        hint: "",
        explain: "A group of islands is called an archipelago.",
      },
      q_rural_recall: {
        id: "q_rural_recall", skill: "geography.communities.urban_rural",
        prompt: "Quick check, no hints: a place with few people, farms and lots of open land is called...",
        options: [
          { id: "rural", label: "Rural (the country)", correct: true, keywords: ["rural", "country", "countryside"] },
          { id: "urban", label: "Urban (a city)", correct: false, keywords: ["urban", "city"] },
          { id: "ocean", label: "The ocean", correct: false, keywords: ["ocean", "sea"] },
        ],
        hint: "",
        explain: "That is a rural area, often called the country. A city with many people close together is urban.",
      },
      q_amazon_recall: {
        id: "q_amazon_recall", skill: "science.habitats.amazon",
        prompt: "Quick check, no hints: why does a sloth move so slowly?",
        options: [
          { id: "energy", label: "To save energy", correct: true, keywords: ["energy", "save", "leaves"] },
          { id: "lazy", label: "Because it is lazy", correct: false, keywords: ["lazy"] },
          { id: "hurt", label: "Because its legs hurt", correct: false, keywords: ["hurt", "legs"] },
        ],
        hint: "",
        explain: "Sloths eat leaves that give very little energy, so they move slowly to save it.",
      },
      q_cycle_recall: {
        id: "q_cycle_recall", skill: "science.lifecycles.butterfly",
        prompt: "Quick check, no hints: what comes out of a chrysalis?",
        options: [
          { id: "butterfly", label: "A butterfly", correct: true, keywords: ["butterfl"] },
          { id: "egg", label: "An egg", correct: false, keywords: ["egg"] },
          { id: "worm", label: "A worm", correct: false, keywords: ["worm"] },
        ],
        hint: "",
        explain: "A caterpillar makes a chrysalis, and a butterfly comes out of it.",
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
    bestFor: "division, dividing, sharing equally, equal groups and early multiplication, counting money and coins, patterns and sorting: a pretend market with a fruit stall (oranges dealt into baskets), a bakery, a flower stall and a toy shop",
    situations: [
      { id: "fruit_share", idea: "the fruit stall: oranges dealt equally into baskets (division)" },
      { id: "bakery_plates", idea: "the bakery: share cookies or cupcakes onto plates for friends, or count trays of cupcakes in equal rows (equal groups, early times tables)" },
      { id: "toy_coins", idea: "the toy shop: count coins to pay for a toy, or work out the change (money, adding and taking away)" },
      { id: "flower_patterns", idea: "the flower stall: make or finish a colour pattern of flowers, or sort flowers by colour (patterns, sorting)" },
      { id: "market_count", idea: "a busy market morning: count what is on each stall and compare which has more or fewer (counting, comparing)" },
    ],
    goWords: ["division", "divide", "divides", "dividing", "divided", "share equally", "sharing equally", "shared equally", "equal share", "equal shares", "equal groups", "equal sharing"],
    simulationNotice: "Pretend market · a practice scene",
    environment: "market",
    framing: "indoor",
    background: "#ffe6bf",
    transit: "fade",
    helmet: false,
    arrivalSpot: "center",
    actions: ["run", "jump", "hop", "eat", "sit", "clap"],
    spots: { center: [-0.15, -0.7], stall_side: [-0.35, -0.9], basket_side: [2.25, -0.9], bakery_side: [-1.6, -1.7], toy_shop_side: [2.4, -1.8], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "stall" },
    targets: { crate: "a crate of 12 oranges", basket_1: "the first basket", basket_2: "the second basket", basket_3: "the third basket", stall: "the fruit stall", bakery: "the bakery stall with cookies, cupcakes and a cake", flower_stall: "the flower stall with pots of flowers", toy_shop: "the toy shop with a teddy, a ball, a toy car and coins" },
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
    situations: [
      { id: "layers", idea: "the layers of the rainforest, from the forest floor up to the treetops" },
      { id: "animal_homes", idea: "who lives where: which animal lives high up and which lives low down" },
      { id: "night_animals", idea: "animals awake at night, like the tarsier with its huge eyes" },
      { id: "rain_count", idea: "why it is called a rainforest: lots of rain, and what the rain does for the plants" },
    ],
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
        { id: "frog", asset: "tp_tree_frog", x: 1.35, z: -1.2, h: 0.24, rotY: -0.5, move: "hop" },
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
  farm: {
    id: "farm",
    title: "Farm",
    subject: "science",
    // No goWords (lesson 112): a place world; the tutor picks it from bestFor.
    bestFor: "farms and farm animals (cow, pig, sheep, horse, goat, hen, dog, rabbit), what farm animals give us (milk, eggs, wool), how cows chew the cud: the child stands in a pretend farmyard and taps the animals",
    situations: [
      { id: "what_animals_give", idea: "what farm animals give us (milk, eggs, wool)" },
      { id: "baby_animals", idea: "baby animal names (calf, chick, lamb, kid, piglet)" },
      { id: "count_legs", idea: "count the legs of the animals in the field (two legs or four legs)" },
      { id: "animal_sounds_food", idea: "what each animal eats and the sound it makes" },
    ],
    simulationNotice: "Pretend farm",
    environment: "place",
    framing: "outdoor",
    background: "#d6ebf5",
    transit: "fade",
    helmet: false,
    arrivalSpot: "yard",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { yard: [-0.15, -0.6], cow_side: [-1.0, -1.3], hen_side: [1.0, -1.0], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "crate" },
    place: {
      ground: "#7fae4f",
      props: [
        { id: "barn", asset: "tp_barn", x: -3.0, z: -5.6, h: 3.4, rotY: 0.35 },
        { id: "tree", prim: { shape: "tree", color: "leaf" }, x: 3.8, z: -5.6, h: 5 },
        { id: "tree_2", prim: { shape: "tree", color: "leaf" }, x: -5.2, z: -3.4, h: 4.4 },
        { id: "cow", asset: "tp_cow", x: -1.7, z: -2.2, h: 1.15, rotY: 0.5 },
        { id: "horse", asset: "tp_horse", x: -0.3, z: -3.8, h: 1.35, rotY: 0.2 },
        { id: "sheep", asset: "tp_sheep", x: 1.6, z: -2.6, h: 0.7, rotY: -0.5 },
        { id: "goat", asset: "tp_goat", x: 2.7, z: -3.4, h: 0.75, rotY: -0.7 },
        { id: "pig", asset: "tp_pig", x: -2.6, z: -1.0, h: 0.55, rotY: 0.8 },
        { id: "hen", asset: "tp_chicken", x: 1.25, z: -1.1, h: 0.35, rotY: -0.4, move: "peck" },
        { id: "dog", asset: "tp_dog", x: 2.3, z: -1.4, h: 0.5, rotY: -0.8 },
        { id: "rabbit", asset: "tp_rabbit", x: -0.9, z: -1.5, h: 0.3, rotY: 0.3 },
      ],
    },
    targets: {
      cow: "a cow", horse: "a horse", sheep: "a woolly sheep", goat: "a goat", pig: "a pig", hen: "a hen", dog: "a farm dog",
      rabbit: "a rabbit", barn: "the barn", tree: "a tree", ground: "the grassy farmyard",
    },
    interactive: {
      cow: {
        label: "Cow",
        inspect: { title: "The cow", body: "Cows eat grass. Later they bring some back up and chew it again.", factIds: ["cow_stomach", "cow_cud"], hint: "Watch its mouth.", closeLabel: "Close" },
      },
      hen: {
        label: "Hen",
        inspect: { title: "The hen", body: "A hen is a female chicken. Hens lay eggs.", factIds: ["hen_eggs"], hint: "Where are the eggs?", closeLabel: "Close" },
      },
      sheep: {
        label: "Sheep",
        inspect: { title: "The sheep", body: "Its thick coat is wool. Farmers cut it off once a year.", factIds: ["sheep_shear", "wool_yarn"], hint: "Feel the fluffy coat.", closeLabel: "Close" },
      },
    },
    questions: {
      q_eggs: {
        id: "q_eggs", skill: "science.animals.farm_products",
        prompt: "Which farm animal lays eggs?",
        options: [
          { id: "hen", label: "The hen", correct: true, keywords: ["hen", "chicken"] },
          { id: "cow", label: "The cow", correct: false, keywords: ["cow"] },
          { id: "sheep", label: "The sheep", correct: false, keywords: ["sheep"] },
        ],
        hint: "It is a bird with feathers.",
        explain: "The hen lays eggs. Cows give us milk and sheep give us wool.",
      },
    },
    facts: [
      { id: "cow_stomach", text: "A cow has one stomach with four parts: the rumen, the reticulum, the omasum and the abomasum.", sourceId: UMN_RUMINANT.id },
      { id: "cow_cud", text: "When cows rest, they bring up soft wads of food called cud and chew them again. This helps them digest grass.", sourceId: UMN_RUMINANT.id },
      { id: "hen_eggs", text: "A hen can lay about 250 eggs a year. Hens lay eggs even without a rooster; those are the eggs people eat.", sourceId: BRITANNICA_CHICKEN.id },
      { id: "sheep_shear", text: "Sheep that grow wool are shorn at least once a year, usually in spring. Their thick coat keeps them warm in winter.", sourceId: NYAITC_SHEEP.id },
      { id: "wool_yarn", text: "After shearing, wool is washed, combed, spun into yarn and woven into cloth.", sourceId: AZAITC_WOOL.id },
    ],
    sources: [UMN_RUMINANT, BRITANNICA_CHICKEN, NYAITC_SHEEP, AZAITC_WOOL],
    reviewStatus: "pending human review",
  },
  ocean: {
    id: "ocean",
    title: "Under the sea",
    subject: "science",
    // No goWords (lesson 112). The tutor wears a helmet: nobody breathes under water.
    bestFor: "the ocean and sea animals (dolphin, octopus, sea turtle, clownfish, jellyfish, sea star, crab, seahorse, shark, coral), how a dolphin breathes air, mammals and fish in the sea: the child stands on a pretend sea floor and taps the animals (animals from different oceans are shown together; say so)",
    situations: [
      { id: "fish_or_not", idea: "fish or not a fish: which sea animals are fish and which are mammals" },
      { id: "how_they_move", idea: "how each sea animal moves: swim, float, crawl" },
      { id: "reef_homes", idea: "the coral reef as a home for many animals" },
      { id: "count_arms", idea: "count arms and legs: an octopus, a crab, a sea star" },
    ],
    simulationNotice: "Pretend sea floor · animals from different oceans shown together",
    environment: "place",
    framing: "outdoor",
    background: "#2a86a3",
    transit: "fade",
    helmet: true,
    arrivalSpot: "sand",
    actions: ["jump", "hop", "sit", "clap"],
    spots: { sand: [-0.15, -0.6], octopus_side: [-1.0, -1.2], dolphin_view: [0.9, -1.6], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "reef" },
    place: {
      ground: "#b8b48a",
      water: true,
      props: [
        { id: "rock", prim: { shape: "sphere", color: "stone" }, x: -3.0, z: -4.2, h: 1.4 },
        { id: "rock_2", prim: { shape: "sphere", color: "stone" }, x: 3.4, z: -4.8, h: 1.8 },
        { id: "coral", asset: "tp_coral_reef", x: -2.0, z: -2.9, h: 0.9, rotY: 0.4 },
        { id: "coral_2", asset: "tp_coral_reef", x: 2.5, z: -3.3, h: 0.75, rotY: -1.2 },
        { id: "shark", asset: "tp_friendly_shark", x: -3.4, z: -7.0, h: 0.9, y: 2.6, rotY: 1.3, move: "swim" },
        { id: "seahorse", asset: "tp_seahorse", x: 2.9, z: -1.7, h: 0.32, y: 0.4, rotY: -0.6, move: "bob" },
        { id: "dolphin", asset: "tp_dolphin", x: 1.6, z: -3.6, h: 0.9, y: 1.4, rotY: -0.9, move: "swim" },
        { id: "turtle", asset: "tp_sea_turtle", x: -2.0, z: -3.2, h: 0.55, y: 0.9, rotY: 0.6, move: "swim" },
        { id: "octopus", asset: "tp_octopus", x: -1.6, z: -1.8, h: 0.55, rotY: 0.5 },
        { id: "clownfish", asset: "tp_clownfish", x: 1.6, z: -1.6, h: 0.28, y: 0.6, rotY: -0.5, move: "swim" },
        { id: "jellyfish", asset: "tp_jellyfish", x: 2.4, z: -2.4, h: 0.5, y: 1.1, rotY: -0.3, move: "bob" },
        { id: "sea_star", asset: "tp_starfish", x: 1.3, z: -0.9, h: 0.12, rotY: 0.2 },
        { id: "crab", asset: "tp_crab", x: -2.3, z: -0.9, h: 0.22, rotY: 0.7, move: "scuttle" },
        { id: "shell", asset: "tp_seashell", x: 0.4, z: -1.1, h: 0.12 },
      ],
    },
    targets: {
      dolphin: "a dolphin", shark: "a shark far away", seahorse: "a seahorse", coral: "a coral reef", turtle: "a sea turtle", octopus: "an octopus", clownfish: "a clownfish",
      jellyfish: "a jellyfish", sea_star: "a sea star (starfish)", crab: "a crab", shell: "a seashell", rock: "a big rock",
      ground: "the sandy sea floor",
    },
    interactive: {
      dolphin: {
        label: "Dolphin",
        inspect: { title: "The dolphin", body: "A dolphin lives in the sea, but it breathes air like you do.", factIds: ["dolphin_air", "dolphin_hair"], hint: "Look at the top of its head.", closeLabel: "Close" },
      },
      octopus: {
        label: "Octopus",
        inspect: { title: "The octopus", body: "An octopus has eight arms covered in suckers.", factIds: ["octopus_hearts", "octopus_arms"], hint: "Count its arms.", closeLabel: "Close" },
      },
      sea_star: {
        label: "Sea star",
        inspect: { title: "The sea star", body: "A sea star is not a fish. It can grow back a lost arm.", factIds: ["sea_star_regrow"], hint: "Count its arms.", closeLabel: "Close" },
      },
    },
    questions: {
      q_dolphin_air: {
        id: "q_dolphin_air", skill: "science.animals.ocean_mammals",
        prompt: "How does a dolphin breathe?",
        options: [
          { id: "air", label: "It breathes air through a blowhole", correct: true, keywords: ["air", "blowhole", "lungs", "surface"] },
          { id: "gills", label: "With gills, like a fish", correct: false, keywords: ["gill"] },
          { id: "none", label: "It never breathes", correct: false, keywords: ["never", "doesn't"] },
        ],
        hint: "Dolphins swim up to the top of the water. Why?",
        explain: "A dolphin breathes air with lungs, through the blowhole on top of its head. That is why it swims up to the surface.",
      },
    },
    facts: [
      { id: "dolphin_air", text: "Dolphins breathe air using lungs, not gills. They swim up to the surface to breathe through the blowhole on top of the head.", sourceId: NOAA_DOLPHIN.id },
      { id: "dolphin_hair", text: "Like all mammals, dolphins have a tiny bit of hair, near the blowhole.", sourceId: NOAA_DOLPHIN.id },
      { id: "octopus_hearts", text: "An octopus has three hearts: two move blood to the gills and one pumps it round the body.", sourceId: BRITANNICA_OCTOPUS.id },
      { id: "octopus_arms", text: "An octopus has eight arms lined with hundreds of suckers, which it uses to touch and smell.", sourceId: NATGEO_OCTOPUS.id },
      { id: "sea_star_regrow", text: "A sea star can grow back a lost arm if the middle of its body is not hurt. It can take a year or longer.", sourceId: SEATTLE_SEA_STAR.id },
    ],
    sources: [NOAA_DOLPHIN, BRITANNICA_OCTOPUS, NATGEO_OCTOPUS, SEATTLE_SEA_STAR],
    reviewStatus: "pending human review",
  },
  garden: {
    id: "garden",
    title: "Garden",
    subject: "science",
    // No goWords (lesson 112).
    bestFor: "gardens, minibeasts and insects (bee, butterfly, caterpillar, ladybird, ant, spider, snail, earthworm), the life cycle of a butterfly, how bees help flowers, living and non-living things: the child stands in a pretend garden and taps the small animals",
    situations: [
      { id: "minibeast_hunt", idea: "a minibeast hunt: find and count the small animals and sort them by how many legs they have" },
      { id: "butterfly_life", idea: "the life cycle of a butterfly: egg, caterpillar, chrysalis, butterfly" },
      { id: "bees_flowers", idea: "how bees help flowers make seeds" },
      { id: "living_things", idea: "living or not living: what plants and animals need to live" },
    ],
    simulationNotice: "Pretend garden · animals shown bigger than life",
    environment: "place",
    framing: "outdoor",
    background: "#dcefd0",
    transit: "fade",
    helmet: false,
    arrivalSpot: "path",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { path: [-0.15, -0.6], flower_side: [-1.0, -1.2], leaf_side: [1.0, -1.1], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "bench" },
    place: {
      ground: "#6f9a45",
      props: [
        { id: "tree", prim: { shape: "tree", color: "leaf" }, x: -3.6, z: -5.2, h: 5.2 },
        { id: "tree_2", prim: { shape: "tree", color: "leaf" }, x: 3.9, z: -5.8, h: 4.6 },
        { id: "flowers", asset: "tp_flower_pot", x: -1.6, z: -2.0, h: 0.8, rotY: 0.4 },
        { id: "flowers_2", asset: "tp_flower_pot", x: 2.2, z: -3.0, h: 0.7, rotY: -0.3 },
        { id: "bee", asset: "tp_bee", x: -1.4, z: -1.9, h: 0.25, y: 0.9, rotY: 0.6, move: "buzz" },
        { id: "butterfly", asset: "tp_monarch", x: -2.3, z: -2.7, h: 0.3, y: 1.1, rotY: 0.5, move: "flutter" },
        { id: "caterpillar", asset: "tp_caterpillar", x: 1.3, z: -1.2, h: 0.18, rotY: -0.6, move: "crawl" },
        { id: "leaf", asset: "tp_leaf", x: 1.6, z: -1.0, h: 0.12 },
        { id: "snail", asset: "tp_snail", x: -2.4, z: -1.0, h: 0.28, rotY: 0.8, move: "crawl" },
        { id: "ladybird", asset: "tp_ladybug", x: 1.0, z: -1.0, h: 0.12, rotY: 0.3, move: "crawl" },
        { id: "ant", asset: "tp_ant", x: -1.1, z: -1.2, h: 0.1, rotY: 0.5, move: "scuttle" },
        { id: "worm", asset: "tp_earthworm", x: -0.9, z: -0.9, h: 0.12, rotY: -0.2, move: "wiggle" },
        { id: "spider", asset: "tp_spider", x: 2.6, z: -1.9, h: 0.22, rotY: -0.8, move: "scuttle" },
        { id: "bird", asset: "tp_songbird", x: -2.9, z: -3.0, h: 0.3, rotY: 0.6, move: "ground_bird" },
      ],
    },
    targets: {
      bee: "a bee on the flowers", butterfly: "a butterfly", caterpillar: "a caterpillar", leaf: "a leaf", snail: "a snail",
      ladybird: "a ladybird (ladybug)", ant: "an ant", worm: "an earthworm", spider: "a spider", bird: "a small bird",
      flowers: "a pot of flowers", tree: "a tree", ground: "the garden soil and grass",
    },
    interactive: {
      butterfly: {
        label: "Butterfly",
        inspect: { title: "The butterfly", body: "It was once a caterpillar. Now it has wings.", factIds: ["life_cycle", "chrysalis"], hint: "Look at its wings.", closeLabel: "Close" },
      },
      bee: {
        label: "Bee",
        inspect: { title: "The bee", body: "Bees visit flowers for sweet nectar and carry pollen from flower to flower.", factIds: ["bee_pollen"], hint: "Look at the flowers.", closeLabel: "Close" },
      },
      worm: {
        label: "Earthworm",
        inspect: { title: "The earthworm", body: "Earthworms live in the soil and help keep it healthy.", factIds: ["worm_soil"], hint: "Look at the soil.", closeLabel: "Close" },
      },
    },
    questions: {
      q_chrysalis: {
        id: "q_chrysalis", skill: "science.lifecycles.butterfly",
        prompt: "A caterpillar makes a chrysalis. What comes out of it?",
        options: [
          { id: "butterfly", label: "A butterfly", correct: true, keywords: ["butterfl"] },
          { id: "bee", label: "A bee", correct: false, keywords: ["bee"] },
          { id: "snail", label: "A snail", correct: false, keywords: ["snail"] },
        ],
        hint: "Egg, caterpillar, chrysalis, then... something with wings.",
        explain: "A butterfly comes out. Its life cycle goes egg, caterpillar, chrysalis, butterfly.",
      },
    },
    facts: [
      { id: "life_cycle", text: "Butterflies and moths grow in four stages: egg, caterpillar, pupa (a chrysalis) and adult.", sourceId: BC_LIFE_CYCLE.id },
      { id: "chrysalis", text: "Inside the chrysalis, the caterpillar's body breaks down and forms again as wings, legs and the other parts of a butterfly.", sourceId: AMNH_METAMORPHOSIS.id },
      { id: "bee_pollen", text: "Bees drink nectar from flowers and carry pollen to other flowers. This helps plants make foods such as peaches and almonds.", sourceId: SFE_POLLINATORS.id },
      { id: "worm_soil", text: "Earthworms help keep soil healthy: they break down dead plants and their tunnels let water and air in.", sourceId: YALE_EARTHWORMS.id },
    ],
    sources: [BC_LIFE_CYCLE, AMNH_METAMORPHOSIS, SFE_POLLINATORS, YALE_EARTHWORMS],
    reviewStatus: "pending human review",
  },
  desert: {
    id: "desert",
    title: "Desert",
    subject: "geography",
    // No goWords (lesson 112).
    bestFor: "deserts (what makes a desert: very little rain), hot and cold deserts, desert animals such as lizards, and the pyramids of Egypt seen across the Sahara: the child stands on pretend desert sand and taps what they see",
    situations: [
      { id: "what_is_desert", idea: "what makes a desert (very little rain), hot and cold deserts" },
      { id: "keep_cool", idea: "how desert animals and plants keep cool and save water" },
      { id: "pyramids", idea: "the pyramids and the Sphinx seen across the sand" },
      { id: "oasis", idea: "an oasis: why palm trees grow where there is water" },
    ],
    simulationNotice: "Pretend desert · plants and places from different deserts shown together",
    environment: "place",
    framing: "outdoor",
    background: "#f3dcae",
    transit: "fade",
    helmet: false,
    arrivalSpot: "dune",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { dune: [-0.15, -0.6], lizard_side: [1.0, -1.1], palm_side: [-1.1, -1.3], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "rug" },
    place: {
      ground: "#e3c27f",
      props: [
        { id: "pyramid", asset: "tp_pyramid", x: 5.0, z: -32, h: 10, rotY: 0.3 },
        { id: "pyramid_2", asset: "tp_pyramid", x: 13, z: -36, h: 7, rotY: -0.2 },
        { id: "sphinx", asset: "tp_eg_sphinx", x: -4.5, z: -11, h: 2.2, rotY: 0.6 },
        { id: "palm", asset: "tp_eg_palm_tree", x: -2.4, z: -2.8, h: 3.0, rotY: 0.2 },
        { id: "palm_2", asset: "tp_eg_palm_tree", x: -3.4, z: -3.6, h: 2.5, rotY: 1.4 },
        { id: "lizard", asset: "tp_lizard", x: 1.3, z: -1.3, h: 0.16, rotY: -0.6, move: "scuttle" },
        { id: "cactus", asset: "tp_cactus", x: 3.4, z: -4.6, h: 2.2, rotY: -0.3 },
        { id: "cactus_2", asset: "tp_cactus", x: -5.5, z: -7.5, h: 2.6, rotY: 0.8 },
      ],
    },
    targets: {
      pyramid: "a pyramid far away", sphinx: "the Great Sphinx far away", palm: "a palm tree at a small oasis",
      lizard: "a lizard", cactus: "a tall cactus", ground: "the dry desert sand",
    },
    interactive: {
      lizard: {
        label: "Lizard",
        inspect: { title: "A desert lizard", body: "Many desert animals have ways to keep cool and use less water.", factIds: ["desert_rain"], hint: "Where could it hide from the sun?", closeLabel: "Close" },
      },
    },
    questions: {
      q_desert: {
        id: "q_desert", skill: "geography.biomes.desert",
        prompt: "What makes a place a desert?",
        options: [
          { id: "rain", label: "It gets very little rain", correct: true, keywords: ["rain", "dry", "water"] },
          { id: "sand", label: "It is covered in sand", correct: false, keywords: ["sand"] },
          { id: "hot", label: "It is always hot", correct: false, keywords: ["hot", "sun"] },
        ],
        hint: "Some deserts are cold, and some have hardly any sand. What do all of them share?",
        explain: "A desert is a place that gets very little rain or snow: less than 25 centimetres a year. Deserts can be hot or cold.",
      },
    },
    facts: [
      { id: "desert_rain", text: "All deserts are dry. Most experts call a place a desert if it gets no more than 25 centimetres (10 inches) of rain or snow a year.", sourceId: NATGEO_DESERT.id },
      { id: "desert_driest", text: "The Atacama Desert in Chile is the driest place on Earth. Some weather stations there have never recorded rain.", sourceId: NATGEO_DESERT.id },
      { id: "desert_everywhere", text: "Deserts cover more than one fifth of Earth's land, and there are deserts on every continent.", sourceId: NATGEO_DESERTS_EXPLAINED.id },
      { id: "desert_cold", text: "The largest desert on Earth is Antarctica. It is also the coldest desert.", sourceId: NATGEO_COLD_DESERTS.id },
    ],
    sources: [NATGEO_DESERT, NATGEO_DESERTS_EXPLAINED, NATGEO_COLD_DESERTS],
    reviewStatus: "pending human review",
  },
  winter: {
    id: "winter",
    title: "Snowy Town",
    subject: "science",
    // No goWords (lesson 112). Gaddi, 11 Dec 2026: snow belongs in a snowy town in winter, not on a sunny garden.
    bestFor: "snow and winter: how snow and snowflakes form, why snow is white and quiet, cold weather, snowmen, what winter is like in a cold town: the child stands on a pretend snowy street in winter with snow falling and taps the snowman, the pine tree and the animals",
    situations: [
      { id: "snowflakes", idea: "how a snowflake grows in a cloud, and its six arms" },
      { id: "why_quiet_white", idea: "why snow is white and why a snowy street is so quiet" },
      { id: "build_snowman", idea: "building a snowman: count the snowballs, big, medium, small (size order)" },
      { id: "winter_animals", idea: "how animals stay warm in winter (thick fur, a cosy home)" },
    ],
    simulationNotice: "Pretend snowy town · not a real place",
    environment: "place",
    framing: "outdoor",
    background: "#d3dfea",
    transit: "fade",
    helmet: false,
    arrivalSpot: "street",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { street: [-0.15, -0.6], snowman_side: [1.1, -1.3], pine_side: [-1.1, -1.4], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "sled" },
    place: {
      ground: "#eef3f8",
      snowing: true,
      props: [
        { id: "buildings", asset: "tp_city_buildings", x: 2, z: -26, h: 9, rotY: 0.1 },
        { id: "house", prim: { shape: "house", color: "clay" }, x: -4.6, z: -8.5, h: 3.2, rotY: 0.25 },
        { id: "house_2", prim: { shape: "house", color: "sea" }, x: 0.6, z: -10, h: 3.6, rotY: -0.05 },
        { id: "house_3", prim: { shape: "house", color: "sand" }, x: 5.6, z: -8.2, h: 3.0, rotY: -0.3 },
        { id: "pine", prim: { shape: "pine", color: "leaf" }, x: -2.4, z: -3.4, h: 3.0 },
        { id: "pine_2", prim: { shape: "pine", color: "leaf" }, x: 3.6, z: -4.8, h: 3.6 },
        { id: "pine_3", prim: { shape: "pine", color: "leaf" }, x: -6.5, z: -6.0, h: 2.6 },
        { id: "lamp", prim: { shape: "lamp", color: "stone" }, x: 2.3, z: -2.6, h: 2.4 },
        { id: "snowman", prim: { shape: "snowman", color: "cloth" }, x: 1.0, z: -1.9, h: 1.1, rotY: -0.4 },
        { id: "bench", asset: "tp_park_bench", x: -3.4, z: -2.2, h: 0.7, rotY: 0.6 },
        { id: "dog", asset: "tp_dog", x: -1.2, z: -2.4, h: 0.45, rotY: 0.9, move: "crawl" },
        { id: "rabbit", asset: "tp_rabbit", x: -2.0, z: -1.6, h: 0.3, rotY: -0.5, move: "hop" },
      ],
    },
    targets: {
      snowman: "a snowman", pine: "a pine tree with snow on it", house: "a house with a snowy roof", lamp: "a street lamp",
      bench: "a bench covered in snow", dog: "a dog out for a walk", rabbit: "a rabbit hopping in the snow", buildings: "the tall city buildings far away",
      ground: "the soft white snow on the street",
    },
    interactive: {
      snowman: {
        label: "Snowman",
        inspect: { title: "Made of snow", body: "Snow starts high up in a cold cloud. Fresh snow is mostly air, so it is soft and squishy.", factIds: ["snow_forms", "snow_air"], hint: "Squeeze some snow in your mind. Is it hard or soft?", closeLabel: "Close" },
      },
      pine: {
        label: "Snowy pine",
        inspect: { title: "A quiet, white world", body: "Snow looks white because it bounces back most of the sunlight. Fluffy snow soaks up sound, so a snowy street is very quiet.", factIds: ["snow_white", "snow_quiet"], hint: "Listen. What do you hear?", closeLabel: "Close" },
      },
    },
    questions: {
      q_snowflake: {
        id: "q_snowflake", skill: "science.weather.snow",
        prompt: "How many arms does a snowflake have?",
        options: [
          { id: "six", label: "Six", correct: true, keywords: ["six", "6"] },
          { id: "four", label: "Four", correct: false, keywords: ["four", "4"] },
          { id: "eight", label: "Eight", correct: false, keywords: ["eight", "8"] },
        ],
        hint: "Ice crystals grow in a pattern. Think of a star with an even number of points, more than four.",
        explain: "Ice grows in a six-sided pattern, so snowflakes have six sides or six arms. Each one meets different cold and wet air on its way down, so no two look exactly the same.",
      },
    },
    facts: [
      { id: "snow_forms", text: "A snowflake starts inside a cloud, when water vapour freezes onto a tiny speck and grows into an ice crystal. It is not just a frozen raindrop.", sourceId: SCIJINKS_SNOWFLAKES.id },
      { id: "snow_six", text: "Ice crystals grow in a six-sided pattern, so snowflakes have six sides or six arms.", sourceId: SCIJINKS_SNOWFLAKES.id },
      { id: "snow_unique", text: "Each snowflake meets different temperatures and wetness as it falls through the cloud, so two exactly the same are very, very unlikely.", sourceId: SCIJINKS_SNOWFLAKES.id },
      { id: "snow_cold", text: "Snow forms when the air is at or below freezing: 0 °C (32 °F).", sourceId: NSIDC_SNOW.id },
      { id: "snow_air", text: "Most of a layer of fresh snow is air.", sourceId: NSIDC_SNOW.id },
      { id: "snow_white", text: "Clean snow reflects most of the sunlight that hits it, so it looks white.", sourceId: NSIDC_SNOW.id },
      { id: "snow_quiet", text: "Fresh, fluffy snow soaks up sound, which is why a snowy day can be so quiet.", sourceId: NSIDC_SNOW.id },
      { id: "snow_blanket", text: "Snow is a good insulator: a thick layer slows the heat escaping from the ground, like a blanket.", sourceId: NSIDC_SNOW.id },
    ],
    sources: [SCIJINKS_SNOWFLAKES, NSIDC_SNOW],
    reviewStatus: "pending human review",
  },
  moon: {
    id: "moon",
    title: "The Moon",
    subject: "science",
    // No goWords (lesson 112). Helmet on: there is no air to breathe.
    bestFor: "the Moon: no air, craters, astronauts' footprints, seeing Earth from the Moon: the child stands on the pretend Moon and taps the rocket, the astronaut and Earth in the sky",
    situations: [
      { id: "no_air", idea: "no air on the Moon: why astronauts wear spacesuits" },
      { id: "craters", idea: "craters made by space rocks" },
      { id: "earth_view", idea: "looking back at Earth from the Moon" },
      { id: "jumping", idea: "jumping on the Moon: why you jump higher there" },
    ],
    simulationNotice: "Pretend Moon · a simulation, not the real Moon",
    environment: "place",
    framing: "outdoor",
    background: "#0c0f1f",
    transit: "fade",
    helmet: true,
    arrivalSpot: "plain",
    actions: ["jump", "hop", "sit", "clap"],
    spots: { plain: [-0.15, -0.6], rocket_side: [1.1, -1.4], rock_side: [-1.0, -1.2], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "lander" },
    place: {
      ground: "#9d9ea4",
      props: [
        { id: "earth", asset: "tp_earth", x: -5, z: -24, h: 3.2, y: 4.2, rotY: 0.6 },
        { id: "rocket", asset: "tp_rocket", x: 3.2, z: -5.2, h: 3.2, rotY: -0.3 },
        { id: "astronaut", asset: "tp_astronaut", x: -2.0, z: -3.2, h: 1.5, rotY: 0.5 },
        { id: "rock", prim: { shape: "sphere", color: "stone" }, x: -1.4, z: -1.6, h: 0.45 },
        { id: "rock_2", prim: { shape: "sphere", color: "stone" }, x: 1.9, z: -2.2, h: 0.6 },
        { id: "rock_3", prim: { shape: "sphere", color: "stone" }, x: -4.0, z: -6.0, h: 1.2 },
      ],
    },
    targets: {
      earth: "planet Earth in the black sky", rocket: "a rocket", astronaut: "an astronaut in a spacesuit", rock: "a grey Moon rock",
      ground: "the grey, dusty Moon ground",
    },
    interactive: {
      earth: {
        label: "Earth",
        inspect: { title: "Earth from the Moon", body: "That blue ball is our home, Earth. The sky here is black because there is no air.", factIds: ["moon_air", "moon_same_side"], hint: "Look up.", closeLabel: "Close" },
      },
      rock: {
        label: "Moon rock",
        inspect: { title: "Moon rock and dust", body: "Space rocks hit the Moon and made holes called craters.", factIds: ["moon_craters", "moon_footprints"], hint: "Look at the ground.", closeLabel: "Close" },
      },
    },
    questions: {
      q_footprints: {
        id: "q_footprints", skill: "science.space.moon",
        prompt: "Footprints on the Moon stay there for a very long time. Why?",
        options: [
          { id: "wind", label: "No wind or rain wipes them away", correct: true, keywords: ["wind", "rain", "air", "weather", "water"] },
          { id: "glue", label: "The ground is sticky like glue", correct: false, keywords: ["glue", "sticky"] },
          { id: "stamp", label: "Astronauts stamp very hard", correct: false, keywords: ["stamp", "hard"] },
        ],
        hint: "On a beach, what wipes footprints away? Is that on the Moon?",
        explain: "The Moon has no air, so there is no wind or rain to wipe footprints away.",
      },
    },
    facts: [
      { id: "moon_air", text: "There is no air to breathe on the Moon, so astronauts bring their own.", sourceId: STARCHILD_MOON.id },
      { id: "moon_craters", text: "The Moon has many craters: holes made when space objects hit it at high speed.", sourceId: STARCHILD_MOON.id },
      { id: "moon_visited", text: "The Moon is the only place in our solar system, other than Earth, where humans have been.", sourceId: STARCHILD_MOON.id },
      { id: "moon_same_side", text: "We always see the same side of the Moon from Earth.", sourceId: STARCHILD_MOON.id },
      { id: "moon_footprints", text: "With no wind or water on the Moon, the Apollo astronauts' footprints have not been wiped away.", sourceId: PLANETARY_MOON.id },
    ],
    sources: [STARCHILD_MOON, PLANETARY_MOON],
    reviewStatus: "pending human review",
  },
  island: {
    id: "island",
    title: "Island",
    subject: "geography",
    // No goWords (lesson 112).
    bestFor: "islands and islets (land with water all around), beaches, sea turtles laying eggs in the sand, crabs and shells: the child stands on a small pretend island with the sea all round",
    situations: [
      { id: "what_is_island", idea: "what an island is: land with water all around" },
      { id: "beach_animals", idea: "beach animals: turtles laying eggs, crabs on the sand" },
      { id: "shells", idea: "collect and sort shells by size or shape" },
      { id: "tides", idea: "waves and the sea coming in and going out" },
    ],
    simulationNotice: "Pretend island",
    environment: "place",
    framing: "outdoor",
    background: "#6fc3d8",
    transit: "fade",
    helmet: false,
    arrivalSpot: "beach",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { beach: [-0.15, -0.6], turtle_side: [1.0, -1.2], palm_side: [-1.1, -1.4], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "driftwood" },
    place: {
      ground: "#ecd59c",
      radius: 8,
      sea: "#2f9cc4",
      props: [
        { id: "palm", asset: "tp_eg_palm_tree", x: -2.4, z: -3.0, h: 3.4, rotY: 0.3 },
        { id: "palm_2", asset: "tp_eg_palm_tree", x: -3.6, z: -1.6, h: 2.8, rotY: 1.8 },
        { id: "palm_3", asset: "tp_eg_palm_tree", x: 3.2, z: -4.2, h: 3.0, rotY: -0.8 },
        { id: "turtle", asset: "tp_sea_turtle", x: 1.4, z: -1.6, h: 0.35, rotY: -0.7, move: "crawl" },
        { id: "crab", asset: "tp_crab", x: -1.1, z: -1.0, h: 0.2, rotY: 0.6, move: "scuttle" },
        { id: "shell", asset: "tp_seashell", x: 0.5, z: -1.0, h: 0.12, rotY: 0.4 },
        { id: "boat", prim: { shape: "boat", color: "wood" }, x: 4.5, z: -11.5, h: 0.9, rotY: -0.5 },
      ],
    },
    targets: {
      palm: "a coconut palm", turtle: "a sea turtle on the sand", crab: "a crab", shell: "a seashell", boat: "a little boat on the sea",
      ground: "the sandy beach of the island",
    },
    interactive: {
      turtle: {
        label: "Sea turtle",
        inspect: { title: "The sea turtle", body: "Sea turtles live in the sea, but mothers come onto the beach to lay their eggs.", factIds: ["turtle_eggs", "turtle_hatch"], hint: "Look at the sand.", closeLabel: "Close" },
      },
    },
    questions: {
      q_island: {
        id: "q_island", skill: "geography.landforms.island",
        prompt: "What is an island?",
        options: [
          { id: "around", label: "Land with water all around it", correct: true, keywords: ["around", "=sides", "surrounded"] },
          { id: "one_side", label: "Land with water on one side", correct: false, keywords: ["=one"] },
          { id: "mountain", label: "A very tall mountain", correct: false, keywords: ["mountain", "tall"] },
        ],
        hint: "Look around. Where is the water?",
        explain: "An island is land with water all around it.",
      },
    },
    facts: [
      { id: "island_what", text: "An island is a body of land surrounded by water. Continents are surrounded by water too, but they are too big to be called islands.", sourceId: NATGEO_ISLAND.id },
      { id: "island_biggest", text: "Greenland is the largest island. Australia, the smallest continent, is more than three times bigger than Greenland.", sourceId: NATGEO_ISLAND.id },
      { id: "archipelago", text: "Islands can be in oceans, seas, lakes or rivers. A group of islands is called an archipelago.", sourceId: BRITANNICA_ISLAND.id },
      { id: "turtle_eggs", text: "A mother sea turtle crawls up the beach and digs a nest in the sand with her back flippers. She lays up to 100 eggs.", sourceId: NOAA_TURTLE_HATCH.id },
      { id: "turtle_hatch", text: "The eggs stay in the warm sand for about 60 days. Warmer sand makes more girl turtles; cooler sand makes more boys.", sourceId: NOAA_TURTLE_HATCH.id },
    ],
    sources: [NATGEO_ISLAND, BRITANNICA_ISLAND, NOAA_TURTLE_HATCH],
    reviewStatus: "pending human review",
  },
  city: {
    id: "city",
    title: "City",
    subject: "geography",
    // No goWords (lesson 112).
    bestFor: "cities and towns (urban places) and how they differ from the country (rural places), buildings, shops, buses, traffic lights and road safety: the child stands on a pretend city square and taps what they see",
    situations: [
      { id: "road_safety", idea: "crossing the road safely: the traffic light colours" },
      { id: "city_jobs", idea: "people who help us in a city: bus drivers and more" },
      { id: "tall_buildings", idea: "tall and short buildings: compare and count the floors" },
      { id: "getting_around", idea: "ways to get around a city: bus, walking, cycling" },
    ],
    simulationNotice: "Pretend city",
    environment: "place",
    framing: "outdoor",
    background: "#cfe4f2",
    transit: "fade",
    helmet: false,
    arrivalSpot: "square",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { square: [-0.15, -0.6], light_side: [1.1, -1.3], bus_side: [-1.1, -1.4], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "cart" },
    place: {
      ground: "#a3a7ad",
      props: [
        { id: "buildings", asset: "tp_city_buildings", x: -1.0, z: -9.0, h: 5.5, rotY: 0.05 },
        { id: "buildings_2", asset: "tp_city_buildings", x: 6.5, z: -8.0, h: 4.8, rotY: -0.5 },
        { id: "buildings_3", asset: "tp_city_buildings", x: -8.0, z: -7.0, h: 5.0, rotY: 0.6 },
        { id: "bus", asset: "tp_school_bus", x: -3.2, z: -3.6, h: 1.5, rotY: 1.2 },
        { id: "traffic_light", asset: "tp_traffic_light", x: 2.3, z: -2.4, h: 2.2, rotY: -0.4 },
        { id: "tree", prim: { shape: "tree", color: "leaf" }, x: 4.2, z: -4.2, h: 2.8 },
        { id: "tree_2", prim: { shape: "tree", color: "leaf" }, x: -5.4, z: -3.0, h: 2.6 },
        { id: "dog", asset: "tp_dog", x: 1.2, z: -1.2, h: 0.45, rotY: -0.5 },
        { id: "skyscraper", asset: "tp_skyscraper", x: 3.0, z: -14, h: 11, rotY: 0.2 },
        { id: "bench", asset: "tp_park_bench", x: 3.4, z: -3.0, h: 0.7, rotY: -0.9 },
      ],
    },
    targets: {
      buildings: "tall city buildings: flats, a shop and offices", bus: "a yellow school bus", traffic_light: "a traffic light",
      tree: "a tree in the city", skyscraper: "a very tall skyscraper", bench: "a park bench", dog: "a dog out for a walk", ground: "the city square",
    },
    interactive: {
      traffic_light: {
        label: "Traffic light",
        inspect: { title: "The traffic light", body: "Red means stop. Green means go. Yellow means the light is about to change.", factIds: ["traffic_colours", "traffic_first"], hint: "Which colour is at the top?", closeLabel: "Close" },
      },
      buildings: {
        label: "City buildings",
        inspect: { title: "Buildings close together", body: "In a city, many people live and work close together.", factIds: ["urban_what", "rural_what"], hint: "Count the floors.", closeLabel: "Close" },
      },
    },
    questions: {
      q_urban: {
        id: "q_urban", skill: "geography.communities.urban_rural",
        prompt: "A place with lots of people and buildings close together is called...",
        options: [
          { id: "urban", label: "Urban (a city or town)", correct: true, keywords: ["urban", "city", "town"] },
          { id: "rural", label: "Rural (the country)", correct: false, keywords: ["rural", "country"] },
          { id: "desert", label: "A desert", correct: false, keywords: ["desert"] },
        ],
        hint: "Look around you. Where are we?",
        explain: "That is an urban area: a city or town. Places with few people and lots of open land are rural.",
      },
    },
    facts: [
      { id: "urban_what", text: "An urban area can be a town, a city or a suburb. It includes the city and the areas around it.", sourceId: NATGEO_URBAN.id },
      { id: "rural_what", text: "A rural area, often called the country, has few homes and buildings and not many people.", sourceId: NATGEO_RURAL.id },
      { id: "traffic_colours", text: "The red, yellow and green lights tell drivers when to stop and when it is safe to go, and tell people walking when to cross.", sourceId: LIVESCIENCE_TRAFFIC.id },
      { id: "traffic_first", text: "The first traffic signal stood in London in 1868. It used gas lamps, and a police officer worked it.", sourceId: LIVESCIENCE_TRAFFIC.id },
    ],
    sources: [NATGEO_URBAN, NATGEO_RURAL, LIVESCIENCE_TRAFFIC],
    reviewStatus: "pending human review",
  },
  jungle: {
    id: "jungle",
    title: "Amazon jungle",
    subject: "science",
    // No goWords (lesson 112).
    bestFor: "the Amazon jungle (rainforest) in South America and its animals: sloths, jaguars, scarlet macaws, toucans, monkeys, snakes, tree frogs; why sloths are slow; the biggest rainforest on Earth: the child stands on a pretend Amazon jungle floor and taps the animals",
    situations: [
      { id: "jungle_animals", idea: "who lives in the jungle: big cats, monkeys, sloths, snakes" },
      { id: "colours", idea: "bright colours: why parrots and frogs are so colourful" },
      { id: "fast_slow", idea: "fast and slow animals: the jaguar and the sloth" },
      { id: "treetops", idea: "life in the treetops: birds, monkeys and sloths" },
    ],
    simulationNotice: "Pretend Amazon jungle",
    environment: "place",
    framing: "outdoor",
    background: "#bfdab0",
    transit: "fade",
    helmet: false,
    arrivalSpot: "trail",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { trail: [-0.15, -0.6], sloth_side: [-1.0, -1.3], jaguar_view: [1.0, -1.5], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "vine" },
    place: {
      ground: "#55733a",
      props: [
        { id: "tree", prim: { shape: "tree", color: "leaf" }, x: -3.8, z: -4.4, h: 7 },
        { id: "tree_2", prim: { shape: "tree", color: "leaf" }, x: 3.9, z: -5.0, h: 7.6 },
        { id: "tree_3", prim: { shape: "tree", color: "leaf" }, x: 0.6, z: -8.0, h: 8.4 },
        { id: "tree_4", prim: { shape: "tree", color: "leaf" }, x: -6.5, z: -7.5, h: 6.5 },
        { id: "palm", asset: "tp_eg_palm_tree", x: 2.6, z: -2.6, h: 2.6, rotY: 1.1 },
        { id: "sloth", asset: "tp_sloth", x: -1.9, z: -2.4, h: 0.7, y: 1.3, rotY: 0.4 },
        { id: "macaw", asset: "tp_macaw", x: 2.4, z: -3.0, h: 0.45, y: 1.9, rotY: -0.5, move: "soar" },
        { id: "toucan", asset: "tp_toucan", x: -3.0, z: -3.6, h: 0.45, y: 2.1, rotY: 0.6, move: "soar" },
        { id: "monkey", asset: "tp_monkey", x: 3.3, z: -4.2, h: 0.6, y: 2.4, rotY: -0.6 },
        { id: "jaguar", asset: "tp_jaguar", x: 2.0, z: -1.6, h: 0.75, rotY: -0.8 },
        { id: "snake", asset: "tp_snake", x: -1.2, z: -1.1, h: 0.18, rotY: 0.5 },
        { id: "frog", asset: "tp_tree_frog", x: 1.3, z: -1.0, h: 0.16, rotY: -0.3, move: "hop" },
      ],
    },
    targets: {
      sloth: "a sloth hanging from a branch", macaw: "a scarlet macaw", toucan: "a toucan", monkey: "a monkey up in a tree",
      jaguar: "a jaguar", snake: "a snake", frog: "a tree frog", tree: "a tall jungle tree", ground: "the damp jungle floor",
    },
    interactive: {
      sloth: {
        label: "Sloth",
        inspect: { title: "The sloth", body: "Sloths live high in the trees and move very slowly.", factIds: ["sloth_slow", "sloth_week"], hint: "Watch how it hangs.", closeLabel: "Close" },
      },
      jaguar: {
        label: "Jaguar",
        inspect: { title: "The jaguar", body: "The jaguar is the biggest cat in the Americas. It is not afraid of water.", factIds: ["jaguar_big", "jaguar_swim"], hint: "Look at its spots.", closeLabel: "Close" },
      },
    },
    questions: {
      q_sloth: {
        id: "q_sloth", skill: "science.habitats.amazon",
        prompt: "Why does a sloth move so slowly?",
        options: [
          { id: "energy", label: "To save energy", correct: true, keywords: ["energy", "save", "leaves"] },
          { id: "lazy", label: "Because it is lazy", correct: false, keywords: ["lazy"] },
          { id: "scared", label: "Because it is scared", correct: false, keywords: ["scared", "afraid"] },
        ],
        hint: "Sloths eat leaves. Do leaves give a lot of energy or a little?",
        explain: "Sloths eat leaves that give very little energy, so they move slowly to save energy.",
      },
    },
    facts: [
      { id: "amazon_biggest", text: "The Amazon is the world's largest rainforest and river system, and the place with the most kinds of living things on Earth.", sourceId: WWF_AMAZON.id },
      { id: "sloth_slow", text: "Sloths eat leaves that are low in energy, so they move slowly to save energy.", sourceId: WWF_SLOTH.id },
      { id: "sloth_week", text: "Sloths live high in the trees, often upside down. A sloth usually climbs down only about once a week, to poop.", sourceId: NZOO_SLOTH.id },
      { id: "jaguar_big", text: "Jaguars are the only big cat in the Americas, and the third biggest cat in the world after tigers and lions.", sourceId: NATGEO_JAGUAR.id },
      { id: "jaguar_swim", text: "Unlike many cats, jaguars do not avoid water. They are good swimmers and catch fish and turtles.", sourceId: NATGEO_JAGUAR.id },
    ],
    sources: [WWF_AMAZON, WWF_SLOTH, NZOO_SLOTH, NATGEO_JAGUAR],
    reviewStatus: "pending human review",
  },
  kindness: {
    id: "kindness",
    title: "Kindness Street",
    subject: "values",
    // No goWords (lesson 112). Kiko, 12 Dec 2026: GMRC needs its own illustration: helping a senior cross, kids playing together, trash in the right bin.
    bestFor: "GMRC, EsP, values and good manners: kindness, helping an older person you know, sharing, including someone who is left out, saying please and thank you, crossing the street safely, and putting trash in the right bin: the child stands on a pretend friendly street and taps the grandmother at the crossing, the children playing and sharing, the child alone on the bench and the recycling bins",
    situations: [
      { id: "help_elder", idea: "a grandmother the child knows waits at the crossing: ask first, cross with a grown-up, wait for the green figure, look both ways. For a stranger, tell a grown-up you trust" },
      { id: "sharing", idea: "two friends share a snack: sharing and taking turns, and how it feels on both sides" },
      { id: "include", idea: "a child sits alone on the bench while others play: inviting someone in, and kind words to use" },
      { id: "right_bin", idea: "three bins: putting trash in the right bin and caring for the place we share" },
      { id: "magic_words", idea: "please, thank you, sorry and excuse me: when each one fits" },
    ],
    simulationNotice: "Pretend street · not a real place",
    environment: "place",
    framing: "outdoor",
    background: "#cfe6f5",
    transit: "fade",
    helmet: false,
    arrivalSpot: "street",
    actions: ["run", "jump", "hop", "sit", "clap"],
    spots: { street: [-0.15, -0.6], crossing_side: [0.3, -4.0], friends_side: [-1.2, -2.4], show_spot: [-0.1, -0.62] },
    station: { x: -0.1, z: 0.55, look: "crate_seat" },
    place: {
      ground: "#a5cf86",
      // Laid out for a phone first (tester, 12 Dec 2026): the three things a child taps (grandma, bins, bench child) sit in the narrow
      // band a phone shows beside the tutor; the playing friends are to the left, where the tutor walks to. Nothing stands on a walking line.
      props: [
        { id: "house_2", asset: "tp_house_cottage", x: -9.6, z: -10.5, h: 3.2, rotY: 0.3 },
        { id: "house", asset: "tp_house_family", x: -4.9, z: -10.8, h: 3.9, rotY: 0.15 },
        { id: "school", asset: "tp_school", x: 0.7, z: -13.5, h: 5.2, rotY: 0 },
        { id: "bakery", asset: "tp_bakery", x: 5.8, z: -10.6, h: 3.4, rotY: -0.25 },
        { id: "tree", prim: { shape: "tree", color: "leaf" }, x: -7.2, z: -8.2, h: 3.0 },
        { id: "tree_2", prim: { shape: "tree", color: "leaf" }, x: 3.3, z: -12.2, h: 3.4 },
        { id: "tree_3", prim: { shape: "tree", color: "leaf" }, x: 8.8, z: -8.4, h: 2.8 },
        { id: "lamp", prim: { shape: "lamp", color: "stone" }, x: -5.4, z: -4.6, h: 2.4 },
        { id: "friends_playing", asset: "tp_kid_girl", x: -3.5, z: -5.0, h: 1.12, rotY: 0.35, clip: "jump_rope_01" },
        { id: "friend_cheering", asset: "tp_kid_boy2", x: -4.7, z: -5.5, h: 1.08, rotY: 1.0, clip: "cheer" },
        { id: "friends_sharing", asset: "tp_kids_sharing", x: -2.3, z: -3.0, h: 1.1, rotY: 0.45, move: "sway" },
        { id: "runner", asset: "tp_kid_boy", x: 3.6, z: -6.6, h: 1.15, rotY: 0, move: "run_loop", clip: "run" },
        { id: "bench_child", asset: "tp_child_on_bench", x: 0.8, z: -8.6, h: 1.25, rotY: -0.05 },
        { id: "bins", asset: "tp_recycling_bins", x: -1.3, z: -4.8, h: 0.62, rotY: 0.1 },
        { id: "grandma", asset: "tp_grandma", x: 1.1, z: -4.6, h: 1.2, rotY: -0.3, move: "sway" },
        { id: "crossing_light", asset: "tp_crossing_signal", x: 1.9, z: -5.1, h: 2.3, rotY: -0.3 },
        { id: "dog", asset: "tp_dog", x: -4.6, z: -7.6, h: 0.45, rotY: 1.2, move: "crawl" },
      ],
    },
    targets: {
      grandma: "a grandmother from the neighbourhood, someone you know, with a walking cane, waiting to cross the street", crossing_light: "a crossing light with a green walking figure and a red standing figure",
      friends_playing: "a girl skipping rope", friend_cheering: "her friend, cheering her on", friends_sharing: "two friends sharing a snack", bench_child: "a child sitting alone on a bench, hoping to be asked to play",
      dog: "a friendly dog out for a walk", bins: "three bins in a row for sorting trash: a green one, a blue one and a yellow one, each with a recycling sign (which colour takes what is different from town to town, so read the sign)", house: "a family house on the street", school: "the neighbourhood school", bakery: "a bakery with bread in the window", runner: "a boy running laps for fun", tree: "a tree on the street", lamp: "a street lamp", ground: "the street we all share",
    },
    interactive: {
      grandma: {
        label: "Grandma at the crossing",
        inspect: { title: "Helping to cross", body: "Ask first: \"May I help you?\" Cross with a grown-up you know: wait for the green figure, look both ways, and walk, don't run.", factIds: ["cross_look", "cross_walk", "cross_signal"], hint: "What would you say to her first?", closeLabel: "Close" },
      },
      bench_child: {
        label: "Alone on the bench",
        inspect: { title: "Room for one more", body: "\"Do you want to play with us?\" One kind sentence makes room for one more. Caring about other people is a big idea of GMRC.", factIds: ["gmrc_values", "gmrc_makatao"], hint: "What could you say to them?", closeLabel: "Close" },
      },
      bins: {
        label: "The three bins",
        inspect: { title: "The right bin", body: "The right bin keeps the street clean for everyone. Reduce, reuse and recycle are three ways to make less waste.", factIds: ["three_rs", "gmrc_kalikasan"], hint: "How can you tell which bin is the right one?", closeLabel: "Close" },
      },
    },
    questions: {
      q_crossing: {
        id: "q_crossing", skill: "gmrc.safety.crossing",
        prompt: "You and Grandma are at the edge of the street. What do you do before you step off?",
        options: [
          { id: "look", label: "Stop and look both ways", correct: true, keywords: ["stop", "look", "both", "ways", "walk"] },
          { id: "run", label: "Run across quickly", correct: false, keywords: ["run", "quick", "fast"] },
          { id: "pull", label: "Pull her arm and go", correct: false, keywords: ["pull", "arm"] },
        ],
        hint: "Cars can come from two sides. What do your eyes need to do before your feet move?",
        explain: "Stop at the edge and wait for the green walking figure. Look both ways for cars. When it is clear, walk across together at Grandma's pace, and keep looking as you cross.",
      },
    },
    facts: [
      { id: "cross_look", text: "Before crossing a street, stop and look both ways for moving cars, and keep looking while you cross.", sourceId: NHTSA_PEDESTRIAN.id },
      { id: "cross_walk", text: "Cross at a corner or a crossing, and walk, do not run, across the road.", sourceId: NHTSA_PEDESTRIAN.id },
      { id: "cross_signal", text: "Follow the crossing signals: they tell people walking when to wait and when to cross.", sourceId: NHTSA_PEDESTRIAN.id },
      { id: "three_rs", text: "Reduce, reuse and recycle are three ways to make less waste and protect the environment.", sourceId: NIEHS_THREE_RS.id },
      { id: "gmrc_values", text: "In the Philippines, GMRC (Good Manners and Right Conduct) and Values Education teach four core values: Maka-Diyos, Maka-tao, Makakalikasan and Makabansa.", sourceId: RA11476_IRR.id },
      { id: "gmrc_makatao", text: "Maka-tao is about respecting every person's dignity and working for the good of everyone.", sourceId: RA11476_IRR.id },
      { id: "gmrc_kalikasan", text: "Makakalikasan is about caring for and protecting nature and using resources wisely.", sourceId: RA11476_IRR.id },
    ],
    sources: [NHTSA_PEDESTRIAN, NIEHS_THREE_RS, RA11476_IRR],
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

/**
 * Does this world have a sky with clouds? Only where there is air to hold them: not under water, and not where a person
 * needs a helmet (the Moon had clouds for an hour on 12 Dec 2026, next to a card saying it has no air: practice find).
 */
export const worldHasSky = (w: WorldDef): boolean => !!w.place && !w.place.water && !w.helmet;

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
