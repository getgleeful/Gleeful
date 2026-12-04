# Cut-out pipeline (dev tools, not shipped)

Renders our own 3D models to transparent 2D pictures for the landing page. Free: local headless Chrome, no generation service, no credits.

## Leo and Mia (plan beat, past beat, math beat)
    npx vite build --config scripts/teacher-cutouts/vite.config.mjs
    node scripts/teacher-cutouts/render.mjs            # /tmp/cutouts/leo.png, mia.png (+ .json: where the leaning hand is)
    node scripts/teacher-cutouts/encode.mjs            # public/assets/landing/{leo,mia}-wave-{300,600}.{avif,webp} + src/components/landing/cutouts.ts

## Backdrop animals (stage E: frog, croc, cat, camel; ibis rendered and dropped)
    npx vite build --config scripts/teacher-cutouts/vite.config.mjs
    node scripts/teacher-cutouts/render-animals.mjs    # or one animal: node ... render-animals.mjs name=camel\&ry=-35  (ry/rx turn the model, degrees)
    node scripts/teacher-cutouts/encode-animals.mjs    # public/assets/landing/animals/<name>-{220,400}.{avif,webp} + src/components/landing/animalFiles.ts

The animal sources are the raw Tripo GLBs (about 3.5 MB and 100k triangles each). They are NOT in the repo and NOT in public/:
they live in `/home/claude/tripo-batch/animals/` (README there has the Tripo task ids; originals also on the founder's disk in D:\Downloads as
gleeful-animal-<name>.glb). `ANIMALS_DIR=/some/folder` points the renderer elsewhere. `tests/soundConfig.test.ts` fails if a raw GLB ever lands in public/.
Same soft light rig as Leo and Mia (hemisphere + sun + key + warm rim + fill), ACES tone mapping, 700 x 700 render, trimmed, 220 and 400 px wide.
Each cut-out must stay <= 45 KB (the test checks).

Where each animal stands is `src/components/landing/animals.ts` (+ `.lp-an-<name>` in landing-fx.css). To swap a picture, replace its four files or re-run the two scripts.
