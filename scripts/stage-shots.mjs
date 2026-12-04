// Screenshots of every beat of the one-stage landing, plus /pricing (designer pass; looks, not behaviour). One Chrome at a time.
//   ORIGIN=http://localhost:3338 node scripts/stage-shots.mjs      Knobs: SIZES ("1440x900,390x844"), RM=1, NOJS=1, STUB=live|off, PREFIX (default stage)
// Output: scripts/out/<PREFIX>-<w>x<h>[-rm][-nojs]-b<n>.png (and -pricing.png). /api/taste and /api/voice are stubbed. Software rendering: never fps.
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ORIGIN = process.env.ORIGIN || "http://localhost:3338";
const SIZES = (process.env.SIZES || "1440x900,390x844").split(",").map((s) => s.split("x").map(Number));
const RM = process.env.RM === "1", NOJS = process.env.NOJS === "1", STUB = process.env.STUB || "live", PREFIX = process.env.PREFIX || "stage";
const OUT = fileURLToPath(new URL("./out/", import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
for (const [w, h] of SIZES) {
  const tag = `${PREFIX}-${w}x${h}${RM ? "-rm" : ""}${NOJS ? "-nojs" : ""}`;
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: w < 700, hasTouch: w < 700 });
  if (RM) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  if (NOJS) await page.setJavaScriptEnabled(false);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    const json = (body) => r.respond({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (u.pathname === "/api/voice") return json({ configured: false, public: false, landing: false });
    if (u.pathname === "/api/taste" && r.method() === "GET") return json(STUB === "off" ? { available: false, maxTurns: 3 } : { available: true, maxTurns: 3, used: 0 });
    return r.continue();
  });
  await page.goto(ORIGIN + "/" + (process.env.Q ? `?${process.env.Q}` : ""), { waitUntil: "domcontentloaded", timeout: 60000 });
  await sleep(NOJS ? 1500 : 7000);
  for (const [n, id] of [[1, "beat-hello"], [2, "beat-past"], [3, "beat-math"], [4, "beat-safe"], [5, "beat-cost"]]) {
    await page.evaluate((id) => { const el = document.getElementById(id); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY); }, id);
    await sleep(n === 1 ? 600 : 1600);
    await page.screenshot({ path: `${OUT}${tag}-b${n}.png` });
    const info = await page.evaluate(() => ({ beat: document.querySelector("[data-stage]")?.dataset.beat, pin: document.querySelector(".lp")?.classList.contains("lp-pin"), cur: document.querySelector('.lp-stepper [aria-current="step"]')?.textContent }));
    console.log(tag, `b${n}`, JSON.stringify(info));
  }
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await sleep(800);
  await page.screenshot({ path: `${OUT}${tag}-end.png` });
  await page.goto(ORIGIN + "/pricing", { waitUntil: "domcontentloaded" });
  await sleep(1500);
  await page.screenshot({ path: `${OUT}${tag}-pricing.png` });
  await page.close();
}
await browser.close();
console.log(errors.length ? `ERRORS:\n${errors.slice(0, 6).join("\n")}` : "no console errors");
