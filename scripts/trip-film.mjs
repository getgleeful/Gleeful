// Field-trip filmstrip (look, not behaviour): scrolls the landing to a list of story positions and saves one frame for each, plus a contact sheet.
// Judge the page by LOOKING at these (docs/AGENT_LESSONS.md): seams, panel edges, a scene showing through, tutors twice, still scenery.
//   ORIGIN=http://localhost:3111 SIZE=1440x900 P=0,0.02,0.04 TAG=t1 node scripts/trip-film.mjs
// Knobs: ORIGIN, SIZE, P (comma list of story progress 0..0.48) or FROM/TO/N, TAG, COLS, THUMB (px wide), REVERSE=1 (visit the list backwards too),
// FLICK=1 (jump straight from the top to each position and back). Software rendering: looks only, never fps. /api/taste is stubbed.
import puppeteer from "puppeteer-core";
import sharp from "sharp";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ORIGIN = process.env.ORIGIN || "http://localhost:3111";
const [W, H] = (process.env.SIZE || "1440x900").split("x").map(Number);
const TAG = process.env.TAG || "film", COLS = Number(process.env.COLS || 4), THUMB = Number(process.env.THUMB || 480);
const END = 1;
let P = process.env.P ? process.env.P.split(",").map(Number) : (() => { const a = Number(process.env.FROM || 0), b = Number(process.env.TO || END), n = Number(process.env.N || 24); return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1)); })();
if (process.env.REVERSE === "1") P = [...P, ...[...P].reverse().slice(1)];
const OUT = fileURLToPath(new URL(`./out/${TAG}/`, import.meta.url));
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    const json = (body) => r.respond({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (u.pathname === "/api/voice") return json({ configured: false, public: false, landing: false });
    if (u.pathname === "/api/taste" && r.method() === "GET") return json({ available: true, maxTurns: 3, used: 0 });
    return r.continue();
  });
  await page.goto(ORIGIN + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await sleep(5000);
  const go = (p) => page.evaluate((p, END) => { const t = document.querySelector("[data-trip-track]"); const span = t.offsetHeight - innerHeight; window.scrollTo({ top: t.offsetTop + (span * p) / END, behavior: "instant" }); }, p, END);
  const files = [];
  for (let i = 0; i < P.length; i++) {
    if (process.env.FLICK === "1") { await go(0); await sleep(250); }
    await go(P[i]);
    await sleep(P[i] < 0.085 || P[i] > 0.86 ? 1100 : 350);
    const f = `${OUT}${String(i).padStart(3, "0")}-p${P[i].toFixed(4)}.png`;
    await page.screenshot({ path: f });
    const got = await page.evaluate(() => document.querySelector("[data-testid=trip-stage]")?.dataset.p);
    files.push({ f, p: P[i], got });
  }
  // contact sheet
  const th = Math.round((THUMB * H) / W), rows = Math.ceil(files.length / COLS), pad = 6, lab = 22;
  const comps = [];
  for (let i = 0; i < files.length; i++) {
    const x = pad + (i % COLS) * (THUMB + pad), y = pad + Math.floor(i / COLS) * (th + lab + pad);
    comps.push({ input: await sharp(files[i].f).resize({ width: THUMB }).toBuffer(), left: x, top: y + lab });
    comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${THUMB}" height="${lab}"><text x="2" y="16" font-family="monospace" font-size="15" fill="#fff">${i + 1}. p=${files[i].p.toFixed(4)} (${(files[i].p * 100).toFixed(1)}%)</text></svg>`), left: x, top: y });
  }
  await sharp({ create: { width: pad + COLS * (THUMB + pad), height: pad + rows * (th + lab + pad), channels: 3, background: "#222" } }).composite(comps).jpeg({ quality: 82 }).toFile(`${OUT}sheet.jpg`);
  console.log(`${files.length} frames -> ${OUT}sheet.jpg`, files.filter((x) => Math.abs(Number(x.got) - x.p) > 0.002).map((x) => `MISMATCH p=${x.p} got=${x.got}`).join(" "));
} finally { await browser.close(); }
if (errors.length) { console.log("console errors:", [...new Set(errors)].slice(0, 6).join(" | ")); process.exitCode = 1; }
