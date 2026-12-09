# Render plan: what to make in Tripo, and why (9 Dec 2026)

Founder: "We still have 7k credits. Render as many as you can. Deep dive on what K1-K12 researches and use that data on what to render."
Budget: 7,335 credits at 40 each = about 180 models. Keep about 300 credits for retries. One style for all of them:
`<thing>, stylized children's picture book toy style, smooth simple rounded shapes, bright clean colours, full body, single object`
(objects that are not living get "no face" added, the toy car came back with a face).

## What the curricula ask for (sources)
The founder (9 Dec, 22:35): "Not just Philippines Matatag. Also other countries as well Canada/UK/Aus/NZ." Gleeful is for every English-speaking market, so the list follows all six.

- **Philippine K-12 / MATATAG Science, Grades 3-10**: four strands that spiral every year: Matter; Living Things and Their Environment; Force, Motion and Energy; Earth and Space. Grade 3 covers basic needs of people, animals and plants (air, food, water, shelter), parents and offspring, objects in the day and night sky, hardness, texture and shape of objects. (DepEd MATATAG Science CG 2023; DepEd curriculum guide; MATATAG pilot lesson logs.)
- **NGSS (US), K-5 by topic**: K pushes and pulls, animals, plants and their environment, weather; 1 light and sound, body parts and what they do, patterns in the sky; 2 properties of matter, plant and animal diversity, landforms; 3 weather and climate, life cycles and traits, fossils, forces and magnets; 4 energy, waves, plant and animal structures, Earth's surface; 5 matter, food webs and ecosystems, Earth's systems, the Sun and stars. (National Academies, NGSS arranged by topic.)
- **Maths manipulatives used K-5** (Texas TEA K-5 kit lists, Corwin classroom inventories, McGraw Hill kit, Outschool guide): counters, linking cubes, base-ten blocks, pattern blocks, geometric solids, clocks, coins and play money, rulers, balance scales, dice, dominoes, fraction circles and bars, ten frames.

- **England, National Curriculum KS1-KS2 (gov.uk)**: set out year by year; four topics in Years 1-2, five in Years 3-6. Year 1: animals including humans (body parts, grouping and sorting animals), everyday materials, seasonal changes, plants. Later years: rocks and fossils, light and shadows, forces and magnets, sound, electricity (simple circuits), states of matter, Earth and space, evolution and inheritance (fossils, adaptation).
- **Australia, Australian Curriculum v9 F-6 (ACARA)**: four sub-strands in Science Understanding: biological, Earth and space, physical, chemical sciences. Foundation: living things have basic needs (food and water); grouping plants and animals by their features; daily and seasonal changes; how objects move (rolling, sliding).
- **Canada, Ontario Science and Technology 2022, Grades 1-8**: strands Life Systems, Matter and Energy, Structures and Mechanisms (incl. pulleys and gears), Earth and Space Systems; habitats and communities in Grade 4.
- **New Zealand Curriculum (and the draft Te Mātaiaho science)**: Living World, Physical World, Material World, Planet Earth and Beyond; Year 1 names familiar organisms in English and te reo Māori (e.g. tuna | eel, skink, tūī, flax, pōhutukawa); recognising that some New Zealand living things are quite different from those elsewhere.

What these add to the list: each country teaches the same big ideas with its OWN animals and plants, and two topics the first list lacked (seasons, and simple machines/circuits). So batch I below gives every market its local living things, and batch F grows.

## What we build from that
Shapes the code can draw (cubes, cones, spheres, cylinders, pattern blocks, ten frames, fraction bars) are NOT made in Tripo: the scene kit and widgets already draw them. Tripo is for things with a real look.

| Batch | For | Things (priority order) | Worlds it fills |
|---|---|---|---|
| A. Countables | Counting, sharing, grouping, fractions of a set (K-3 maths) | mango, banana, orange, egg, cookie, cupcake, strawberry, carrot, tomato, bread loaf, pencil, crayon, book, ball, marble, seashell, button, candy, leaf, peso coin, cup, spoon, star toy, teddy bear | Market, classroom table, kitchen |
| B. Maths tools | Time, money, measuring, fractions of a whole, chance | wall clock, ruler, balance scale, dice, domino, piggy bank, pizza, round cake, chocolate bar, measuring cup, thermometer, calculator | Classroom, kitchen, market |
| C. Living things | Needs, parents and young, body parts, habitats, life cycles, food chains | dog, cat, sheep, goat, horse, duck, rabbit, carabao, snail, bee, ant, ladybug, caterpillar, chrysalis, spider, earthworm, tadpole, turtle, crab, starfish, jellyfish, octopus, dolphin, sea turtle, clownfish, owl, eagle, Philippine eagle, parrot, penguin, bat, snake, lizard, crocodile, lion, monkey, giraffe, zebra, bear, deer, mouse, mango tree, seedling, seed, sunflower, cactus, mushroom, coconut, rice plant, grass tuft | Farm, Garden, Ocean, Rainforest, Savanna |
| D. Human body | Body parts and what they do | heart, lungs, brain, stomach, skeleton, tooth, eye, ear, hand | Body world |
| E. Matter | Solid, liquid, gas; properties; changes | ice cube, glass of water, kettle with steam, balloon, sponge, wooden block, metal spoon, rubber ball, glass bottle, plastic bottle, candle, magnet | Kitchen / lab |
| F. Force and energy | Push and pull, simple machines, light, sound, electricity | ramp, wheel, pulley, seesaw, spring, light bulb, battery, flashlight, solar panel, windmill, drum, bell | Playground, lab |
| G. Earth and space | Weather, sky, landforms, fossils | sun, moon, Earth globe, cloud, rain cloud, rainbow, lightning bolt, snowflake, mountain, island, fossil ammonite, dinosaur skeleton, telescope, satellite | Weather / sky, Mars, museum |
| I. Local living things by country | Same lessons, the child's own wildlife | Australia: kangaroo, koala, platypus, emu, wombat, kookaburra, eucalyptus tree. New Zealand: kiwi bird, tūī, skink, eel, flax plant, pōhutukawa tree, weta. Canada: moose, beaver, polar bear, Canada goose, maple tree and maple leaf, pine tree, loon. UK: hedgehog, robin, fox, badger, oak tree and acorn, squirrel, frogspawn. Philippines: carabao, Philippine eagle, tarsier (done), mango tree, coconut palm, rice plant | Country worlds: bush, forest, woodland, farm |
| J. Seasons and weather (UK, AU, Canada) | Seasonal change | autumn leaf pile, snowman, winter coat and boots, umbrella, sun hat, bare winter tree, blossom tree | Weather / sky world |
| K. Simple machines and circuits (Ontario, UK Y4) | Pulleys and gears; electricity | gear wheels, pulley with rope and bucket, lever, wheel and axle, simple circuit with battery bulb and switch, buzzer | Workshop / lab |
| H. Community (Filipino first) | Places, jobs, transport | bahay kubo, jeepney, tricycle, bangka boat, school bus, fire truck, ambulance, bicycle, airplane, train, sari-sari store | Philippine town |

## How a batch goes
1. Generate in Tripo, three at a time (a fourth is dropped while three run).
2. Export each as GLB; files land in the founder's Downloads. They reach this workspace when he drags them into the chat, or when his Downloads folder is connected.
3. `node scripts/shrink-glb.mjs in.glb public/assets/tripo/<name>.glb 30000 512`, then a manifest row, an ASSET_LICENSES row, a `things.ts` row if it is countable, `render-sprites.mjs <id>`.
4. Worlds: a registry row per world, with sourced facts (docs/ARCHITECTURE.md "Worlds from data").

Progress is logged in BACKLOG.md ("Tripo batches").
