// Landing screenshots for the designer pass (look, not behaviour; behaviour is scripts/landing-smoke.mjs).
// One Chrome at a time (2-core box). /api/taste is stubbed: "live" (default) or "off" (the resting state). No model or voice spend.
//   ORIGIN=http://localhost:3335 PREFIX=step1 node scripts/landing-shots.mjs
// Knobs: ORIGIN, PREFIX, SIZES ("1440x900,1280x800,390x844"), RM=1 (reduced motion), NOJS=1 (JavaScript off), STUB=live|off, Q (extra query, e.g. for=kids), FULL=1 (full-page shot too).
// Output: scripts/out/<PREFIX>-<w>x<h>[-rm][-nojs][-off][-full].png. Software rendering: looks only, never fps.
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const ORIGIN = process.env.ORIGIN || "http://localhost:3111";
const PREFIX = process.env.PREFIX || "lshot";
const SIZES = (process.env.SIZES || "1440x900,1280x800,390x844").split(",").map((s) => s.split("x").map(Number));
const RM = process.env.RM === "1", NOJS = process.env.NOJS === "1", STUB = process.env.STUB || "live", FULL = process.env.FULL === "1";
const Q = process.env.Q ? `?${process.env.Q}` : "";
const OUT = fileURLToPath(new URL("./out/", import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const errors = [];
try {
  for (const [w, h] of SIZES) {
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
    await page.goto(ORIGIN + "/" + Q, { waitUntil: "domcontentloaded", timeout: 60000 });
    await sleep(NOJS ? 800 : 4000);
    const tag = `${PREFIX}-${w}x${h}${RM ? "-rm" : ""}${NOJS ? "-nojs" : ""}${STUB === "off" ? "-off" : ""}${process.env.Q ? "-" + process.env.Q.replace(/[^a-z0-9]+/gi, "_") : ""}`;
    await page.screenshot({ path: `${OUT}${tag}.png` });
    if (FULL) await page.screenshot({ path: `${OUT}${tag}-full.png`, fullPage: true });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    console.log(`${tag}.png${FULL ? " (+full)" : ""}${wide ? "  WARN sideways scroll" : ""}`);
    await page.close();
  }
} finally {
  await browser.close();
}
if (errors.length) { console.log("console errors:", errors.slice(0, 5).join(" | ")); process.exitCode = 1; }
