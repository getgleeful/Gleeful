// Trims the rendered animals (/tmp/animals/<name>.png from render-animals.mjs), writes AVIF + WebP at 2 widths to public/assets/landing/animals/
// and writes src/components/landing/animalFiles.ts (file names and ratios: the ONE place to swap a picture). Dev tool, not shipped.
//   node scripts/teacher-cutouts/encode-animals.mjs [frog croc cat camel]
import sharp from "sharp";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = `${ROOT}public/assets/landing/animals/`;
fs.mkdirSync(OUT, { recursive: true });
const NAMES = process.argv.slice(2).length ? process.argv.slice(2) : ["frog", "croc", "cat", "camel"]; // ibis was rendered and dropped (blue tail, wrong colours)
const WIDTHS = [220, 400];
const cfg = {};
for (const name of NAMES) {
  const src = `/tmp/animals/${name}.png`;
  const { info } = await sharp(src).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
  const meta = await sharp(src).metadata();
  const pad = 4, left = Math.max(0, -info.trimOffsetLeft - pad), top = Math.max(0, -info.trimOffsetTop - pad);
  const box = { left, top, width: Math.min(meta.width - left, info.width + pad * 2), height: Math.min(meta.height - top, info.height + pad * 2) };
  const base = sharp(src).extract(box);
  for (const w of WIDTHS) {
    const r = base.clone().resize({ width: w });
    await r.clone().webp({ quality: 80, alphaQuality: 88, effort: 6 }).toFile(`${OUT}${name}-${w}.webp`);
    await r.clone().avif({ quality: 58, effort: 6 }).toFile(`${OUT}${name}-${w}.avif`);
  }
  cfg[name] = { base: `/assets/landing/animals/${name}`, widths: WIDTHS, ratio: Number((box.height / box.width).toFixed(4)) };
  console.log(name, box, cfg[name]);
}
fs.writeFileSync(`${ROOT}src/components/landing/animalFiles.ts`, `/**
 * The backdrop animals (ASSET_LICENSES.md "Backdrop animal cut-outs"): renders of our own Tripo clay GLBs by scripts/teacher-cutouts
 * (render-animals.mjs + encode-animals.mjs; generated file, do not edit by hand). To swap a picture: replace the files in
 * public/assets/landing/animals/ (same names) or re-run the two scripts. Where each animal stands lives in animals.ts.
 */
export const ANIMAL_FILES = ${JSON.stringify(cfg, null, 2)} as const;
export type AnimalId = keyof typeof ANIMAL_FILES;
`);
