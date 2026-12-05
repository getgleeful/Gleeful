// Field-trip sprites (landing): trims the renders of OUR GLBs and writes AVIF + WebP to public/assets/landing/trip/, plus src/components/landing/trip/sprites.ts.
// Dev tool, not shipped. Sources: /tmp/animals/{palm,sphinx2,basket2}.png (render-animals.mjs with ANIMALS_DIR=public/assets/scenes/egypt) and
// /tmp/cutouts/mia-stand.png (render.mjs who=mia&lean=0&wave=0). Also writes the paper-grain tile (generated noise, no outside source).
import sharp from "sharp";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = `${ROOT}public/assets/landing/trip/`;
fs.mkdirSync(OUT, { recursive: true });
const JOBS = [
  { id: "palm", src: "/tmp/animals/palm.png", widths: [260, 520] },
  { id: "sphinx", src: "/tmp/animals/sphinx2.png", widths: [220, 440] },
  { id: "basket", src: "/tmp/animals/basket2.png", widths: [160, 320] },
  { id: "mia", src: "/tmp/cutouts/mia-stand.png", widths: [260, 520] },
  // Hosts: Leo and Mia talking in the scenes (render.mjs: lean=1&tilt=0&wave=0&lh=soft&w=1300&lr=0&lo=0.36&ld=0.3&lf=0.3 plus lp=0.3 (Leo) or lp=0 (Mia) = a relaxed arm lowered toward the scene, elbow a little bent, wrist straight. Do NOT turn the palm with lr on the 5 Dec 2026 models: the wrist skin pinches ("broken wrist"). Leo in space: lean=0&wave=1&helmet=1&wo=0.3&wu=0.3&wf=0.15&roll=0 = a plain wave.)
  { id: "leoPoint", src: "/tmp/cutouts/leo-point.png", widths: [300, 600], keep: true },
  { id: "leoSpace", src: "/tmp/cutouts/leo-space.png", widths: [220, 440], keep: true },
  { id: "miaPoint", src: "/tmp/cutouts/mia-point.png", widths: [300, 600], keep: true },
  { id: "miaTalk", src: "/tmp/cutouts/mia-talk.png", widths: [320, 640], keep: true },
];
const cfg = {};
for (const j of JOBS) {
  if (!fs.existsSync(j.src)) { const old = JSON.parse(fs.existsSync(`${ROOT}scripts/teacher-cutouts/sprites.cache.json`) ? fs.readFileSync(`${ROOT}scripts/teacher-cutouts/sprites.cache.json`, "utf8") : "{}")[j.id]; if (old) { cfg[j.id] = old; continue; } throw new Error(`missing ${j.src}`); } // a source not re-rendered this time keeps its shipped files
  const { info } = await sharp(j.src).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
  const meta = await sharp(j.src).metadata();
  const pad = 4, left = Math.max(0, -info.trimOffsetLeft - pad), top = Math.max(0, -info.trimOffsetTop - pad);
  const box = { left, top, width: Math.min(meta.width - left, info.width + pad * 2), height: Math.min(meta.height - top, info.height + pad * 2) };
  for (const w of j.widths) {
    const r = sharp(j.src).extract(box).resize({ width: w });
    await r.clone().webp({ quality: 80, alphaQuality: 88, effort: 6 }).toFile(`${OUT}${j.id}-${w}.webp`);
    await r.clone().avif({ quality: 58, effort: 6 }).toFile(`${OUT}${j.id}-${w}.avif`);
  }
  cfg[j.id] = { base: `/assets/landing/trip/${j.id}`, widths: j.widths, ratio: Number((box.height / box.width).toFixed(4)) };
}
// Paper grain: 160px tile of soft monochrome noise, mid grey so `mix-blend-mode: soft-light` adds texture without shifting colour.
const N = 160, px = Buffer.alloc(N * N * 4);
let seed = 20261205;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
for (let i = 0; i < N * N; i++) { const v = 128 + Math.round((rnd() + rnd() + rnd() - 1.5) * 70); px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.max(0, Math.min(255, v)); px[i * 4 + 3] = 255; }
await sharp(px, { raw: { width: N, height: N, channels: 4 } }).webp({ quality: 70 }).toFile(`${OUT}grain.webp`);
fs.mkdirSync(`${ROOT}src/components/landing/trip`, { recursive: true });
fs.writeFileSync(`${ROOT}src/components/landing/trip/sprites.ts`, `/** Field-trip sprites (ASSET_LICENSES.md "Field-trip sprites"): renders of our own GLBs by scripts/teacher-cutouts/encode-trip.mjs. Generated file. */
export const SPRITES = ${JSON.stringify(cfg, null, 2)} as const;
export type SpriteId = keyof typeof SPRITES;
`);
fs.writeFileSync(`${ROOT}scripts/teacher-cutouts/sprites.cache.json`, JSON.stringify(cfg));
console.log(cfg);
