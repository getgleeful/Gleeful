// Renders the landing cut-outs from OUR GLB rigs (dev tool, not shipped). Free: local headless Chrome, no generation service.
//   npx vite build --config scripts/teacher-cutouts/vite.config.mjs && node scripts/teacher-cutouts/render.mjs [who=leo] [query...]
// Serves /tmp/cutout-build plus public/ on a free local port, screenshots the transparent canvas, trims it, writes PNG to /tmp/cutouts/.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg" };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const f = u === "/" ? "/tmp/cutout-build/index.html" : u === "/view" ? "/tmp/cutout-build/view.html" : u.startsWith("/assets/characters/") ? path.join(ROOT, "public", u) : path.join("/tmp/cutout-build", u);
  if (!f.startsWith("/tmp/cutout-build") && !f.startsWith(path.join(ROOT, "public"))) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(b); });
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const jobs = process.argv.slice(2).length ? [process.argv.slice(2).join("&")] : ["who=leo", "who=mia"];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
fs.mkdirSync("/tmp/cutouts", { recursive: true });
for (const q of jobs) {
  const p = new URLSearchParams(q);
  const W = Number(p.get("w") || 900), H = Number(p.get("h") || 1400);
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.error("pageerror", String(e)));
  await page.goto(`http://127.0.0.1:${port}/${p.get("page") || ""}?${q}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__done, { timeout: 120000 });
  const err = await page.evaluate(() => window.__err);
  if (err) { console.error(err); process.exitCode = 1; continue; }
  const data = await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"));
  const out = `/tmp/cutouts/${p.get("tag") || p.get("who") || "leo"}.png`;
  fs.writeFileSync(out, Buffer.from(data.split(",")[1], "base64"));
  fs.writeFileSync(out.replace(/\.png$/, ".json"), JSON.stringify(await page.evaluate(() => window.__meta)));
  console.log("wrote", out);
  await page.close();
}
await browser.close(); srv.close();
