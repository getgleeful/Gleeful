// Trims the rendered cut-outs (/tmp/cutouts/<who>.png + .json), writes AVIF and WebP at two widths to public/assets/landing/,
// and writes src/components/landing/cutouts.ts (file names, sizes, where the leaning hand is). Dev tool; run after render.mjs.
import sharp from "sharp";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = `${ROOT}public/assets/landing/`;
fs.mkdirSync(OUT, { recursive: true });
const WIDTHS = [300, 600];
const cfg = {};
for (const who of ["leo", "mia"]) {
  const src = `/tmp/cutouts/${who}.png`, meta = JSON.parse(fs.readFileSync(`/tmp/cutouts/${who}.json`, "utf8"));
  const { info } = await sharp(src).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
  const left = -info.trimOffsetLeft, top = -info.trimOffsetTop, pad = 6;
  const box = { left: Math.max(0, left - pad), top: Math.max(0, top - pad) };
  box.width = Math.min(meta.W - box.left, info.width + pad * 2); box.height = Math.min(meta.H - box.top, info.height + pad * 2);
  const base = sharp(src).extract(box);
  const ratio = box.height / box.width;
  for (const w of WIDTHS) {
    const r = base.clone().resize({ width: w });
    await r.clone().webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(`${OUT}${who}-wave-${w}.webp`);
    await r.clone().avif({ quality: 60, effort: 6 }).toFile(`${OUT}${who}-wave-${w}.avif`);
  }
  cfg[who] = { base: `/assets/landing/${who}-wave`, widths: WIDTHS, ratio: Number(ratio.toFixed(4)),
    hand: [Number(((meta.hand[0] - box.left) / box.width * 100).toFixed(1)), Number(((meta.hand[1] - box.top) / box.height * 100).toFixed(1))] };
  console.log(who, box, cfg[who]);
}
fs.writeFileSync(`${ROOT}src/components/landing/cutouts.ts`, `/**
 * The plan-card cut-outs (ASSET_LICENSES.md "Landing tutor cut-outs"): Leo and Mia, rendered from OUR GLB rigs by
 * scripts/teacher-cutouts (render.mjs + encode.mjs; generated file, do not edit by hand). Swappable: replace the files and re-run encode.mjs.
 * \`hand\` = where the leaning hand sits, in % of the image (x, y): the page puts the card's top corner there.
 */
export const CUTOUTS = ${JSON.stringify(cfg, null, 2)} as const;
export type CutoutId = keyof typeof CUTOUTS;
`);
