// Pictures for the "show it" kit: one small cut-out per thing in src/lib/kit/things.ts, rendered from OUR shipped GLB of it.
// Dev tool, not shipped; free (local headless Chrome, no generation service).
//   npx vite build --config scripts/teacher-cutouts/vite.config.mjs    # builds the render harness (animals.html)
//   node scripts/kit/render-sprites.mjs [id ...]                       # all things, or only the ids given
// Writes public/assets/kit/<id>.webp (256 px square, transparent). Each must stay <= 40 KB (tests/kit.test.ts).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import sharp from "sharp";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const things = [...fs.readFileSync(`${ROOT}src/lib/kit/things.ts`, "utf8").matchAll(/^\s*T\("([a-z_]+)",\s*"[^"]+",\s*"([A-Za-z0-9_]+)"/gm)].map((m) => ({ id: m[1], asset: m[2] }));
const manifest = fs.readFileSync(`${ROOT}src/lib/assets/manifest.ts`, "utf8");
const fileOf = (asset) => manifest.match(new RegExp(`id: "${asset}"[^}]*file: "([^"]+)"`))?.[1];
const only = process.argv.slice(2);
const jobs = things.filter((t) => !only.length || only.includes(t.id));
/** A turn that shows each thing at its best (degrees about the vertical axis). Default -25. */
const TURN = { clock: 0, alarm_clock: -10, compass: 0, bookshelf: -15, planets: 0, butterfly: -35, whale: -40, shark: -40, rocket: -10 };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".css": "text/css" };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f;
  if (u === "/") f = "/tmp/cutout-build/animals.html";
  else if (u.startsWith("/animals/")) { const t = things.find((x) => `${x.id}.glb` === path.basename(u)); const rel = t && fileOf(t.asset); if (!rel) { res.writeHead(404); return res.end(); } f = `${ROOT}public/assets/${rel}`; }
  else f = path.join("/tmp/cutout-build", u);
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(b); });
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
fs.mkdirSync(`${ROOT}public/assets/kit`, { recursive: true });
for (const t of jobs) {
  const page = await browser.newPage();
  await page.setViewport({ width: 640, height: 640, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/?name=${t.id}&w=640&h=640&ry=${TURN[t.id] ?? -25}&rx=8&cy=0.12&fit=0.9`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__done, { timeout: 180000 });
  const err = await page.evaluate(() => window.__err);
  if (err) { console.error(t.id, err); process.exitCode = 1; await page.close(); continue; }
  const data = await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"));
  const out = `${ROOT}public/assets/kit/${t.id}.webp`;
  // Trim the empty border, then pad to a square so every thing sits the same way on the table.
  const trimmed = await sharp(Buffer.from(data.split(",")[1], "base64")).trim().toBuffer({ resolveWithObject: true });
  const side = Math.max(trimmed.info.width, trimmed.info.height);
  // Two steps on purpose: sharp always resizes BEFORE it extends, so one pipeline would crop the picture.
  const square = await sharp(trimmed.data).extend({ top: side - trimmed.info.height, bottom: 0, left: Math.floor((side - trimmed.info.width) / 2), right: Math.ceil((side - trimmed.info.width) / 2), background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp(square).resize(256, 256).webp({ quality: 82, alphaQuality: 90 }).toFile(out);
  console.log(t.id, fs.statSync(out).size);
  await page.close();
}
await browser.close(); srv.close();
