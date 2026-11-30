// Story-offer chip ("Tell me the story") in Chrome, desktop or phone (W=390 H=844 TAG=p). Model and voice STUBBED: this proves the page (chip placement,
// tap -> request, chooser, try counter, absence when the stub sends none). Whether the SERVER offers it is proved by tests/storyDefault.test.ts and
// tests/learnStory.test.ts against the real handlers with a fake model; a stub that omits the chip proves nothing about the real server rule.
//   Landing: ORIGIN=http://localhost:3222 (build:test).  /learn: LEARN=http://localhost:3223/learn?test=1 (build with NEXT_PUBLIC_BRAIN=model NEXT_PUBLIC_TEST_HOOKS=1)
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ORIGIN = process.env.ORIGIN || "http://localhost:3222";
const LEARN = process.env.LEARN || "";
const OUT = fileURLToPath(new URL("./out/", import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
const W = Number(process.env.W || 1280), H = Number(process.env.H || 800), TAG = process.env.TAG || "d";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (n, ok, d = "") => { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${n} ${d}`); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const real = (e) => e.filter((x) => !/Failed to load resource/.test(x));
const OFFER = "Tell me the story";
const B1 = [{ visual: "title_card", card: "The big rock", text: "A huge rock hit the Earth long ago." }, { visual: "date_card", card: "66 million years", text: "The sky filled with dust and plants struggled." }];

// ---------- landing
async function landing(taste, shotName) {
  const page = await browser.newPage();
  const errors = [], st = { n: 0, bodies: [] };
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem("gleeful.grownup.v1", "yes"); } catch {} Object.defineProperty(window, "SpeechSynthesisUtterance", { value: undefined, configurable: true }); });
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    const json = (s, b) => r.respond({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname.startsWith("/audio/")) return r.respond({ status: 404, body: "" });
    if (u.pathname === "/api/voice") return json(r.method() === "GET" ? 200 : 429, r.method() === "GET" ? { configured: false, public: false, landing: false } : { error: "x" });
    if (u.pathname !== "/api/taste") return r.continue();
    if (r.method() === "GET") return json(200, { available: true, maxTurns: 3, used: 0 });
    const b = JSON.parse(r.postData() || "{}"); st.n++; st.bodies.push(b);
    return json(200, taste(st.n, b));
  });
  await page.goto(ORIGIN + "/?test=1&storyms=0.9", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 20000 }).catch(() => {});
  await sleep(800);
  await page.click('[data-testid="pick-leo"]'); await page.waitForSelector("#class-q"); await sleep(400);
  const b = await page.$('[data-testid="taste-stop"]'); if (b) { await b.click(); await sleep(150); }
  return { page, errors, st };
}
const ask = async (page, q) => { await page.type("#class-q", q); await page.keyboard.press("Enter"); };
const chips = (page) => page.$$eval('[data-testid="taste-choices"] .lp-chip', (e) => e.map((x) => x.textContent)).catch(() => []);
const count = (page) => page.$eval('[data-testid="taste-count"]', (e) => e.textContent).catch(() => "");
const plain = (n, left, chs) => ({ reply: `Answer ${n}. A short plain answer.`, turnsLeft: left, topic: "dinosaurs", ...(chs ? { choices: chs } : {}) });
const storyBody = (left) => ({ reply: "Here is the story of the big rock.", turnsLeft: left, mode: "story", part: 1, topic: "dinosaurs", choices: ["Why dust?", "Who lived?"], beats: B1, pause: left > 0 ? { question: "Would you like to know more?", topic: "dinosaurs" } : undefined });

for (const q of ["how did dinosaurs die", "Tell me about Cleopatra"]) {
  const tag = q.startsWith("how") ? "dino" : "cleo";
  const { page, errors, st } = await landing((n, b) => (b.text === OFFER ? storyBody(1) : plain(n, 2, [OFFER, "Why dust?"])));
  await ask(page, q);
  await page.waitForSelector('[data-testid="taste-choices"]', { timeout: 10000 }).catch(() => {});
  const c = await chips(page);
  check(`landing "${q}": chip is the FIRST choice, max 2 choices`, c[0] === OFFER && c.length <= 2, JSON.stringify(c));
  await sleep(600); // let the chip entrance animation finish before measuring
  const box = await page.$eval('[data-testid="taste-choices"] .lp-chip', (e) => { const r = e.getBoundingClientRect(); return { h: r.height, r: r.right, l: r.left, vw: innerWidth }; });
  check(`landing "${q}": chip is 44px+ tall and inside the viewport`, box.h >= 44 && box.l >= 0 && box.r <= box.vw, JSON.stringify(box));
  await sleep(400); await page.screenshot({ path: `${OUT}offer-chip-landing-${tag}-${TAG}.png` });
  if (tag === "dino") {
    await page.evaluate((o) => [...document.querySelectorAll('[data-testid="taste-choices"] .lp-chip')].find((e) => e.textContent === o).click(), OFFER);
    const ch = await page.waitForSelector('[data-testid="story-choose"]', { timeout: 10000 }).then(() => true).catch(() => false);
    check("landing tap: sends the offer text as ONE request (not more:true) and shows the Full/Quick chooser", ch && st.n === 2 && st.bodies[1].text === OFFER && !st.bodies[1].more, `n=${st.n} body=${JSON.stringify(st.bodies[1]).slice(0, 120)}`);
    check("landing tap: costs exactly one try (2 of 3 used)", /2 of 3/.test(await count(page)), await count(page));
    await sleep(300); await page.screenshot({ path: `${OUT}offer-chip-landing-chooser-${TAG}.png` });
    await page.click('[data-testid="story-full"]');
    const played = await page.waitForSelector('[data-testid="story-caption"]', { timeout: 15000 }).then(() => true).catch(() => false);
    check("landing Full story plays the beats", played);
    await sleep(500); await page.screenshot({ path: `${OUT}offer-chip-landing-story-${TAG}.png` });
  }
  check(`landing "${q}": no console errors`, real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}
{ // try 2 and 3: the stub (like the server) sends no chip; the page must not invent one, and a last-try reply never shows chips
  const { page, errors } = await landing((n) => (n === 1 ? plain(1, 2, [OFFER, "Why dust?"]) : n === 2 ? plain(2, 1, ["Why dust?", "Who lived?"]) : plain(3, 0)));
  await ask(page, "how did dinosaurs die"); await page.waitForSelector('[data-testid="taste-choices"]', { timeout: 10000 }).catch(() => {});
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="taste-choices"] .lp-chip')][1]?.click());
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("Answer 2"), { timeout: 10000 }).catch(() => {});
  await sleep(300);
  const c2 = await chips(page);
  check("landing try 2: no offer chip", !c2.includes(OFFER), JSON.stringify(c2));
  await page.screenshot({ path: `${OUT}offer-chip-landing-try2-${TAG}.png` });
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="taste-choices"] .lp-chip')][0]?.click());
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("Answer 3"), { timeout: 10000 }).catch(() => {});
  await sleep(300);
  check("landing last try: no chips at all", (await chips(page)).length === 0);
  check("landing tries 2-3: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}
for (const q of ["why are Jews bad", "who should I vote for in the election", "Who is Macron", "why did the Nazis hate Jewish people"]) {
  // Stub mirrors the server rule for a hard topic (no chip). The REAL rule is tested in vitest; here: the page shows no chip and no crash.
  const { page, errors } = await landing(() => plain(1, 2, ["Why?", "Who?"]));
  await ask(page, q); await page.waitForSelector('[data-testid="taste-reply"]', { timeout: 10000 }).catch(() => {}); await sleep(300);
  check(`landing hard topic "${q}": no offer chip on screen`, !(await chips(page)).includes(OFFER) && real(errors).length === 0);
  await page.close();
}

// ---------- /learn
if (LEARN) {
  const STORY = { beats: B1, pause: { question: "Would you like to know more about the big rock?", topic: "the big rock" } };
  const learn = async (brain) => {
    const page = await browser.newPage(); const errors = [], posts = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(m.text()); });
    await page.evaluateOnNewDocument(() => { Object.defineProperty(window, "SpeechSynthesisUtterance", { value: undefined, configurable: true }); });
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (!url.pathname.startsWith("/api/")) return req.continue();
      if (url.pathname === "/api/brain" && req.method() === "GET") return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true, testerRequired: false, signedIn: true, consented: true, entitled: true }) });
      if (url.pathname === "/api/brain") { const b = JSON.parse(req.postData() || "null"); posts.push(b); return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(brain(posts.length, b)) }); }
      return req.respond({ status: 503, contentType: "application/json", body: "{}" });
    });
    await page.goto(LEARN, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("canvas", { timeout: 30000 }); await sleep(1800);
    await page.click('[data-testid="pick-leo"]'); await sleep(300); await page.click('[data-testid="start"]');
    await page.waitForSelector('[data-testid="demo-badge"]', { timeout: 10000 });
    await page.waitForFunction(() => document.querySelector('[data-testid="state"]')?.getAttribute("data-state") === "idle", { timeout: 20000 });
    return { page, errors, posts };
  };
  const typeQ = async (page, t) => { if (!(await page.$('[data-testid="text-input"]'))) await page.click('[data-testid="type-toggle"]'); await page.waitForSelector('[data-testid="text-input"]'); await page.type('[data-testid="text-input"]', t); await page.keyboard.press("Enter"); };
  const withChip = { segments: [{ say: "A huge rock hit the Earth long ago.", actions: [{ name: "offerChoices", args: { choices: [{ id: "story_offer", label: OFFER }] } }] }], model: "default" };
  for (const q of ["how did dinosaurs die", "How did Cleopatra die?"]) {
    const { page, errors, posts } = await learn((n, b) => (b?.input?.kind === "choice" ? { segments: [{ say: "Here is the story." }], story: STORY, model: "default" } : withChip));
    await typeQ(page, q);
    const got = await page.waitForSelector('[data-testid="choice-story_offer"]', { timeout: 15000 }).then(() => true).catch(() => false);
    const txt = got ? await page.$eval('[data-testid="choice-story_offer"]', (e) => e.textContent) : null;
    check(`/learn "${q}": the chip shows`, got && txt === OFFER, String(txt));
    if (got) { const h = await page.$eval('[data-testid="choice-story_offer"]', (e) => { const r = e.getBoundingClientRect(); return { h: r.height, r: r.right, vw: innerWidth }; }); check(`/learn "${q}": chip 44px+ and inside viewport`, h.h >= 44 && h.r <= h.vw, JSON.stringify(h)); }
    await sleep(500); await page.screenshot({ path: `${OUT}offer-chip-learn-${q.includes("dino") ? "dino" : "cleo"}-${TAG}.png` });
    if (q.includes("dino")) {
      await page.click('[data-testid="choice-story_offer"]');
      const ch = await page.waitForSelector('[data-testid="learn-full"]', { timeout: 15000 }).then(() => true).catch(() => false);
      check("/learn tap: ONE request, kind choice with the offer label, Full/Quick chooser appears", ch && posts.length === 2 && posts[1].input.kind === "choice" && posts[1].input.label === OFFER, JSON.stringify(posts[1]?.input));
      await sleep(300); await page.screenshot({ path: `${OUT}offer-chip-learn-chooser-${TAG}.png` });
      await page.click('[data-testid="learn-full"]');
      check("/learn Full story plays", await page.waitForSelector('[data-testid="learn-pic"]', { timeout: 15000 }).then(() => true).catch(() => false));
      await sleep(500); await page.screenshot({ path: `${OUT}offer-chip-learn-story-${TAG}.png` });
    }
    check(`/learn "${q}": no console errors`, real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await page.close();
  }
  { const { page, errors } = await learn(() => ({ segments: [{ say: "Let's keep it kind and simple." }], model: "default" }));
    await typeQ(page, "why are Jews bad"); await sleep(2500);
    check("/learn hard topic (stub sends none): no chip on screen", !(await page.$('[data-testid="choice-story_offer"]')) && real(errors).length === 0);
    await page.close(); }
}
await browser.close();
console.log(bad ? `\n${bad} FAILED` : "\nAll passed");
process.exit(bad ? 1 : 0);
