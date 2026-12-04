// Renders the backdrop animals from the raw Tripo GLBs (dev tool, not shipped; free, local headless Chrome).
//   npx vite build --config scripts/teacher-cutouts/vite.config.mjs && node scripts/teacher-cutouts/render-animals.mjs [name=frog&ry=20 ...]
// The GLBs (about 3.5 MB each, 100k triangles) live OUTSIDE the repo: ANIMALS_DIR (default /home/claude/tripo-batch/animals).
// Writes transparent PNGs to /tmp/animals/<tag|name>.png. encode-animals.mjs turns them into the shipped AVIF/WebP.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
const DIR = process.env.ANIMALS_DIR || "/home/claude/tripo-batch/animals";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".css": "text/css" };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const f = u === "/" ? "/tmp/cutout-build/animals.html" : u.startsWith("/animals/") ? path.join(DIR, path.basename(u)) : path.join("/tmp/cutout-build", u);
  if (!f.startsWith("/tmp/cutout-build") && !f.startsWith(DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(b); });
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const DEFAULT = ["name=frog&ry=-18", "name=croc&ry=-25", "name=cat&ry=-20", "name=camel&ry=-35", "name=ibis&ry=-30"];
const jobs = process.argv.slice(2).length ? [process.argv.slice(2).join("&")] : DEFAULT;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
fs.mkdirSync("/tmp/animals", { recursive: true });
for (const q of jobs) {
  const p = new URLSearchParams(q);
  const W = Number(p.get("w") || 700), H = Number(p.get("h") || 700);
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.error("pageerror", String(e)));
  await page.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__done, { timeout: 180000 });
  const err = await page.evaluate(() => window.__err);
  if (err) { console.error(err); process.exitCode = 1; continue; }
  const data = await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"));
  const out = `/tmp/animals/${p.get("tag") || p.get("name")}.png`;
  fs.writeFileSync(out, Buffer.from(data.split(",")[1], "base64"));
  console.log("wrote", out);
  await page.close();
}
await browser.close(); srv.close();
