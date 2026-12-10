/**
 * The "show it" kit's object library (founder, 9 Dec 2026: every topic gets a visual; "we're building for everybody").
 * A THING is something the tutor can put on the show table by its everyday name. Each has a small picture rendered from
 * OUR 3D model of it (public/assets/kit/<id>.webp, scripts/kit/render-sprites.mjs; licence rows in ASSET_LICENSES.md).
 * A word that is not here still works: it is shown as a labelled card, and the miss is counted so we know what to build next.
 * Pure data, safe on client and server. Ids are lower-case words; aliases are other everyday names for the same thing.
 */
export interface KitThing { id: string; name: string; plural: string; aliases: string[]; /** manifest asset id the picture was rendered from */ asset: string }

const T = (id: string, plural: string, asset: string, aliases: string[] = [], name = id.replace(/_/g, " ")): KitThing => ({ id, name, plural, aliases, asset });

export const KIT_THINGS: readonly KitThing[] = [
  T("apple", "apples", "ph_food_apple_01", ["fruit"]),
  T("basket", "baskets", "ph_wicker_basket_01"),
  T("bowl", "bowls", "ph_wooden_bowl_01"),
  T("bucket", "buckets", "ph_wooden_bucket_01", ["pail"]),
  T("crate", "crates", "ph_wooden_crate_02", ["box", "boxes"]),
  T("rock", "rocks", "ph_boulder_01", ["stone", "stones", "boulder", "pebble", "pebbles"]),
  T("moon_rock", "moon rocks", "ph_moon_rock_01"),
  T("plant", "plants", "ph_potted_plant_01", ["flower pot", "potted plant", "houseplant"]),
  T("tree_stump", "tree stumps", "ph_tree_stump_01", ["stump", "log"]),
  T("clock", "clocks", "tp_clock_face", ["wall clock"]),
  T("alarm_clock", "alarm clocks", "ph_alarm_clock_01"),
  T("chair", "chairs", "ph_SchoolChair_01"),
  T("desk", "desks", "ph_SchoolDesk_01", ["table", "tables"]),
  T("lamp", "lamps", "ph_vintage_oil_lamp", ["oil lamp", "lantern"]),
  T("jug", "jugs", "ph_jug_01", ["jar", "jars", "vase", "pitcher"]),
  T("compass", "compasses", "ph_seadogs_compass"),
  T("microscope", "microscopes", "ph_vintage_microscope"),
  T("bookshelf", "bookshelves", "ph_wooden_bookshelf_worn", ["bookcase"]),
  T("whale", "whales", "tp_orca", ["orca", "orcas", "killer whale"]),
  T("elephant", "elephants", "tp_elephant"),
  T("dinosaur", "dinosaurs", "tp_t_rex", ["t rex", "trex", "t-rex", "tyrannosaurus", "tyrannosaurus rex"]),
  T("butterfly", "butterflies", "tp_butterfly", ["insect", "insects"]),
  T("shark", "sharks", "tp_shark"),
  T("tiger", "tigers", "tp_tiger"),
  T("frog", "frogs", "tp_tree_frog", ["tree frog"]),
  T("toy_car", "toy cars", "tp_toy_car", ["toy car", "car", "cars"]),
  T("cow", "cows", "tp_cow", ["cow", "cows", "cattle"]),
  T("chicken", "chickens", "tp_chicken", ["chicken", "chickens", "hen", "hens", "chick", "chicks"]),
  T("pig", "pigs", "tp_pig", ["pig", "pigs", "piglet", "piglets"]),
  T("fish", "fish", "tp_goldfish", ["fish", "fishes", "goldfish"]),
  T("bird", "birds", "tp_songbird", ["bird", "birds", "songbird", "songbirds"]),
  T("flower", "flowers", "tp_flower_pot", ["flower", "flowers", "potted flower"]),
  T("tarsier", "tarsiers", "tp_tarsier"),
  T("astronaut", "astronauts", "tp_astronaut", ["spaceman"]),
  T("rocket", "rockets", "tp_rocket", ["spaceship", "spaceships", "rocket ship"]),
  T("volcano", "volcanoes", "tp_volcano", ["volcanos"]),
  T("planets", "planets", "tp_planets", ["planet", "solar system"]),
  T("mango", "mangoes", "tp_mango", ["mango", "mangoes", "mangga"]),
  T("banana", "bananas", "tp_banana", ["banana", "bananas", "saging"]),
  T("egg", "eggs", "tp_egg", ["egg", "eggs", "itlog"]),
  T("orange", "oranges", "tp_orange", ["orange", "oranges", "dalandan"]),
  T("cookie", "cookies", "tp_cookie", ["cookie", "cookies", "biscuit", "biscuits"]),
  T("cupcake", "cupcakes", "tp_cupcake", ["cupcake", "cupcakes", "muffin", "muffins"]),
  T("tomato", "tomatoes", "tp_tomato", ["tomato", "tomatoes", "kamatis"]),
  T("strawberry", "strawberries", "tp_strawberry", ["strawberry", "strawberries"]),
  T("sheep", "sheep", "tp_sheep", ["sheep", "lamb", "lambs"]),
  T("bee", "bees", "tp_bee", ["bee", "bees", "honey bee", "honeybee", "bubuyog"]),
  T("book", "books", "tp_book", ["book", "books", "libro"]),
  T("crayon", "crayons", "tp_crayon", ["crayon", "crayons"]),
  T("pencil", "pencils", "tp_pencil", ["pencil", "pencils", "lapis"]),
  T("leaf", "leaves", "tp_leaf", ["leaf", "leaves", "dahon"]),
  T("seashell", "seashells", "tp_seashell", ["seashell", "seashells", "shell", "shells", "kabibe"]),
  T("ball", "balls", "tp_ball", ["ball", "balls", "beach ball", "bola"]),
  T("teddy_bear", "teddy bears", "tp_teddy_bear", ["teddy bear", "teddy bears", "teddy", "stuffed toy"]),
  T("cup", "cups", "tp_cup", ["cup", "cups", "mug", "mugs", "baso"]),
  T("coin", "coins", "tp_coin", ["coin", "coins", "peso", "pesos", "barya"]),
  T("die", "dice", "tp_die", ["die", "dice", "dices"]),
  T("dog", "dogs", "tp_dog", ["dog", "dogs", "puppy", "puppies", "aso"]),
  T("cake", "cakes", "tp_cake", ["cake", "cakes", "birthday cake"]),
  T("pizza", "pizzas", "tp_pizza", ["pizza", "pizzas"]),
  T("horse", "horses", "tp_horse", ["horse", "horses", "pony", "ponies", "kabayo"]),
  T("goat", "goats", "tp_goat", ["goat", "goats", "kambing"]),
  T("cat", "cats", "tp_cat", ["cat", "cats", "kitten", "kittens", "pusa"]),
  T("ant", "ants", "tp_ant", ["ant", "ants", "langgam"]),
  T("spider", "spiders", "tp_spider", ["spider", "spiders", "gagamba"]),
  T("caterpillar", "caterpillars", "tp_caterpillar", ["caterpillar", "caterpillars", "uod"]),
  T("tortoise", "tortoises", "tp_tortoise", ["tortoise", "tortoises", "pagong"]),
  T("tadpole", "tadpoles", "tp_tadpole", ["tadpole", "tadpoles"]),
  T("jellyfish", "jellyfish", "tp_jellyfish", ["jellyfish", "jellyfishes", "dikya"]),
  T("earthworm", "earthworms", "tp_earthworm", ["earthworm", "earthworms", "worm", "worms", "bulate"]),
  T("ladybug", "ladybugs", "tp_ladybug", ["ladybug", "ladybugs", "ladybird", "ladybirds"]),
  T("carabao", "carabaos", "tp_carabao", ["carabao", "carabaos", "kalabaw", "water buffalo", "water buffaloes"]),
  T("rabbit", "rabbits", "tp_rabbit", ["rabbit", "rabbits", "bunny", "bunnies", "kuneho"]),
  T("sea_turtle", "sea turtles", "tp_sea_turtle", ["sea turtle", "sea turtles", "pawikan"]),
  T("dolphin", "dolphins", "tp_dolphin", ["dolphin", "dolphins", "lumba lumba"]),
  T("octopus", "octopuses", "tp_octopus", ["octopus", "octopuses", "octopi", "pugita"]),
  T("starfish", "starfish", "tp_starfish", ["starfish", "sea star", "sea stars", "starfishes"]),
  T("crab", "crabs", "tp_crab", ["crab", "crabs", "alimango", "alimasag"]),
  T("owl", "owls", "tp_owl", ["owl", "owls", "kuwago"]),
  T("clownfish", "clownfish", "tp_clownfish", ["clownfish", "clown fish", "clownfishes"]),
  T("snake", "snakes", "tp_snake", ["snake", "snakes", "ahas"]),
  T("bat", "bats", "tp_bat", ["bat", "bats", "fruit bat", "fruit bats", "paniki"]),
  T("penguin", "penguins", "tp_penguin", ["penguin", "penguins"]),
  T("monkey", "monkeys", "tp_monkey", ["monkey", "monkeys", "unggoy", "matsing"]),
  T("lion", "lions", "tp_lion", ["lion", "lions", "leon"]),
  T("lizard", "lizards", "tp_lizard", ["lizard", "lizards", "gecko", "geckos", "butiki", "tuko"]),
  T("bear", "bears", "tp_bear", ["bear", "bears"]),
  T("zebra", "zebras", "tp_zebra", ["zebra", "zebras"]),
  T("giraffe", "giraffes", "tp_giraffe", ["giraffe", "giraffes"]),
  T("snail", "snails", "tp_snail", ["snail", "snails"]),
  T("seahorse", "seahorses", "tp_seahorse", ["seahorse", "seahorses"]),
  T("school_bus", "buses", "tp_school_bus", ["bus", "buses", "school bus", "school buses"]),
  T("cactus", "cacti", "tp_cactus", ["cactus", "cacti", "cactuses"]),
  T("macaw", "macaws", "tp_macaw", ["macaw", "macaws", "parrot", "parrots"]),
  T("toucan", "toucans", "tp_toucan", ["toucan", "toucans"]),
  T("sloth", "sloths", "tp_sloth", ["sloth", "sloths"]),
  T("jaguar", "jaguars", "tp_jaguar", ["jaguar", "jaguars"]),
  T("bulb", "bulbs", "tp_bulb", ["bulb", "bulbs", "lightbulb"]),
  T("switch", "switches", "tp_switch", ["switch", "switches"]),
  T("chrysalis", "chrysalises", "tp_chrysalis", ["chrysalis", "chrysalises", "pupa"]),
  T("sun", "suns", "tp_sun", ["sun", "suns"]),
  T("cloud", "clouds", "tp_cloud", ["cloud", "clouds"]),
  T("rain_cloud", "rain clouds", "tp_rain_cloud", ["raincloud", "rainclouds", "rain"]),
  T("water_drop", "water drops", "tp_water_drop", ["waterdrop", "waterdrops", "droplet", "droplets", "raindrop", "raindrops"]),
  T("sprout", "sprouts", "tp_sprout", ["sprout", "sprouts", "seedling", "seedlings"]),
  T("ice", "ice cubes", "tp_ice", ["ice", "icecube", "icecubes"]),
  T("flame", "flames", "tp_flame", ["flame", "flames", "fire"]),
  T("battery", "batteries", "tp_battery", ["battery", "batteries"]),
  T("seed", "seeds", "tp_seed", ["seed", "seeds"]),
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();
const INDEX = new Map<string, KitThing>();
for (const t of KIT_THINGS) for (const k of [t.id.replace(/_/g, " "), t.name, t.plural, ...t.aliases]) if (!INDEX.has(norm(k))) INDEX.set(norm(k), t);

export const kitThingById = (id: string): KitThing | undefined => KIT_THINGS.find((t) => t.id === id);
/** The library thing for an everyday word ("apples", "T. rex", "a dog"), or null when we have no picture of it yet. */
export function resolveThing(word: string): KitThing | null {
  let w = norm(word).replace(/^(a|an|the|some) /, "");
  if (!w) return null;
  const tries = [w, w.replace(/s$/, ""), w.replace(/es$/, ""), w.replace(/ies$/, "y")];
  for (const t of tries) { const hit = INDEX.get(t); if (hit) return hit; }
  // "red apple", "baby elephant": the last word is usually the thing.
  const last = w.split(" ").pop()!;
  if (last !== w) { w = last; for (const t of [w, w.replace(/s$/, ""), w.replace(/es$/, ""), w.replace(/ies$/, "y")]) { const hit = INDEX.get(t); if (hit) return hit; } }
  return null;
}
export const spriteFor = (t: KitThing) => `/assets/kit/${t.id}.webp`;
