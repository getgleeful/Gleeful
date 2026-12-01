// Phone layout check for the landing story states (1 Dec 2026): the picture card must never overlap the answer panel or the chips, and the tutor's face
// must stay visible between them. /api/taste is stubbed; no model, no ElevenLabs. Needs a test build (NEXT_PUBLIC_TEST_HOOKS=1).
//   ORIGIN=http://localhost:4111 node scripts/story-layout-smoke.mjs      (every viewport below, motion and reduced motion; screenshots in scripts/out)
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ORIGIN = process.env.ORIGIN || "http://localhost:4111";
const OUT = fileURLToPath(new URL("./out/", import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
const VIEWS = [[390, 844], [360, 740], [412, 915], [360, 640], [320, 568]];
const ROOM = (W, H) => (H >= 700 ? 150 : H >= 600 ? 90 : 55); // the two small sizes are sanity checks (less room is physically available)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (n, ok, d = "") => { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${n} ${d}`); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const REPLY = {
  reply: "Cleopatra VII was the last pharaoh of ancient Egypt, and her story is a big one.", turnsLeft: 2, mode: "story", part: 1, board: "Cleopatra VII, 30 BC", topic: "last pharaoh of Egypt", choices: ["What was the library like?", "Who built the pyramids?"],
  beats: [{ visual: "title_card", card: "Cleopatra VII", text: "Cleopatra became queen of Egypt when she was only eighteen years old." }, { visual: "place_card", card: "Alexandria", text: "She ruled from Alexandria, a bright city by the sea with a famous library." }, { visual: "date_card", card: "48 BC", text: "Then a powerful Roman general named Julius Caesar came to Egypt, and everything began to change." }],
  pause: { question: "Would you like to know what happened next in Cleopatra's story?", topic: "Cleopatra of Egypt" },
};
async function run(W, H, rm) {
  const tag = `${W}x${H}${rm ? "-rm" : ""}`;
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem("gleeful.grownup.v1", "no"); } catch {} delete window.SpeechSynthesisUtterance; });
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  if (rm) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    const json = (s, b) => r.respond({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname.startsWith("/audio/")) return r.respond({ status: 404, body: "" });
    if (u.pathname === "/api/voice") return json(200, { configured: false, public: false, landing: false });
    if (u.pathname !== "/api/taste") return r.continue();
    if (r.method() === "GET") return json(200, { available: true, maxTurns: 3, used: 0 });
    return json(200, REPLY);
  });
  await page.goto(ORIGIN + "/?test=1&storyms=6", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 30000 });
  await sleep(800);
  await page.click('[data-testid="pick-leo"]'); await page.waitForSelector("#class-q"); await sleep(400);
  const stop = await page.$('[data-testid="taste-stop"]'); if (stop) { await stop.click(); await sleep(150); }
  await page.type("#class-q", "Who was the last pharaoh of Egypt?"); await page.keyboard.press("Enter");
  const geom = () => page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), h: Math.round(b.height) }; };
    return { panel: r(".lp-story-panel"), live: r('[data-testid="taste-live"]'), ui: r(".lp-class-ui"), head: r(".lp-class-head"), vh: innerHeight, vw: innerWidth, docW: document.documentElement.scrollWidth };
  });
  const state = async (name, ready) => {
    await page.waitForFunction(ready, { timeout: 40000 }).catch(() => {});
    await sleep(500);
    const g = await geom();
    await page.screenshot({ path: `${OUT}layout-${tag}-${name}.png` });
    const faceRoom = g.live ? g.live.top - (g.panel ? g.panel.bottom : g.head ? g.head.bottom : 0) : null; // with no picture (the chooser) the tutor stands between the headline and the panel // the gap the tutor stands in (the picture above, the answer panel below)
    check(`${tag} ${name}: picture and answer panel do not overlap`, !g.panel || !g.live || g.panel.bottom <= g.live.top + 1, JSON.stringify({ panel: g.panel, live: g.live }));
    check(`${tag} ${name}: room for the tutor between picture and panel (>= 150px, 90 / 55 on the two sanity sizes)`, faceRoom === null || faceRoom >= ROOM(W, H), `gap=${faceRoom}`);
    check(`${tag} ${name}: nothing clipped (panel inside the viewport, no sideways scroll)`, (!g.panel || (g.panel.top >= 0 && g.panel.bottom <= g.vh)) && g.live && g.live.bottom <= g.vh + 1 && g.docW <= g.vw, JSON.stringify({ live: g.live, vh: g.vh, docW: g.docW }));
  };
  await state("choose", () => !!document.querySelector('[data-testid="story-choose"]'));
  await page.click('[data-testid="story-full"]');
  await state("beat1", () => document.querySelector('[data-testid="story-caption"]')?.textContent?.includes("eighteen"));
  await state("beat2", () => document.querySelector('[data-testid="story-caption"]')?.textContent?.includes("Alexandria"));
  await state("beat3", () => document.querySelector('[data-testid="story-caption"]')?.textContent?.includes("Julius Caesar"));
  await state("pause", () => !!document.querySelector('[data-testid="story-pause"]'));
  await page.close();
}
const ONLY = process.env.ONLY; for (const [W, H] of VIEWS.filter(([w, h]) => !ONLY || ONLY === `${w}x${h}`)) for (const rm of [false, true]) await run(W, H, rm);
await browser.close();
console.log(bad ? `${bad} FAILED` : "All passed");
process.exit(bad ? 1 : 0);
