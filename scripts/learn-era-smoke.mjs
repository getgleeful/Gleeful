// /learn era scene smoke (1 Dec 2026, derived from learn-story-smoke.mjs): opt-in rule, scene replaces the card picture, part 2 with another era, leave.
// Needs a build with NEXT_PUBLIC_BRAIN=model NEXT_PUBLIC_TEST_HOOKS=1; ORIGIN port is fixed at 3666 below. W=390 H=844 for phones.
// (original header) /learn story smoke: beats, pause, Yes, Not now, interrupt, check right/wrong, failed Yes, hostile story, late reply.
// The model is STUBBED at the network layer (every /api/* request is answered here; nothing reaches the server, no paid call).
// So this proves the browser side (validation, sequencing, UI states) and says NOTHING about the real model.
// Needs a build with NEXT_PUBLIC_BRAIN=model NEXT_PUBLIC_TEST_HOOKS=1. Usage: SMOKE_URL=http://localhost:4100/learn?test=1 node scripts/learn-story-smoke.mjs  (W=390 H=844 TAG=p for phone, RM=1 reduced motion)
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("./out/", import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
const W = Number(process.env.W || 1280), H = Number(process.env.H || 720), TAG = process.env.TAG || "d";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${detail}`); };

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
});

/** One fresh page. `brain(n, body)` returns { status, body, delay? } | "abort" for each POST /api/brain. */
async function open(brain, TARGET) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [], csp = [], posts = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(m.text()); if (/Content-Security-Policy|Refused/i.test(m.text())) csp.push(m.text()); });
  // No speech engine in the smoke: the voice is not what is tested here, and a silent timeline keeps the run short (each sentence lasts its reading time).
  await page.evaluateOnNewDocument(() => { Object.defineProperty(window, "SpeechSynthesisUtterance", { value: undefined, configurable: true }); });
  await page.evaluateOnNewDocument(() => { document.addEventListener("securitypolicyviolation", (e) => console.error(`Refused (CSP event): ${e.violatedDirective} ${e.blockedURI}`)); });
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  if (process.env.RM) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", async (req) => {
    const url = new URL(req.url());
    if (!url.pathname.startsWith("/api/")) return req.continue();
    if (url.pathname === "/api/brain" && req.method() === "GET")
      return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true, testerRequired: false, signedIn: true, consented: true, entitled: true }) });
    if (url.pathname === "/api/brain" && req.method() === "POST") {
      let body = null; try { body = JSON.parse(req.postData() || "null"); } catch {}
      posts.push(body);
      const r = brain(posts.length, body);
      if (r === "abort") return req.abort("internetdisconnected");
      if (r.delay) await sleep(r.delay);
      return req.respond({ status: r.status, contentType: "application/json", body: JSON.stringify(r.body) });
    }
    return req.respond({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "off_in_smoke" }) }); // voice, events, everything else: off
  });
  await page.goto(TARGET, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("canvas", { timeout: 30000 });
  await sleep(1800);
  await page.click('[data-testid="pick-leo"]');
  await sleep(300);
  await page.click('[data-testid="start"]');
  await page.waitForSelector('[data-testid="demo-badge"]', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="state"]')?.getAttribute("data-state") === "idle", { timeout: 20000 });
  return { page, errors, csp, posts, ctx };
}
const ask = async (page, text) => {
  if (!(await page.$('[data-testid="text-input"]'))) await page.click('[data-testid="type-toggle"]');
  await page.waitForSelector('[data-testid="text-input"]');
  await page.type('[data-testid="text-input"]', text);
  await page.keyboard.press("Enter");
};
const ph = (page) => page.evaluate(() => document.querySelector('[data-testid="learn-story"]')?.getAttribute("data-phase") ?? null);
const waitPhase = async (page, p, ms = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await ph(page)) === p) return true; await sleep(100); } return false; };
const era = (page) => page.evaluate(() => window.__era?.() ?? null);

const B = (text, props, cam) => ({ visual: "title_card", card: "Ancient Egypt", text, ...(props ? { props } : {}), ...(cam ? { cam } : {}) });
const STORY = { era: "egypt", beats: [B("We arrive by the great river, where a huge pyramid rises from the sand.", ["pyramid", "palm_tree"], "wide"), B("A pharaoh-style king watches from the road, and children carry baskets.", ["pharaoh", "basket"], "medium"), B("Look at the treasure chest people kept safe.", ["treasure_chest"])], pause: { question: "Would you like to know how they built the pyramids?", topic: "Ancient Egypt" } };
const STORY2 = { era: "rome", beats: [{ visual: "title_card", card: "Rome", text: "Now we jump to a busy city far away.", props: ["colosseum"] }, { visual: "date_card", card: "100 AD", text: "Streets were full of people and carts." }] };
const reply = (story) => ({ segments: [{ say: "Let us travel back to ancient Egypt." }], story, model: "default" });
const stub = (n, b) => (b?.input?.kind === "more" ? { status: 200, body: reply(STORY2), delay: 800 } : { status: 200, body: reply(STORY) });
async function scenario(tag, url, expectEra) {
  const r = await open(stub, url);
  const { page } = r;
  await ask(page, "tell me about ancient egypt");
  check(`${tag}: chooser shown`, await waitPhase(page, "choose"));
  await sleep(1500);
  await page.click('[data-testid="learn-full"]');
  await waitPhase(page, "beat");
  await sleep(expectEra ? 3500 : 1500);
  const e1 = await era(page);
  const pic = await page.$('[data-testid="learn-pic"]');
  if (expectEra) {
    check(`${tag}: 3D era scene is on, card picture replaced`, !!e1?.on && e1.era === "egypt" && !pic, JSON.stringify({ on: e1?.on, era: e1?.era, pic: !!pic }));
    check(`${tag}: pretend label visible`, !!(await page.$('[data-testid="era-label"]')));
  } else {
    check(`${tag}: default is OFF, the card picture shows`, (!e1 || !e1.on) && !!pic && !(await page.$('[data-testid="era-label"]')), JSON.stringify({ on: e1?.on, pic: !!pic }));
  }
  await sleep(400);
  await page.screenshot({ path: `${OUT}era-learn-${W}x${H}-${tag}-beat1.png` });
  if (await waitPhase(page, "pause", 60000)) {
    await sleep(500); await page.screenshot({ path: `${OUT}era-learn-${W}x${H}-${tag}-pause.png` });
    await page.click('[data-testid="learn-yes"]');
    await sleep(3500);
    const e2 = await era(page);
    check(`${tag}: part 2 names another era: nothing breaks (scene or cards, story continues)`, r.errors.length === 0, r.errors.slice(0, 2).join(" | ") + JSON.stringify({ on: e2?.on, era: e2?.era }));
    await page.screenshot({ path: `${OUT}era-learn-${W}x${H}-${tag}-part2.png` });
  } else check(`${tag}: reached the pause`, false);
  // closing the card / leaving: the scene goes away
  const x = await page.$('[data-testid="learn-story"] .widget-close'); if (x) await x.click();
  if (expectEra) { await page.waitForFunction(() => window.__era?.().on === false, { timeout: 30000 }).catch(() => {}); const e3 = await era(page); check(`${tag}: after the story the classroom is back, props disposed`, !!e3 && !e3.on && e3.props.length === 0, JSON.stringify({ on: e3?.on, props: e3?.props })); }
  check(`${tag}: no page errors, no CSP violations`, r.errors.length === 0 && r.csp.length === 0, r.errors.slice(0, 2).join(" | ") + r.csp.slice(0, 1).join(""));
  await r.ctx.close();
}
try {
  await scenario("default-off", (process.env.ORIGIN || "http://localhost:3666") + "/learn?test=1", false);
  await scenario("era-on", (process.env.ORIGIN || "http://localhost:3666") + "/learn?test=1&era=on", true);
} finally { await browser.close(); }
const bad = checks.filter((c) => !c.ok).length;
console.log(bad ? `${bad} FAILED` : "All passed");
process.exit(bad ? 1 : 0);
