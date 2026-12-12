/**
 * Asset library manifest: the only 3D parts a scene may use. The brain picks ids from here;
 * unknown ids are rejected. Every entry needs a matching row in ASSET_LICENSES.md first.
 * Poly Haven starter set (CC0, realistic) added 18 Nov 2026. Tripo-generated animals, space and nature models
 * (stylised, ids start with tp_) added 21 Nov 2026. A scene uses one look only, so a scene takes ph_ props or tp_ props, never both.
 */
export type AssetSource = "polyhaven-cc0" | "quaternius-qal" | "own" | "tripo-generated";
/** "any": drawn in code from plain shapes, so it sits with either look (procedural props). */
export type Look = "realistic" | "stylized" | "any";

export interface Asset {
  id: string;
  name: string;
  source: AssetSource;
  sourceUrl: string;
  look: Look;
  file: string; // path under public/assets/, a .glb ("" for a procedural prop: nothing is downloaded)
  kb: number; // size after Blender shrink; target under 1000
  tags: string[];
}

export const ASSETS: readonly Asset[] = [
  { id: "ph_SchoolChair_01", name: "School chair", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/SchoolChair_01", look: "realistic", file: "ph/SchoolChair_01.glb", kb: 202, tags: ["classroom", "school", "furniture"] },
  { id: "ph_SchoolDesk_01", name: "School desk", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/SchoolDesk_01", look: "realistic", file: "ph/SchoolDesk_01.glb", kb: 197, tags: ["classroom", "school", "furniture"] },
  { id: "ph_alarm_clock_01", name: "Alarm clock", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/alarm_clock_01", look: "realistic", file: "ph/alarm_clock_01.glb", kb: 697, tags: ["time", "clock", "morning"] },
  { id: "ph_boulder_01", name: "Boulder", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/boulder_01", look: "realistic", file: "ph/boulder_01.glb", kb: 1452, tags: ["rocks", "nature", "geology"] },
  { id: "ph_food_apple_01", name: "Apple", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/food_apple_01", look: "realistic", file: "ph/food_apple_01.glb", kb: 234, tags: ["food", "fruit", "nature", "market"] },
  { id: "ph_jug_01", name: "Ceramic jug", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/jug_01", look: "realistic", file: "ph/jug_01.glb", kb: 179, tags: ["kitchen", "history", "container"] },
  { id: "ph_marble_bust_01", name: "Marble bust", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/marble_bust_01", look: "realistic", file: "ph/marble_bust_01.glb", kb: 505, tags: ["ancient", "rome", "greece", "history", "sculpture"] },
  { id: "ph_moon_rock_01", name: "Moon rock", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/moon_rock_01", look: "realistic", file: "ph/moon_rock_01.glb", kb: 491, tags: ["space", "moon", "rocks", "geology"] },
  { id: "ph_pocket_watch", name: "Pocket watch", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/pocket_watch", look: "realistic", file: "ph/pocket_watch.glb", kb: 500, tags: ["time", "clock", "history", "1800s"] },
  { id: "ph_potted_plant_01", name: "Potted plant", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/potted_plant_01", look: "realistic", file: "ph/potted_plant_01.glb", kb: 1442, tags: ["plants", "nature", "science"] },
  { id: "ph_rock_moss_set_01", name: "Mossy rocks", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/rock_moss_set_01", look: "realistic", file: "ph/rock_moss_set_01.glb", kb: 698, tags: ["forest", "nature", "rocks", "geology"] },
  { id: "ph_seadogs_compass", name: "Brass compass", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/seadogs_compass", look: "realistic", file: "ph/seadogs_compass.glb", kb: 524, tags: ["navigation", "explorer", "map", "direction", "history"] },
  { id: "ph_standing_chalkboard_01", name: "Standing chalkboard", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/standing_chalkboard_01", look: "realistic", file: "ph/standing_chalkboard_01.glb", kb: 232, tags: ["classroom", "school", "board"] },
  { id: "ph_tree_stump_01", name: "Tree stump", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/tree_stump_01", look: "realistic", file: "ph/tree_stump_01.glb", kb: 646, tags: ["forest", "nature", "trees"] },
  { id: "ph_vintage_grandfather_clock_01", name: "Grandfather clock", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/vintage_grandfather_clock_01", look: "realistic", file: "ph/vintage_grandfather_clock_01.glb", kb: 881, tags: ["time", "clock", "history", "1800s"] },
  { id: "ph_vintage_microscope", name: "Vintage microscope", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/vintage_microscope", look: "realistic", file: "ph/vintage_microscope.glb", kb: 915, tags: ["science", "lab", "cells"] },
  { id: "ph_vintage_oil_lamp", name: "Oil lamp", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/vintage_oil_lamp", look: "realistic", file: "ph/vintage_oil_lamp.glb", kb: 422, tags: ["history", "light", "1800s"] },
  { id: "ph_wall_clock", name: "Wall clock", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/wall_clock", look: "realistic", file: "ph/wall_clock.glb", kb: 237, tags: ["time", "clock", "classroom"] },
  { id: "ph_wicker_basket_01", name: "Wicker basket", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/wicker_basket_01", look: "realistic", file: "ph/wicker_basket_01.glb", kb: 725, tags: ["market", "container", "food"] },
  { id: "ph_wooden_bookshelf_worn", name: "Wooden bookshelf", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/wooden_bookshelf_worn", look: "realistic", file: "ph/wooden_bookshelf_worn.glb", kb: 397, tags: ["books", "library", "study", "furniture"] },
  { id: "ph_wooden_bowl_01", name: "Wooden bowl", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/wooden_bowl_01", look: "realistic", file: "ph/wooden_bowl_01.glb", kb: 388, tags: ["kitchen", "food"] },
  { id: "ph_wooden_bucket_01", name: "Wooden bucket", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/wooden_bucket_01", look: "realistic", file: "ph/wooden_bucket_01.glb", kb: 269, tags: ["water", "farm", "container"] },
  { id: "ph_wooden_crate_02", name: "Wooden crate", source: "polyhaven-cc0", sourceUrl: "https://polyhaven.com/a/wooden_crate_02", look: "realistic", file: "ph/wooden_crate_02.glb", kb: 259, tags: ["market", "container", "storage"] },

  // Tripo AI models (Kiko's Pro account, 60k triangles each). Stylised look: do not mix with the ph_ realistic props.
  { id: "tp_orca", name: "Orca (killer whale)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/orca.glb", kb: 1040, tags: ["animals", "ocean", "whale", "sea", "mammal"] },
  { id: "tp_elephant", name: "Elephant", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/elephant.glb", kb: 1055, tags: ["animals", "africa", "asia", "mammal", "land"] },
  { id: "tp_t_rex", name: "Tyrannosaurus rex", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/t-rex.glb", kb: 1041, tags: ["dinosaur", "prehistoric", "fossil", "reptile"] },
  { id: "tp_toy_car", name: "Toy car", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/toy-car.glb", kb: 461, tags: ["toy", "car", "vehicle", "nonliving"] },
  { id: "tp_cow", name: "Cow", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/cow.glb", kb: 481, tags: ["farm", "animal", "mammal", "living"] },
  { id: "tp_chicken", name: "Chicken", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/chicken.glb", kb: 456, tags: ["farm", "bird", "animal", "living"] },
  { id: "tp_pig", name: "Pig", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/pig.glb", kb: 454, tags: ["farm", "animal", "mammal", "living"] },
  { id: "tp_goldfish", name: "Goldfish", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/goldfish.glb", kb: 464, tags: ["fish", "animal", "living", "pet"] },
  { id: "tp_songbird", name: "Songbird", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/songbird.glb", kb: 465, tags: ["bird", "animal", "living"] },
  { id: "tp_flower_pot", name: "Flower in a pot", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/flower-pot.glb", kb: 470, tags: ["plant", "flower", "living", "garden"] },
  { id: "tp_butterfly", name: "Monarch butterfly", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/butterfly.glb", kb: 1083, tags: ["insect", "animals", "life cycle", "migration", "nature"] },
  { id: "tp_shark", name: "Great white shark", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/shark.glb", kb: 1060, tags: ["animals", "ocean", "sea", "fish"] },
  { id: "tp_tiger", name: "Tiger", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/tiger.glb", kb: 1043, tags: ["animals", "asia", "cat", "mammal", "jungle"] },
  { id: "tp_tree_frog", name: "Green tree frog", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/tree-frog.glb", kb: 1062, tags: ["animals", "amphibian", "life cycle", "rainforest", "pond"] },
  { id: "tp_tarsier", name: "Tarsier", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/tarsier.glb", kb: 1094, tags: ["animals", "philippines", "primate", "nocturnal", "forest"] },
  { id: "tp_astronaut", name: "Astronaut", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/astronaut.glb", kb: 1085, tags: ["space", "science", "explorer", "moon"] },
  { id: "tp_rocket", name: "Rocket", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/rocket.glb", kb: 1084, tags: ["space", "science", "launch", "flight"] },
  { id: "tp_volcano", name: "Volcano", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/volcano.glb", kb: 1043, tags: ["geology", "earth", "eruption", "lava", "mountain"] },
  { id: "tp_planets", name: "Sun and planets", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/planets.glb", kb: 971, tags: ["space", "solar system", "astronomy", "planets"] },
  // Egypt time-travel scene props (docs/TIME_TRAVEL.md step 2): 12k triangles, 512px, Y-up, origin bottom centre, 1 unit = 1 m. Leo is about 1.9 units tall.
  { id: "tp_eg_pyramid", name: "Egyptian pyramid (scene)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "scenes/egypt/pyramid.glb", kb: 249, tags: ["egypt", "pyramid", "ancient", "history", "desert"] },
  { id: "tp_eg_pharaoh", name: "Pharaoh-style king (scene)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "scenes/egypt/pharaoh.glb", kb: 302, tags: ["egypt", "king", "ancient", "history"] },
  { id: "tp_eg_basket", name: "Woven basket (scene)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "scenes/egypt/basket.glb", kb: 319, tags: ["egypt", "market", "basket", "grain"] },
  { id: "tp_eg_treasure_chest", name: "Treasure chest (scene)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "scenes/egypt/treasure-chest.glb", kb: 300, tags: ["egypt", "treasure", "chest", "history"] },
  { id: "tp_eg_map_scroll", name: "Papyrus map scroll (scene)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "scenes/egypt/map-scroll.glb", kb: 325, tags: ["egypt", "scroll", "map", "papyrus", "history"] },
  { id: "tp_eg_sphinx", name: "Sphinx statue (scene)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "scenes/egypt/sphinx.glb", kb: 262, tags: ["egypt", "sphinx", "ancient", "history", "statue"] },
  { id: "tp_eg_palm_tree", name: "Palm tree (scene)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "scenes/egypt/palm-tree.glb", kb: 275, tags: ["egypt", "palm", "oasis", "nature"] },
  { id: "tp_eg_obelisk", name: "Obelisk (scene)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "scenes/egypt/obelisk.glb", kb: 257, tags: ["egypt", "obelisk", "ancient", "history"] },
  { id: "tp_eg_reed_boat", name: "Reed boat (scene)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "scenes/egypt/reed-boat.glb", kb: 280, tags: ["egypt", "boat", "nile", "reed", "history"] },
  { id: "tp_mango", name: "Mango", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/mango.glb", kb: 436, tags: ["fruit", "food", "living"] },
  { id: "tp_banana", name: "Banana", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/banana.glb", kb: 432, tags: ["fruit", "food"] },
  { id: "tp_egg", name: "Egg", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/egg.glb", kb: 436, tags: ["food", "egg", "life cycle"] },
  { id: "tp_orange", name: "Orange", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/orange.glb", kb: 443, tags: ["fruit", "food"] },
  { id: "tp_cookie", name: "Cookie", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/cookie.glb", kb: 460, tags: ["food", "snack"] },
  { id: "tp_cupcake", name: "Cupcake", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/cupcake.glb", kb: 460, tags: ["food", "snack"] },
  { id: "tp_tomato", name: "Tomato", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/tomato.glb", kb: 439, tags: ["vegetable", "fruit", "food"] },
  { id: "tp_strawberry", name: "Strawberry", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/strawberry.glb", kb: 450, tags: ["fruit", "food"] },
  { id: "tp_sheep", name: "Sheep", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/sheep.glb", kb: 462, tags: ["farm", "animal", "mammal", "living"] },
  { id: "tp_bee", name: "Honey bee", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/bee.glb", kb: 465, tags: ["insect", "animal", "living", "garden"] },
  { id: "tp_book", name: "Book", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/book.glb", kb: 445, tags: ["school", "object", "nonliving"] },
  { id: "tp_crayon", name: "Crayon", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/crayon.glb", kb: 437, tags: ["school", "object", "nonliving"] },
  { id: "tp_pencil", name: "Pencil", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/pencil.glb", kb: 446, tags: ["school", "object", "nonliving"] },
  { id: "tp_leaf", name: "Leaf", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/leaf.glb", kb: 455, tags: ["plant", "nature", "living"] },
  { id: "tp_seashell", name: "Seashell", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/seashell.glb", kb: 450, tags: ["beach", "nature", "nonliving"] },
  { id: "tp_ball", name: "Ball", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/ball.glb", kb: 440, tags: ["toy", "object", "nonliving"] },
  { id: "tp_teddy_bear", name: "Teddy bear", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/teddy-bear.glb", kb: 449, tags: ["toy", "object", "nonliving"] },
  { id: "tp_cup", name: "Cup", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/cup.glb", kb: 497, tags: ["kitchen", "object", "nonliving"] },
  { id: "tp_coin", name: "Coin", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/coin.glb", kb: 443, tags: ["money", "object", "nonliving"] },
  { id: "tp_die", name: "Die", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/die.glb", kb: 462, tags: ["maths", "game", "chance", "nonliving"] },
  { id: "tp_balance_scale", name: "Balance scale", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/balance-scale.glb", kb: 458, tags: ["maths", "measuring", "nonliving"] },
  { id: "tp_clock_face", name: "Classroom clock", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/clock-face.glb", kb: 490, tags: ["maths", "time", "nonliving"] },
  { id: "tp_dog", name: "Dog", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/dog.glb", kb: 464, tags: ["pet", "animal", "mammal", "living", "farm"] },
  { id: "tp_cake", name: "Birthday cake", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/cake.glb", kb: 476, tags: ["food", "fractions"] },
  { id: "tp_pizza", name: "Pizza", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/pizza.glb", kb: 481, tags: ["food", "fractions"] },
  { id: "tp_horse", name: "Horse", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/horse.glb", kb: 466, tags: ["farm", "animal", "mammal", "living"] },
  { id: "tp_goat", name: "Goat", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/goat.glb", kb: 455, tags: ["farm", "animal", "mammal", "living"] },
  { id: "tp_cat", name: "Cat", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/tabby-cat.glb", kb: 462, tags: ["pet", "animal", "mammal", "living"] },
  { id: "tp_ant", name: "Ant", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/ant.glb", kb: 463, tags: ["insect", "animal", "living"] },
  { id: "tp_spider", name: "Spider", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/spider.glb", kb: 458, tags: ["animal", "living", "garden"] },
  { id: "tp_caterpillar", name: "Caterpillar", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/caterpillar.glb", kb: 455, tags: ["insect", "life cycle", "animal", "living"] },
  { id: "tp_tortoise", name: "Tortoise", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/tortoise.glb", kb: 475, tags: ["reptile", "animal", "living"] },
  { id: "tp_tadpole", name: "Tadpole", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/tadpole.glb", kb: 452, tags: ["amphibian", "life cycle", "animal", "living"] },
  { id: "tp_jellyfish", name: "Jellyfish", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/jellyfish.glb", kb: 441, tags: ["ocean", "animal", "living"] },
  { id: "tp_earthworm", name: "Earthworm", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/earthworm.glb", kb: 443, tags: ["garden", "soil", "animal", "living"] },
  { id: "tp_ladybug", name: "Ladybug", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/ladybug.glb", kb: 451, tags: ["insect", "garden", "animal", "living"] },
  { id: "tp_carabao", name: "Carabao", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/carabao.glb", kb: 457, tags: ["farm", "philippines", "animal", "mammal", "living"] },
  { id: "tp_rabbit", name: "Rabbit", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/rabbit.glb", kb: 442, tags: ["pet", "farm", "animal", "mammal", "living"] },
  { id: "tp_sea_turtle", name: "Sea turtle", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/sea-turtle.glb", kb: 479, tags: ["ocean", "reptile", "animal", "living"] },
  { id: "tp_dolphin", name: "Dolphin", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/dolphin.glb", kb: 443, tags: ["ocean", "mammal", "animal", "living"] },
  { id: "tp_octopus", name: "Octopus", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/octopus.glb", kb: 457, tags: ["ocean", "animal", "living"] },
  { id: "tp_starfish", name: "Starfish", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/starfish.glb", kb: 446, tags: ["ocean", "animal", "living"] },
  { id: "tp_crab", name: "Crab", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/crab.glb", kb: 456, tags: ["ocean", "beach", "animal", "living"] },
  { id: "tp_owl", name: "Owl", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/owl.glb", kb: 460, tags: ["bird", "night", "animal", "living"] },
  { id: "tp_clownfish", name: "Clownfish", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/clownfish.glb", kb: 464, tags: ["ocean", "fish", "animal", "living"] },
  { id: "tp_snake", name: "Snake", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/snake.glb", kb: 475, tags: ["reptile", "animal", "living"] },
  { id: "tp_bat", name: "Fruit bat", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/bat.glb", kb: 444, tags: ["mammal", "night", "animal", "living"] },
  { id: "tp_penguin", name: "Penguin", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/penguin.glb", kb: 460, tags: ["bird", "ocean", "animal", "living"] },
  { id: "tp_monkey", name: "Monkey", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/monkey.glb", kb: 456, tags: ["mammal", "forest", "animal", "living"] },
  { id: "tp_lion", name: "Lion", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/lion.glb", kb: 447, tags: ["mammal", "savanna", "animal", "living"] },
  { id: "tp_lizard", name: "Gecko", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/lizard.glb", kb: 452, tags: ["reptile", "animal", "living"] },
  { id: "tp_bear", name: "Bear", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/bear.glb", kb: 452, tags: ["animal", "mammal", "forest"] },
  { id: "tp_zebra", name: "Zebra", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/zebra.glb", kb: 477, tags: ["animal", "mammal", "grassland"] },
  { id: "tp_giraffe", name: "Giraffe", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/giraffe.glb", kb: 466, tags: ["animal", "mammal", "grassland"] },
  { id: "tp_snail", name: "Snail", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/snail.glb", kb: 457, tags: ["animal", "garden"] },
  { id: "tp_monarch", name: "Monarch butterfly", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/monarch.glb", kb: 496, tags: ["animal", "insect", "garden"] },
  { id: "tp_coral_reef", name: "Coral reef", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/coral-reef.glb", kb: 475, tags: ["ocean", "coral"] },
  { id: "tp_seahorse", name: "Seahorse", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/seahorse.glb", kb: 463, tags: ["animal", "fish", "ocean"] },
  { id: "tp_barn", name: "Barn", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/barn.glb", kb: 459, tags: ["farm", "building"] },
  { id: "tp_friendly_shark", name: "Shark", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/friendly-shark.glb", kb: 459, tags: ["animal", "fish", "ocean"] },
  { id: "tp_traffic_light", name: "Traffic light", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/traffic-light.glb", kb: 470, tags: ["city", "road", "safety"] },
  { id: "tp_school_bus", name: "School bus", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/school-bus.glb", kb: 471, tags: ["city", "vehicle"] },
  { id: "tp_city_buildings", name: "City buildings", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/city-buildings.glb", kb: 491, tags: ["city", "building"] },
  { id: "tp_cactus", name: "Saguaro cactus", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/cactus.glb", kb: 446, tags: ["plant", "desert"] },
  { id: "tp_park_bench", name: "Park bench", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/park-bench.glb", kb: 434, tags: ["city", "park"] },
  { id: "tp_grandma", name: "Grandmother with a cane", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/grandma.glb", kb: 250, tags: ["people", "community", "kindness"] },
  { id: "tp_kids_playing", name: "Two children playing ball", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/kids-playing.glb", kb: 301, tags: ["people", "community", "kindness", "play"] },
  { id: "tp_kids_sharing", name: "Two friends sharing a snack", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/kids-sharing.glb", kb: 291, tags: ["people", "community", "kindness"] },
  { id: "tp_child_on_bench", name: "Child sitting alone on a bench", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/child-on-bench.glb", kb: 308, tags: ["people", "community", "kindness"] },
  { id: "tp_recycling_bins", name: "Three recycling bins", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/recycling-bins.glb", kb: 176, tags: ["city", "community", "environment"] },
  { id: "tp_crossing_signal", name: "Pedestrian crossing light", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/crossing-signal.glb", kb: 200, tags: ["city", "road", "safety"] },
  { id: "tp_house_family", name: "Family house", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/house-family.glb", kb: 251, tags: ["city", "building", "community"] },
  { id: "tp_house_cottage", name: "Cottage with a fence", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/house-cottage.glb", kb: 249, tags: ["city", "building", "community"] },
  { id: "tp_bakery", name: "Bakery shop", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/bakery.glb", kb: 259, tags: ["city", "building", "community", "food"] },
  { id: "tp_school", name: "School building", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/school.glb", kb: 254, tags: ["city", "building", "community", "school"] },
  { id: "tp_kid_boy", name: "Boy (animated: run, walk, jump)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/kid-boy.glb", kb: 506, tags: ["people", "community", "play"] },
  { id: "tp_kid_girl", name: "Girl (animated: skipping rope, jump)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/kid-girl.glb", kb: 509, tags: ["people", "community", "play"] },
  { id: "tp_kid_boy2", name: "Boy with curly hair (animated: cheer, walk)", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/kid-boy2.glb", kb: 648, tags: ["people", "community", "play"] },
  { id: "tp_skyscraper", name: "Skyscraper", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/skyscraper.glb", kb: 508, tags: ["city", "building"] },
  { id: "tp_macaw", name: "Scarlet macaw", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/macaw.glb", kb: 474, tags: ["animal", "bird", "jungle"] },
  { id: "tp_toucan", name: "Toco toucan", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/toucan.glb", kb: 449, tags: ["animal", "bird", "jungle"] },
  { id: "tp_sloth", name: "Three-toed sloth", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/sloth.glb", kb: 492, tags: ["animal", "mammal", "jungle"] },
  { id: "tp_jaguar", name: "Jaguar", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/jaguar.glb", kb: 478, tags: ["animal", "mammal", "jungle"] },
  { id: "tp_pyramid", name: "Pyramid", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/pyramid.glb", kb: 439, tags: ["desert", "egypt", "history"] },
  { id: "tp_earth", name: "Planet Earth", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/earth.glb", kb: 471, tags: ["space", "earth"] },
  { id: "tp_bulb", name: "Light bulb", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/bulb.glb", kb: 462, tags: ["circuit", "electricity", "science"] },
  { id: "tp_switch", name: "Switch", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/switch.glb", kb: 467, tags: ["circuit", "electricity", "science"] },
  { id: "tp_chrysalis", name: "Chrysalis", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/chrysalis.glb", kb: 466, tags: ["life cycle", "insect", "science"] },
  { id: "tp_sun", name: "Sun", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/sun.glb", kb: 461, tags: ["weather", "energy", "science"] },
  { id: "tp_cloud", name: "Cloud", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/cloud.glb", kb: 428, tags: ["weather", "water cycle", "science"] },
  { id: "tp_rain_cloud", name: "Rain cloud", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/rain-cloud.glb", kb: 423, tags: ["weather", "water cycle", "science"] },
  { id: "tp_water_drop", name: "Water drop", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/water-drop.glb", kb: 432, tags: ["water cycle", "science"] },
  { id: "tp_sprout", name: "Sprout", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/sprout.glb", kb: 463, tags: ["plant", "life cycle", "science"] },
  { id: "tp_ice", name: "Ice cube", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/ice.glb", kb: 439, tags: ["states of matter", "water cycle", "science"] },
  { id: "tp_flame", name: "Flame", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/flame.glb", kb: 446, tags: ["fire", "heat", "science"] },
  { id: "tp_battery", name: "Battery", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/battery.glb", kb: 458, tags: ["circuit", "electricity", "science"] },
  { id: "tp_seed", name: "Seed", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/seed.glb", kb: 484, tags: ["plant", "life cycle", "science"] },
];

/**
 * Props drawn in code from three.js primitives (src/components/StoryPanel.tsx, ProceduralProp). No file, nothing to
 * download (kb 0), owned by us (ASSET_LICENSES.md). Look "any": they go with ph_ or tp_ props. Ids start with pr_.
 */
export const PROCEDURAL_PROPS: readonly Asset[] = [
  { id: "pr_pyramids", name: "Three pyramids (simple shapes, not to scale)", source: "own", sourceUrl: "", look: "any", file: "", kb: 0, tags: ["egypt", "pyramids", "ancient", "history", "desert", "giza"] },
  { id: "pr_palms", name: "Palm trees (simple shapes)", source: "own", sourceUrl: "", look: "any", file: "", kb: 0, tags: ["desert", "oasis", "tropics", "beach", "nature", "egypt"] },
];
export const isProcedural = (a: Asset | undefined): boolean => !!a && a.source === "own" && a.file === "" && a.id.startsWith("pr_");

/** Every prop id the brain may use: file props and procedural props. */
export const ALL_PROPS: readonly Asset[] = [...ASSETS, ...PROCEDURAL_PROPS];
const byId = new Map(ALL_PROPS.map((a) => [a.id, a]));
export const assetById = (id: string): Asset | undefined => byId.get(id);

export const MAX_ASSET_KB = 1500;
export const MAX_SCENE_KB = 4500; // props plus the figure model, downloaded when a story picture opens

/** A scene may use one look only, and stay under the size budget. Returns an error string or null. */
export function checkAssets(ids: readonly string[]): string | null {
  const list = ids.map(assetById);
  if (list.some((a) => !a)) return "unknown asset id";
  const found = list as Asset[];
  if (found.some((a) => a.kb > MAX_ASSET_KB)) return "asset too large";
  if (new Set(found.filter((a) => a.look !== "any").map((a) => a.look)).size > 1) return "mixed looks";
  if (found.reduce((n, a) => n + a.kb, 0) > MAX_SCENE_KB) return "scene too large";
  return null;
}
