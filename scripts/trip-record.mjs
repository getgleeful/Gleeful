// Field-trip recording for review: steps the scroll position frame by frame and encodes the frames with ffmpeg.
// It is a frame-stepped capture in software rendering: it shows WHAT each scroll position looks like (seams, midpoints, reverse), never frame rate.
//   ORIGIN=http://localhost:3111 SIZE=1280x800 TAG=checkpoint node scripts/trip-record.mjs
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const ORIGIN = process.env.ORIGIN || "http://localhost:3111";
const [W, H] = (process.env.SIZE || "1280x800").split("x").map(Number);
const TAG = process.env.TAG || "trip", STEP = Number(process.env.STEP || 0.0016);
const OUT = fileURLToPath(new URL(`./out/rec-${TAG}/`, import.meta.url));
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (a, b, step) => { const o = []; if (a < b) for (let p = a; p < b; p += step) o.push(p); else for (let p = a; p > b; p -= step) o.push(p); o.push(b); return o; };
const hold = (p, n) => Array.from({ length: n }, () => p);
// classroom -> Egypt (pause at the midpoint), back up; then Egypt -> market (pause at the midpoint), back up; then a flick.
// The whole story, slowly, with a pause halfway through every transition; then a reverse scroll; then fast flicks.
const MID = [0.045, 0.1, 0.275, 0.312, 0.505, 0.55, 0.675, 0.715, 0.89, 0.915, 0.95];
const fwd = []; { let a = 0; for (const m of [...MID, 1]) { fwd.push(...run(a, m, STEP), ...hold(m, m === 1 ? 30 : 22)); a = m; } }
const STEP_BACK = Number(process.env.BACK || 0.006);
const PLAN = [...hold(0, 14), ...fwd, ...run(1, 0, STEP_BACK), ...hold(0, 14), ...[0.4, 0.62, 0.8, 0.2, 1, 0].flatMap((p) => hold(p, 18))];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage();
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
  let last = -1, prev = null;
  for (let i = 0; i < PLAN.length; i++) {
    const p = PLAN[i], f = `${OUT}${String(i).padStart(5, "0")}.jpg`;
    if (p === last && prev) { fs.copyFileSync(prev, f); continue; }
    const jump = Math.abs(p - last) > 0.02;
    await page.evaluate((p) => { const t = document.querySelector("[data-trip-track]"); window.scrollTo({ top: t.offsetTop + ((t.offsetHeight - innerHeight) * p) / 1, behavior: "instant" }); }, p);
    await sleep(p < 0.082 || p > 0.862 ? (jump ? 1000 : 260) : jump ? 300 : 70);
    await page.screenshot({ path: f, type: "jpeg", quality: 90 });
    last = p; prev = f;
  }
} finally { await browser.close(); }
const mp4 = fileURLToPath(new URL(`./out/gleeful-field-trip-${TAG}-${W}x${H}.mp4`, import.meta.url));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "24", "-i", `${OUT}%05d.jpg`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-movflags", "+faststart", mp4]);
console.log(PLAN.length, "frames ->", mp4, (fs.statSync(mp4).size / 1e6).toFixed(1) + " MB");
