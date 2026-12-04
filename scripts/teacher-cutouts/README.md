# Teacher cut-outs

Transparent renders of our own Leo and Mia GLB rigs, used on the landing page (`src/components/landing/cutouts.ts`, `Cutout.tsx`).
Drawn from files we made (see ASSET_LICENSES.md); no outside images.

- `render.mjs` renders the rigs in headless Chrome (`index.html`, `harness.ts`, `vite.config.mjs`).
- `encode.mjs` trims, resizes and writes the WebP / PNG files to `public/assets/landing/`.

## The `sharp` dependency

`encode.mjs` (and `scripts/landing-contrast.mjs`, `build-characters.mjs`, `shrink-glb.mjs`, the smoke helpers) import `sharp`.
It is not in `package.json` on purpose: Next.js ships it as its own optional image dependency (`next` requires `^0.35.5`; this
repo is on 0.35.5), so `npm ci` installs it and the lockfile already pins it exactly. These scripts are developer tools and never
run in the deployed app. If Next ever drops it, add it with `npm install --save-exact --save-dev sharp@0.35.5`.
