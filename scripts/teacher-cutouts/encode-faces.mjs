// Tutor portraits for the lesson start screen (/learn "Choose your tutor"). Dev tool, not shipped.
// Head-and-shoulders renders of OUR shipped GLBs (free: local headless Chrome, no generation service):
//   npx vite build --config scripts/teacher-cutouts/vite.config.mjs
//   node scripts/teacher-cutouts/render.mjs "who=leo&tag=leo-bust&c=t_idle&ct=1&lean=0&wave=0&w=900&h=900&cy=1.6&ly=1.6&cz=2.9"
//   node scripts/teacher-cutouts/render.mjs "who=mia&tag=mia-bust&c=t_idle&ct=1&lean=0&wave=0&w=900&h=900&cy=1.5&ly=1.5&cz=2.9"
//   node scripts/teacher-cutouts/encode-faces.mjs      # public/assets/app/{leo,mia}-face-{200,400}.{avif,webp}
// Square, transparent background (the tile draws the colour). Each file must stay <= 45 KB (tests/learnStart.test.ts).
import sharp from "sharp";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = `${ROOT}public/assets/app/`;
fs.mkdirSync(OUT, { recursive: true });
for (const who of ["leo", "mia"]) {
  const src = `/tmp/cutouts/${who}-bust.png`;
  for (const w of [200, 400]) {
    const base = sharp(src).resize(w, w, { fit: "cover" });
    await base.clone().webp({ quality: 84, alphaQuality: 90 }).toFile(`${OUT}${who}-face-${w}.webp`);
    await base.clone().avif({ quality: 58 }).toFile(`${OUT}${who}-face-${w}.avif`);
  }
}
for (const f of fs.readdirSync(OUT)) console.log(f, fs.statSync(OUT + f).size);
