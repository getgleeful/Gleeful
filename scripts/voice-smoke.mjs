// Recorded tutor lines in a real browser (needs a TEST build: window.__sound).
//   ORIGIN=http://localhost:3111 node scripts/voice-smoke.mjs      (SIZE=390x844 for the phone)
// Checks: nothing is fetched or played before the first tap; after it, each scene's line plays through the engine (Leo in Egypt and space, Mia at the market
// and the story), the music ducks while a line plays and comes back, sound-off is silent, reduced motion still works, and no call goes to a live service.
import puppeteer from "puppeteer-core";
const ORIGIN = process.env.ORIGIN || "http://localhost:3111";
const [W, H] = (process.env.SIZE || "1440x900").split("x").map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!cond) fails++; };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const open = async (rm = false) => {
  const page = await browser.newPage(), posts = [], errors = [], voiceReq = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  if (rm) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname.includes("/audio/landing/voice/")) voiceReq.push(u.pathname.split("/").pop());
    const json = (body) => r.respond({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (r.method() === "POST" && ["/api/taste", "/api/voice", "/api/brain"].includes(u.pathname)) { posts.push(u.pathname); return json({}); }
    if (u.pathname === "/api/voice") return json({ configured: false, public: false, landing: false });
    if (u.pathname === "/api/taste") return json({ available: true, maxTurns: 3, used: 0 });
    return r.continue();
  });
  await page.goto(ORIGIN + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await sleep(4500);
  return { page, posts, errors, voiceReq };
};
const go = (page, p) => page.evaluate((p) => { const t = document.querySelector("[data-trip-track]"); window.scrollTo({ top: t.offsetTop + (t.offsetHeight - innerHeight) * p, behavior: "instant" }); }, p);
const snd = (page) => page.evaluate(() => window.__sound.state());
/** Waits up to `ms` for the engine to be speaking `stem` (null: any line). */
const speaking = async (page, stem, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const s = await snd(page); if (s.voice && (!stem || s.voice === stem)) return s; await sleep(100); } return null; };
const quiet = async (page, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (!(await snd(page)).voice) return true; await sleep(150); } return false; };

try {
  const { page, posts, errors, voiceReq } = await open();
  ok("test hooks present (this must be a test build)", !!(await page.evaluate(() => window.__sound)));
  await go(page, 0.2); await sleep(900);
  // Voice files may be downloaded ahead (7 s after load, founder 5 Dec 2026); before the first tap nothing may play.
  ok("before the first tap: nothing speaking, engine not started", (await snd(page)).voice === null && !(await snd(page)).started && (await snd(page)).ctxState === "none");
  await go(page, 0.145); await sleep(300);
  const bubble = await page.$eval("[data-trip=say-egypt]", (e) => e.textContent);
  const firstStem = bubble.startsWith("One huge stone") ? "leo-egypt-line" : "leo-egypt-say2";
  await page.mouse.click(W / 2, H / 2); await sleep(600); // the first tap arms and starts the engine
  ok("the first tap starts the engine", (await snd(page)).started);
  // Egypt: Leo's first line (the page was already on it when the visitor tapped, so the tap speaks it)
  let s = await speaking(page, firstStem);
  ok("Egypt: the tap that starts the engine speaks the line already in Leo's bubble", !!s, s ? JSON.stringify({ voice: s.voice, master: s.master }) : JSON.stringify(await snd(page)).slice(0, 400));
  ok("while it plays the music ducks (master at the duck level)", !!s && s.master < 0.5, `master ${s && s.master}`);
  ok("it comes back up when the line ends", (await quiet(page)) && (await snd(page)).master === 1, `master ${(await snd(page)).master}`);
  // the stone's second line
  await go(page, 0.24); await sleep(500);
  ok("Egypt: after the stone has moved, Leo says the water-jar line", !!(await speaking(page, "leo-egypt-say2")));
  await quiet(page);
  // market: Mia says the first line, then nothing for the in-between counts, then the closing line
  await go(page, 0.34); await sleep(500);
  await go(page, 0.36); await sleep(500);
  ok("market: Mia's opening line plays", !!(await speaking(page, "mia-market-line")));
  await quiet(page);
  await go(page, 0.41); await sleep(700);
  ok("market: a count with no recording (shared out so far) plays nothing new", (await snd(page)).voice === null, JSON.stringify(await snd(page)).slice(0, 80));
  await go(page, 0.449); await sleep(600);
  ok("market: the closing line plays when all 12 are shared", !!(await speaking(page, "mia-market-end")));
  await quiet(page);
  // space: Leo names the phase after the trip starts
  await go(page, 0.56); await sleep(600);
  ok("space: on entering the scene Leo says the opening line", !!(await speaking(page, "leo-space-line")));
  await quiet(page);
  await go(page, 0.5855); await sleep(600);
  const phase = await page.$eval("[data-testid=trip-phase]", (e) => e.textContent);
  const slug = "leo-phase-" + phase.toLowerCase().replace(/\s+/g, "-");
  ok(`space: at the start of the orbit (${phase}) Leo says that phase's line`, !!(await speaking(page, slug)), slug);
  await quiet(page);
  await go(page, 0.58 + 0.5 * (0.652 - 0.58)); await sleep(700);
  ok("space: halfway round it is the New Moon line", !!(await speaking(page, "leo-phase-new-moon")));
  await quiet(page);
  // a fast flick through the phases stays quiet (settle time): nothing but the last one speaks
  const before = voiceReq.length;
  for (const t of [0.1, 0.2, 0.3, 0.4, 0.6, 0.7, 0.8]) { await go(page, 0.58 + t * (0.652 - 0.58)); await sleep(70); }
  await sleep(1200);
  const fresh = voiceReq.slice(before);
  ok("a flick through the phases fetches at most the settled line", fresh.length <= 2, fresh.join());
  await quiet(page);
  // story: Mia's hint, then the clue
  await go(page, 0.79); await sleep(900);
  ok("story: Mia's hint plays", !!(await speaking(page, "mia-story-say")));
  await quiet(page);
  await go(page, 0.856); await sleep(900);
  ok("story: Mia's clue plays after a moment to look", !!(await speaking(page, "mia-story-clue")));
  await quiet(page);
  // sound off: nothing speaks, nothing more is fetched
  await page.click("[data-testid=sound-toggle]"); await sleep(500);
  ok("sound off", (await snd(page)).enabled === false);
  const n0 = voiceReq.length;
  await go(page, 0.2); await sleep(1500); await go(page, 0.24); await sleep(1500);
  ok("sound off: no line plays and none is fetched", (await snd(page)).voice === null && voiceReq.length === n0);
  ok("nothing here sent a live question, started the mic or used a try", posts.length === 0, posts.join(","));
  ok("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await page.close();

  // reduced motion: the page is not pinned (stills), so no scroll-driven lines; the engine must still be quiet and error free
  const r = await open(true);
  await r.page.mouse.click(W / 2, H / 2); await sleep(800);
  await go(r.page, 0.3).catch(() => {}); await sleep(800);
  ok("reduced motion: no scroll-driven voice (the scenes are stills) and no errors", (await snd(r.page)).voice === null && r.errors.length === 0, r.errors.join(" | "));
  await r.page.close();
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : "all passed");
process.exitCode = fails ? 1 : 0;
