# Render plan: what to make in Tripo, and why (9 Dec 2026)

Founder: "We still have 7k credits. Render as many as you can. Deep dive on what K1-K12 researches and use that data on what to render."
Budget: 7,335 credits at 40 each = about 180 models. Keep about 300 credits for retries. One style for all of them:
`<thing>, stylized children's picture book toy style, smooth simple rounded shapes, bright clean colours, full body, single object`
(objects that are not living get "no face" added, the toy car came back with a face).

## What the curricula ask for (sources)
- **Philippine K-12 / MATATAG Science, Grades 3-10**: four strands that spiral every year: Matter; Living Things and Their Environment; Force, Motion and Energy; Earth and Space. Grade 3 covers basic needs of people, animals and plants (air, food, water, shelter), parents and offspring, objects in the day and night sky, hardness, texture and shape of objects. (DepEd MATATAG Science CG 2023; DepEd curriculum guide; MATATAG pilot lesson logs.)
- **NGSS (US), K-5 by topic**: K pushes and pulls, animals, plants and their environment, weather; 1 light and sound, body parts and what they do, patterns in the sky; 2 properties of matter, plant and animal diversity, landforms; 3 weather and climate, life cycles and traits, fossils, forces and magnets; 4 energy, waves, plant and animal structures, Earth's surface; 5 matter, food webs and ecosystems, Earth's systems, the Sun and stars. (National Academies, NGSS arranged by topic.)
- **Maths manipulatives used K-5** (Texas TEA K-5 kit lists, Corwin classroom inventories, McGraw Hill kit, Outschool guide): counters, linking cubes, base-ten blocks, pattern blocks, geometric solids, clocks, coins and play money, rulers, balance scales, dice, dominoes, fraction circles and bars, ten frames.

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
| H. Community (Filipino first) | Places, jobs, transport | bahay kubo, jeepney, tricycle, bangka boat, school bus, fire truck, ambulance, bicycle, airplane, train, sari-sari store | Philippine town |

## How a batch goes
1. Generate in Tripo, three at a time (a fourth is dropped while three run).
2. Export each as GLB; files land in the founder's Downloads. They reach this workspace when he drags them into the chat, or when his Downloads folder is connected.
3. `node scripts/shrink-glb.mjs in.glb public/assets/tripo/<name>.glb 30000 512`, then a manifest row, an ASSET_LICENSES row, a `things.ts` row if it is countable, `render-sprites.mjs <id>`.
4. Worlds: a registry row per world, with sourced facts (docs/ARCHITECTURE.md "Worlds from data").

Progress is logged in BACKLOG.md ("Tripo batches").
