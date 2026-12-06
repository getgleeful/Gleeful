// Landing smoke test (classroom landing) in headless Chrome. Server running, then:
//   ORIGIN=http://localhost:3111 node scripts/landing-smoke.mjs        (desktop)
//   ORIGIN=... W=390 H=844 TAG=lp-p node scripts/landing-smoke.mjs      (phone)
// The /api/taste AND /api/voice calls are stubbed (no model or ElevenLabs spend; .env.local may hold a real key). Software rendering: behaviour and screenshots, not fps.
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const ORIGIN = process.env.ORIGIN || "http://localhost:3111";
/** Extra query string for every page, e.g. QS=rig=glb to run the whole suite with the GLB teachers (add QS=rig=procedural for the escape hatch; the default is the GLB teachers). */
const QS = process.env.QS || "";
const OUT = fileURLToPath(new URL("./out/", import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
// Knobs: ORIGIN, QS, W, H, TAG, TEACHER=leo|mia (forces every pick; default keeps the usual Leo/Mia mix), RM=1 (every page with reduced motion), CHROME.
// A knob with a value this script cannot use fails loudly instead of being ignored.
const KNOWN = new Set(["ORIGIN", "QS", "W", "H", "TAG", "TEACHER", "RM", "CHROME"]);
const bad = [];
if (process.env.TEACHER && !["leo", "mia"].includes(process.env.TEACHER)) bad.push(`TEACHER=${process.env.TEACHER} (use leo or mia)`);
if (process.env.RM && !["0", "1"].includes(process.env.RM)) bad.push(`RM=${process.env.RM} (use 0 or 1)`);
for (const k of ["W", "H"]) if (process.env[k] && !(Number(process.env[k]) > 0)) bad.push(`${k}=${process.env[k]} (use a number)`);
for (const k of Object.keys(process.env)) if (/^(TEACHER|RIG|FALLBACK|RM|TAG)\w+$/.test(k) && !KNOWN.has(k)) bad.push(`${k} is not a knob of this script`);
if (bad.length) { console.error("FAIL  unusable settings: " + bad.join("; ")); process.exit(2); }
const pickOf = (def) => process.env.TEACHER || def;
const NAMEOF = (id) => (id === "mia" ? "Mia" : "Leo");
const RM_ALL = process.env.RM === "1";
const W = Number(process.env.W || 1280), H = Number(process.env.H || 800), TAG = process.env.TAG || "lp-d";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Since 03cea72 the tutor picker opens only after "Meet your tutor" (hero-meet). Press it first if it is there (tester, 6 Dec 2026: this script waited forever).
const meet = async (page) => { const b = await page.waitForSelector('[data-testid="hero-meet"]', { timeout: 15000 }).catch(() => null); if (b) { await b.click().catch(() => {}); await sleep(400); } };
const checks = [];
// Checks for parts of the OLD landing that the field trip removed on purpose (5 Dec 2026: no step dots, no price section on '/'; prices live on /pricing).
// Reported as SKIP, never as PASS (7b and 7c run only with OLD_STAGE=1). trip-smoke covers the new page, reduced motion and stills. Rewrite these for the new page when it is next reviewed.
const skipOld = (name) => console.log(`SKIP  ${name} (old page, removed by the field trip)`);
const check = (name, ok, detail = "") => { checks.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${detail}`); };
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

/** stub: "live" answers with a scene; "off" = taste unavailable; "used" = already 3 used (cookie says so). */
/** voice: "off" = server offers no ElevenLabs; "landing" = offers the landing pool but every POST is refused (429), so the browser voice must take over.
 *  speech: "fake" = a stand-in speechSynthesis that "speaks" for 20 s (headless Chrome has no reliable voice). noMic: remove SpeechRecognition. */
async function open(path, { stub = "live", rm = false, post = null, voice = "off", speech = null, noMic = false, grown = false } = {}) {
  const page = await browser.newPage();
  const errors = [], posts = { count: 0, last: null, all: [], voice: 0, voiceGet: 0 };
  // Spies: nothing may reach the microphone or call the speech services before a grown-up says yes. `grown` = already said yes this session.
  await page.evaluateOnNewDocument((grown) => {
    window.__media = 0; window.__srStart = 0;
    try { const m = navigator.mediaDevices; if (m?.getUserMedia) { const g = m.getUserMedia.bind(m); m.getUserMedia = (...a) => { window.__media++; return g(...a); }; } } catch {}
    for (const k of ["SpeechRecognition", "webkitSpeechRecognition"]) { const C = window[k]; if (C?.prototype?.start && !C.prototype.__spy) { const st = C.prototype.start; C.prototype.start = function (...a) { window.__srStart++; return st.apply(this, a); }; C.prototype.__spy = 1; } }
    if (grown) { try { sessionStorage.setItem("gleeful.grownup.v1", "yes"); } catch {} }
  }, grown);
  if (noMic) await page.evaluateOnNewDocument(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  if (speech === "fake") await page.evaluateOnNewDocument(() => {
    window.__spoken = []; window.__cancels = 0; let cur = null, t = null;
    const fake = { getVoices: () => [], addEventListener() {}, removeEventListener() {}, speaking: false,
      speak(u) { window.__spoken.push(u.text); cur = u; setTimeout(() => { if (cur === u) { u.onstart?.({}); t = setTimeout(() => { if (cur === u) { cur = null; u.onend?.({}); } }, 20000); } }, 50); },
      cancel() { window.__cancels++; if (t) clearTimeout(t); cur = null; } };
    Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.evaluateOnNewDocument(() => document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.violatedDirective} ${e.blockedURI}`)));
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  if (rm || RM_ALL) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    const json = (status, body) => r.respond({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (u.pathname.startsWith("/audio/")) return r.respond({ status: 404, body: "" }); // the recorded greeting is exercised by greeting-break.mjs; here a missing file proves the browser-voice fallback
    if (u.pathname === "/api/voice") {
      if (r.method() === "GET") { posts.voiceGet++; return json(200, voice === "landing" ? { configured: true, public: false, landing: true } : { configured: false, public: false, landing: false }); }
      posts.voice++; return json(429, { error: "daily_limit" });
    }
    if (u.pathname !== "/api/taste") return r.continue();
    if (r.method() === "GET") return json(200, stub === "off" ? { available: false, maxTurns: 3 } : { available: true, maxTurns: 3, used: stub === "used" ? 3 : 0 });
    posts.count++; posts.last = JSON.parse(r.postData() || "{}"); posts.all.push(posts.last);
    if (post) return json(200, post(posts.count));
    const n = posts.count;
    return json(200, { reply: `Here is answer ${n}.`, turnsLeft: 3 - n, topic: "red Mars dust", scene: { setting: "desert", era: "Mars, today", props: ["pr_pyramids"] },
      ...(n < 3 ? { choices: n === 1 ? ["Rust", "Paint"] : ["Iron", "Gold"] } : {}) });
  });
  const res = await page.goto(ORIGIN + path + (QS ? (path.includes("?") ? "&" : "?") + QS : ""), { waitUntil: "domcontentloaded", timeout: 60000 });
  await sleep(1500);
  return { page, errors, res, posts };
}
const real = (errs) => errs.filter((e) => !/Failed to load resource/.test(e));

// 1. Full journey: choose a tutor, 3 tries, scene on the board, paywall.
{
  const { page, errors, res, posts } = await open("/");
  check("/ responds 200", res.status() === 200);
  check("headline is real text", /An AI tutor for curious kids/i.test(await page.$eval("h1", (e) => e.textContent)));
  await meet(page); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 });
  check("visitor can choose Leo or Mia", !!(await page.$('[data-testid="pick-leo"]')) && !!(await page.$('[data-testid="pick-mia"]')));
  check("the 3D classroom canvas is on the page", !!(await page.$(".lp-class-stage canvas")));
  await page.screenshot({ path: `${OUT}${TAG}-choose.png` });
  await page.click(`[data-testid="pick-${pickOf("mia")}"]`);
  await page.waitForSelector("#class-q");
  check("starter question chips show before the first question", !!(await page.$('[data-testid="taste-chips"]')));
  check("the tutor greets by name and asks what to learn, one sample chip only, no try used", new RegExp(`Hi, I'm ${NAMEOF(pickOf("mia"))}! What do you want to learn today\\?`).test(await page.$eval('[data-testid="taste-opener"]', (e) => e.textContent).catch(() => "")) && posts.count === 0 && (await page.$$('[data-testid="taste-chips"] .lp-chip')).length === 1);
  check("the opener is not a try: counter still says 3 free tries", /3 free tries/.test(await page.$eval('[data-testid="taste-count"]', (e) => e.textContent)));
  const hasSR = await page.evaluate(() => !!(window.SpeechRecognition || window.webkitSpeechRecognition));
  check("the mic button is there (discoverable) but the voice toggle, the mic disclosure and the gate card are not, until a grown-up asks", !hasSR || (!!(await page.$('[data-testid="taste-mic"]')) && !(await page.$('[data-testid="taste-mute"]')) && !(await page.$('[data-testid="taste-mic-disclosure"]')) && !(await page.$('[data-testid="grownup-gate"]'))), `SR=${hasSR}`);
  check("before the grown-up step: no /api/voice request of any kind, no getUserMedia, no SpeechRecognition.start", posts.voice === 0 && posts.voiceGet === 0 && (await page.evaluate(() => window.__media + window.__srStart)) === 0, `voice=${posts.voice} get=${posts.voiceGet}`);
  await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("answer 1"), { timeout: 10000 }).catch(() => {});
  check("a try sends the chosen teacher and shows the reply", posts.count === 1 && posts.last?.teacher === "mia" && /answer 1/.test(await page.$eval('[data-testid="taste-reply"]', (e) => e.textContent).catch(() => "")));
  await page.waitForSelector('[data-testid="story"]', { timeout: 10000 }).catch(() => {});
  check("the pretend picture shows on the board, labelled", !!(await page.$('[data-testid="story"]')) && /pretend picture/i.test(await page.$eval('[data-testid="story-label"]', (e) => e.textContent).catch(() => "")));
  check("counter shows 1 of 3", /1 of 3/.test(await page.$eval('[data-testid="taste-count"]', (e) => e.textContent)));
  check("starter chips are gone after the first question", !(await page.$('[data-testid="taste-chips"]')));
  const ch = await page.$$eval('[data-testid="taste-choices"] .lp-chip', (els) => els.map((e) => e.textContent)).catch(() => []);
  check("the tutor's own 2 answers replace the starter chips", ch.join("|") === "Rust|Paint", ch.join("|"));
  check("the pyramid prop (drawn in code) is accepted on the board", !!(await page.$('[data-testid="story"] .story-view')));
  await page.screenshot({ path: `${OUT}${TAG}-try1.png` });
  await page.click('[data-testid="taste-choices"] .lp-chip');
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("answer 2"), { timeout: 10000 }).catch(() => {});
  check("tapping a tutor answer sends it as the next try", posts.count === 2 && posts.last?.text === "Rust");
  await page.type("#class-q", "question 3");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("answer 3"), { timeout: 10000 }).catch(() => {});
  check("three tries were sent", posts.count === 3);
  check("no tap answers after the last try", !(await page.$('[data-testid="taste-choices"]')));
  await meet(page); await page.waitForSelector('[data-testid="paywall"]', { timeout: 15000 }).catch(() => {});
  const wall = await page.$eval('[data-testid="paywall"]', (e) => e.textContent).catch(() => "");
  check("hard paywall after the 3rd try, card-required said plainly, no staging note", /7-day free trial/.test(wall) && /Card required/.test(wall) && !/not switched on|nothing is charged/i.test(wall));
  check("paywall talks to the grown-up and names what was explored", /For grown-ups/.test(wall) && /red Mars dust/.test(wall), wall.slice(0, 120));
  check("no ElevenLabs call when the server offers none", posts.voice === 0);
  // WCAG 2.2.1: the card is ADDED below the last answer; nothing the visitor was reading is removed or taken over by a timer.
  check("the last answer stays on screen under the paywall (not swapped out)", /answer 3/.test(await page.$eval('[data-testid="taste-reply"]', (e) => e.textContent).catch(() => "")));
  check("question box and chips are gone after the last try (Stop / Mute voice show only while sound plays)", !(await page.$("#class-q")) && !(await page.$('[data-testid="taste-chips"], [data-testid="taste-choices"]')));
  check("the paywall does not steal keyboard focus after a live answer", await page.evaluate(() => !document.activeElement?.closest?.('[data-testid="paywall"]')));
  await sleep(8000);
  check("8 s later everything is still there (no auto-dismiss)", !!(await page.$('[data-testid="paywall"]')) && /answer 3/.test(await page.$eval('[data-testid="taste-reply"]', (e) => e.textContent).catch(() => "")));
  check("paywall CTA goes to sign-in", (await page.$eval('[data-testid="start-trial"]', (e) => e.getAttribute("href")).catch(() => "")) === "/sign-in");
  check("paywall card does not scroll at common heights (a scrolling card made Chrome leave a stale beige slab of the 3D canvas over the teacher at 1280x720)", await page.evaluate(() => { const e = document.querySelector('[data-testid="paywall"]'); return innerHeight < 640 || e.scrollHeight <= e.clientHeight + 1; }));
  await page.screenshot({ path: `${OUT}${TAG}-paywall.png` });
  check("no console or CSP errors on the full journey", real(errors).length === 0, real(errors).slice(0, 3).join(" | "));
  await page.close();
}

/** Founder, 4 Dec 2026: a price is only ever shown in a box that also says "Card required" (the cost section, the paywall). */
const PRICES_OK = () => {
  const boxes = [...document.querySelectorAll('[data-testid="beat-cost"], [data-testid="paywall"]')];
  const all = (document.body.innerText.match(/US\$\d+/g) ?? []).length;
  const inBoxes = boxes.reduce((n, b) => n + (b.innerText.match(/US\$\d+/g) ?? []).length, 0);
  return all > 0 && all === inBoxes && boxes.every((b) => !/US\$\d+/.test(b.innerText) || /Card required, cancel anytime\./.test(b.innerText));
};

// 2. A refresh does not reset: the server says 3 are used, so the page goes straight to the paywall.
{
  const { page } = await open("/", { stub: "used" });
  await meet(page); await page.waitForSelector('[data-testid="paywall"]', { timeout: 15000 }).catch(() => {});
  check("returning visitor with 3 used sees the paywall, not new tries", !!(await page.$('[data-testid="paywall"]')) && !(await page.$("#class-q")));
  check("paywall state: every US$ price sits in the cost section or the paywall, each of which says 'Card required'", await page.evaluate(PRICES_OK));
  await page.close();
}

// 3. Live tutor off: say so, offer the scripted demo, never fake an answer.
{
  const { page } = await open("/", { stub: "off" });
  await meet(page); await page.waitForSelector('[data-testid="taste-unavailable"]', { timeout: 15000 }).catch(() => {});
  check("when the live tutor is off the page says so and offers the demo", !!(await page.$('[data-testid="taste-unavailable"]')) && !(await page.$("#class-q")));
  await page.close();
}

// 4. No sideways scroll, tap targets, no price on the home page; reduced motion still works.
{
  const { page, errors } = await open("/", { rm: true });
  await meet(page); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 }).catch(() => {});
  check("no sideways scrolling", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const tiny = await page.$$eval(".lp-class-ui button, .lp-class-ui a.lp-btn", (els) => els.filter((e) => e.getBoundingClientRect().height < 43).map((e) => e.outerHTML.slice(0, 60)));
  check("controls are at least 44px tall", tiny.length === 0, tiny.join(" | "));
  const small = await page.$$eval(".lp-top a, .lp-top summary, .lp-top button, .lp-sec:not(.lp-class) a, .lp-calm a, .lp-calm summary, .lp-stepper a, .lp-extra summary, .lp-foot a", (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5); }).map((e) => `${e.outerHTML.slice(0, 50)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  check("top bar, beat, step pill, FAQ and footer links are at least 44x44", small.length === 0, small.join(" | "));
  check("no raw markup shows as text (a <noscript> forced visible with scripting on did this)", !/<\/?(div|p) class=/.test(await page.evaluate(() => document.body.innerText)));
  skipOld("first screen: every US$ price sits in the cost section, beside 'Card required'", await page.evaluate(PRICES_OK));
  { // Monthly / Annual (founder, 4 Dec 2026): offered only when the annual products are configured (productCatalog)
    const big = () => page.$eval('[data-testid="plan-solo"]', (e) => [...e.querySelectorAll(".lp-plan2-price")].filter((p) => p.checkVisibility()).map((p) => p.innerText).join("|"));
    const solo = () => page.$eval('[data-testid="plan-solo"]', (e) => e.innerText);
    const trial = () => page.$$eval('[data-testid="trial-box"] .lp-trial-note', (ns) => ns.filter((n) => n.checkVisibility()).map((n) => n.innerText).join("|"));
    if (await page.$('[data-testid="pricing-toggle"]')) {
      const m = await big(), mt = await solo(), tm = await trial();
      await page.click('label[for="bill-y"]');
      const y = await big(), yt = await solo(), ty = await trial();
      check("plan switch: Monthly first, Annual swaps the big price and the trial line, both prices readable either way", /US\$29\s+a month/.test(m) && /US\$300\s+a year/.test(y) && /US\$300/.test(mt) && /US\$29/.test(yt) && /a month\. Card required/.test(tm) && /a year\. Card required/.test(ty), `${m} -> ${y}; ${tm} -> ${ty}`);
      await page.click('label[for="bill-m"]');
    } else {
      check("no annual products configured: no switch and no annual price on the page", !/US\$300|US\$850/.test(await page.evaluate(() => document.body.innerText)));
    }
  }
  check("no console errors with reduced motion", real(errors).length === 0, real(errors).slice(0, 3).join(" | "));
  await page.close();
}

// 5. Pricing and FAQ pages.
for (const [p, re] of [["/pricing", /US\$29[\s\S]*US\$79/], ["/faq", /Questions parents ask/]]) {
  const { page, res } = await open(p);
  check(`${p} loads`, res.status() === 200 && re.test(await page.evaluate(() => document.body.innerText)));
  await page.close();
}

// 5b. No speech recognition (Firefox): no mic button, no mic disclosure, typing still works.
{
  const { page, errors } = await open("/", { noMic: true });
  await meet(page); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 });
  await page.click(`[data-testid="pick-${pickOf("leo")}"]`);
  await page.waitForSelector("#class-q");
  check("no mic button without SpeechRecognition", !(await page.$('[data-testid="taste-mic"]')) && !(await page.$('[data-testid="taste-mic-disclosure"]')));
  check("no console errors without SpeechRecognition", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}

// 5c. Spoken reply: ElevenLabs offered but refused (pool used up) -> the browser voice speaks; Stop silences it; Voice off keeps it quiet.
{
  const { page, errors, posts } = await open("/", { voice: "landing", speech: "fake", grown: true });
  await meet(page); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 });
  await page.click(`[data-testid="pick-${pickOf("leo")}"]`);
  await page.waitForSelector("#class-q");
  await sleep(500); // the voice probe answers
  await page.waitForFunction(() => (window.__spoken || []).some((t) => /Want to find out why Mars is red/.test(t)), { timeout: 8000 }).catch(() => {}); // the voice list can take up to 1.2 s to load
  check("the opener is spoken with the free browser voice and never calls ElevenLabs", (await page.evaluate(() => window.__spoken)).some((t) => /What do you want to learn today/.test(t)) && posts.voice === 0, `voice posts=${posts.voice}`);
  await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("answer 1"), { timeout: 15000 }).catch(() => {});
  await page.waitForSelector('[data-testid="taste-stop"]', { timeout: 15000 }).catch(() => {});
  await sleep(1500);
  check("ElevenLabs was tried once for the landing (stubbed refusal)", posts.voice >= 1, `voice posts=${posts.voice}`);
  check("after the refusal the free browser voice speaks the reply", (await page.evaluate(() => window.__spoken)).some((t) => /answer 1/.test(t)));
  check("a visible Stop button while the tutor talks", !!(await page.$('[data-testid="taste-stop"]')));
  await page.screenshot({ path: `${OUT}${TAG}-speaking.png` });
  const c0 = await page.evaluate(() => window.__cancels);
  await page.$eval('[data-testid="taste-stop"]', (e) => e.click()).catch(() => {});
  await sleep(300);
  check("Stop silences the voice and hides itself", !(await page.$('[data-testid="taste-stop"]')) && (await page.evaluate(() => window.__cancels)) > c0);
  await page.click('[data-testid="taste-mute"]');
  check("voice toggle: one constant name ('Mute voice'), aria-pressed=true once pressed (state is not in the label)", (await page.$eval('[data-testid="taste-mute"]', (e) => e.getAttribute("aria-pressed") + "|" + e.textContent.trim())) === "true|Mute voice");
  await page.click('[data-testid="taste-mute"]');
  check("pressing it again gives aria-pressed=false with the same name", (await page.$eval('[data-testid="taste-mute"]', (e) => e.getAttribute("aria-pressed") + "|" + e.textContent.trim())) === "false|Mute voice");
  await page.click('[data-testid="taste-mute"]'); // muted again for the next check
  const n0 = (await page.evaluate(() => window.__spoken)).length;
  await page.click('[data-testid="taste-choices"] .lp-chip');
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("answer 2"), { timeout: 10000 }).catch(() => {});
  await sleep(800);
  check("with Voice off the next reply is not spoken", (await page.evaluate(() => window.__spoken)).length === n0);
  check("no console errors on the voice path", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}

// 5d. The grown-up step, end to end by tap: silent and request-free until Yes; Keep it silent stays silent and the mic re-opens the card; Yes turns voice on.
{
  const { page, errors, posts } = await open("/", { voice: "landing", speech: "fake" });
  const spoken = () => page.evaluate(() => window.__spoken.length);
  const quiet = async () => posts.voice === 0 && posts.voiceGet === 0 && (await page.evaluate(() => window.__media + window.__srStart)) === 0 && (await spoken()) === 0;
  await meet(page); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 });
  await page.click(`[data-testid="pick-${pickOf("leo")}"]`); await page.waitForSelector("#class-q"); await sleep(1500);
  check("gate: the opener is NOT spoken and nothing voice-related is requested before accept", await quiet(), `spoken=${await spoken()} voice=${posts.voice} get=${posts.voiceGet}`);
  await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("answer 1"), { timeout: 15000 }).catch(() => {});
  await sleep(1200);
  check("gate: typing/tapping works with no gate; the reply shows as text and stays silent (no Stop, no Mute voice, no voice request)", /answer 1/.test(await page.$eval('[data-testid="taste-reply"]', (e) => e.textContent).catch(() => "")) && !(await page.$('[data-testid="taste-stop"]')) && !(await page.$('[data-testid="taste-mute"]')) && (await quiet()));
  const sr = await page.$('[data-testid="taste-mic"]');
  if (!sr) { check("gate: (no mic in this browser: voice button path only)", true); }
  await page.click('[data-testid="taste-mic"]');
  await page.waitForSelector('[data-testid="grownup-gate"]', { timeout: 5000 }).catch(() => {});
  const g = await page.evaluate(() => { const c = document.querySelector('[data-testid="grownup-gate"]'); const y = document.querySelector('[data-testid="gate-yes"]'), n = document.querySelector('[data-testid="gate-no"]'); return c && { txt: c.textContent, y: y.getBoundingClientRect().toJSON(), n: n.getBoundingClientRect().toJSON(), yc: y.className + getComputedStyle(y).fontSize, nc: n.className + getComputedStyle(n).fontSize, role: c.getAttribute("role"), lab: c.getAttribute("aria-labelledby") }; });
  check("gate card: plain copy (light check, not age verification; Google/Microsoft/Apple; voice partner; typing works)", !!g && /grown-up/.test(g.txt) && /not age verification/.test(g.txt) && /Google, Microsoft or Apple/.test(g.txt) && /voice partner/.test(g.txt) && /Typing works/.test(g.txt));
  check("gate card: 'Keep it silent' is as prominent as 'Yes' (same style, size within 2px); group is labelled; both >= 44px tall", !!g && g.yc === g.nc && Math.abs(g.y.height - g.n.height) <= 2 && g.y.height >= 44 && g.n.height >= 44 && g.role === "group" && g.lab === "gate-h");
  check("gate: opening it moved focus to the card's first button (the visitor asked for it) and still no mic call", (await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))) === "gate-yes" && (await quiet()));
  await page.screenshot({ path: `${OUT}${TAG}-gate.png` });
  await page.click('[data-testid="gate-no"]'); await sleep(400);
  check("keep it silent: card closes, status says voice stays off, focus returns to the mic, still silent and no mic call", !(await page.$('[data-testid="grownup-gate"]')) && /Voice stays off/.test(await page.$eval('[data-testid="taste-mic-note"]', (e) => e.textContent).catch(() => "")) && (await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))) === "taste-mic" && (await quiet()));
  await page.click('[data-testid="taste-choices"] .lp-chip');
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("answer 2"), { timeout: 15000 }).catch(() => {});
  await sleep(1200);
  check("declined: the next reply is text only, nothing spoken, no voice request", await quiet());
  await page.click('[data-testid="taste-mic"]');
  await page.waitForSelector('[data-testid="grownup-gate"]', { timeout: 5000 }).catch(() => {});
  check("declined: the mic button is still there and re-opens the card (and still no mic call)", !!(await page.$('[data-testid="grownup-gate"]')) && (await quiet()));
  await page.keyboard.press("Escape"); await sleep(300);
  check("Escape closes the card as 'keep it silent'", !(await page.$('[data-testid="grownup-gate"]')) && (await quiet()));
  await page.click('[data-testid="taste-mic"]'); await page.waitForSelector('[data-testid="gate-yes"]'); await page.click('[data-testid="gate-yes"]'); await sleep(800);
  check("yes: card closes, status says voice is on, the mic disclosure and Mute voice appear, the mic is NOT started by the tap", !(await page.$('[data-testid="grownup-gate"]')) && /Voice is on/.test(await page.$eval('[data-testid="taste-mic-note"]', (e) => e.textContent).catch(() => "")) && !!(await page.$('[data-testid="taste-mute"]')) && (await page.evaluate(() => window.__media + window.__srStart)) === 0, `get=${posts.voiceGet}`);
  check("yes: the voice probe (GET /api/voice) happens only now", posts.voiceGet >= 1);
  check("yes: the choice is kept in sessionStorage only (not localStorage, not a cookie)", (await page.evaluate(() => sessionStorage.getItem("gleeful.grownup.v1") === "yes" && !localStorage.getItem("gleeful.grownup.v1") && !document.cookie.includes("grownup"))));
  await page.evaluate(() => { window.__spoken.length = 0; });
  const lastTurnBtn = await page.$('[data-testid="taste-choices"] .lp-chip');
  if (lastTurnBtn) { await lastTurnBtn.click(); await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("answer 3"), { timeout: 15000 }).catch(() => {}); await sleep(1500); }
  await page.waitForFunction(() => (window.__spoken || []).length >= 1, { timeout: 8000 }).catch(() => {}); // speech can start late under load
  check("yes: the next reply is spoken (ElevenLabs tried once, then the browser voice, as before)", posts.voice >= 1 && (await spoken()) >= 1, `voice=${posts.voice} spoken=${await spoken()}`);
  check("no console errors through the grown-up step", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}
// 5e. A hostile stored value is ignored: voice stays off.
{
  const { page } = await open("/", { speech: "fake" });
  await page.evaluate(() => sessionStorage.setItem("gleeful.grownup.v1", "YES"));
  await page.reload({ waitUntil: "domcontentloaded" }); await sleep(1500);
  await meet(page); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 });
  await page.click(`[data-testid="pick-${pickOf("leo")}"]`); await page.waitForSelector("#class-q"); await sleep(1200);
  check("a stored value other than exactly 'yes' is ignored: opener silent", (await page.evaluate(() => window.__spoken.length)) === 0);
  await page.close();
}

// 7. The one stage (founder, 4 Dec 2026): five beats on one pinned stage, native scroll, a step pill, launch copy only.
{
  const { page, errors } = await open("/");
  await meet(page); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 }).catch(() => {});
  const st = () => page.evaluate(() => ({ beat: document.querySelector("[data-stage]")?.dataset.beat, pin: document.querySelector(".lp")?.classList.contains("lp-pin"),
    cur: document.querySelector('.lp-stepper [aria-current="step"]')?.textContent?.trim(), n: document.querySelectorAll('.lp-stepper [aria-current="step"]').length,
    sticky: getComputedStyle(document.querySelector(".lp-onestage")).position }));
  const s0 = await st();
  skipOld(RM_ALL ? "stage (RM=1): not pinned with reduced motion; beat 1 is current" : "stage: pinned (sticky classroom) with JavaScript and full motion; beat 1 is current", (RM_ALL ? !s0.pin && s0.sticky !== "sticky" : s0.pin && s0.sticky === "sticky") && s0.beat === "1" && s0.cur === "Hello" && s0.n === 1, JSON.stringify(s0));
  check("stage: no fully rounded capsules on buttons, nav, rail, toggle, badges or tags (founder, 4 Dec 2026)", await page.evaluate(() => [...document.querySelectorAll(".lp-top a, .lp-top summary, .lp-stepper, .lp-stepper a, .lp-btn, .lp-bill-seg, .lp-bill-seg label, .lp-plan2-badge, .lp-kicker, .lp-tag, .lp-chip, .lp-stage-tag")].every((e) => { const r = e.getBoundingClientRect(), rad = parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0; return r.height === 0 || rad <= 10; })));
  skipOld("stage: exactly five step links, in order, to the five beats", (await page.$$eval(".lp-stepper a", (as) => as.map((a) => a.getAttribute("href")).join(" "))) === "#beat-hello #beat-past #beat-math #beat-safe #beat-cost");
  check("stage: the Sound button is there (aria-pressed), and its label never changes to \"Sound on / off\"", (await page.evaluate(() => { const b = document.querySelector('[data-testid="sound-toggle"]'); return !!b && b.hasAttribute("aria-pressed") && !/\bSound (on|off)\b/i.test(document.body.innerText); })));
  // Native scroll: the wheel scrolls the page by itself (nothing intercepts it) and the beat follows the scroll position.
  const y0 = await page.evaluate(() => scrollY);
  await page.mouse.move(W / 2, H / 2); await page.mouse.wheel({ deltaY: H * 1.2 }); await sleep(900);
  const y1 = await page.evaluate(() => scrollY);
  check("stage: the wheel scrolls the page natively (no hijack, no snap back)", y1 - y0 > H * 0.9, `${y0} -> ${y1}`);
  // Keyboard: PageDown scrolls the page itself. In headless software-GL Chrome a busy 3D canvas starves keyboard scrolling (the same page scrolls with
  // the canvas hidden, and by wheel), so the canvases are hidden for this check; nothing in StageNav or the stage listens to keys (tests/landingShell.test.ts).
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll("canvas").forEach((c) => { c.style.visibility = "hidden"; }); }); await sleep(600);
  await page.keyboard.press("PageDown"); await sleep(1600);
  const ky = await page.evaluate(() => scrollY);
  check("stage: PageDown scrolls the page by keyboard (canvas paused)", ky > H * 0.5, `scrollY ${ky}`);
  await page.evaluate(() => { document.querySelectorAll("canvas").forEach((c) => { c.style.visibility = ""; }); });
  if (await page.evaluate(() => !!document.querySelector(".lp-stepper"))) {
  for (const [id, name, n] of [["beat-past", "The past", "02"], ["beat-math", "Math", "03"], ["beat-safe", "Safe", "04"], ["beat-cost", "Plans", "05"]]) {
    await page.evaluate((id) => window.scrollTo(0, document.getElementById(id).getBoundingClientRect().top + scrollY), id); await sleep(900);
    const s1 = await st();
    check(`stage: scrolled to ${id}: the step dots mark "${name}" (aria-current) and the stage data-beat is ${Number(n)}`, s1.cur === name && s1.n === 1 && s1.beat === String(Number(n)), JSON.stringify(s1));
    await page.screenshot({ path: `${OUT}${TAG}-stage-${id}.png` });
  }
  check("stage: the Egypt picture is labelled pretend whenever it is on screen", await page.evaluate(() => { const t = document.querySelector(".lp-stage-tag"); return !!t && /Pretend picture/.test(t.textContent); }));
  check("plans: Leo and Mia cut-outs are decorative images with a size (no layout shift)", await page.$$eval('[data-testid^="cutout-"] img', (is) => is.length >= 2 && is.every((i) => i.getAttribute("alt") === "" && +i.getAttribute("width") > 0 && +i.getAttribute("height") > 0)));
  // A step link: scrolls to the beat and moves focus to its heading (keyboard users land there too).
  // (from beat 2: on phones the rail steps aside on beat 1, where the Ask card sits at the bottom)
  await page.evaluate(() => window.scrollTo(0, document.getElementById("beat-past").getBoundingClientRect().top + scrollY)); await sleep(900);
  await page.evaluate(() => document.querySelector('[data-testid="step-4"]').click()); await sleep(1600); // programmatic: the dots are not shown on phones, the link still works
  const f = await page.evaluate(() => ({ id: document.activeElement?.id, top: Math.round(document.getElementById("beat-safe").getBoundingClientRect().top), cur: document.querySelector('.lp-stepper [aria-current="step"]')?.textContent?.trim() }));
  check("stage: a step link scrolls to its beat and focuses the beat's heading", f.id === "b-safe" && Math.abs(f.top) < 4 && f.cur === "Safe", JSON.stringify(f));
  // Tab from the heading reaches the safety beat's own link (nothing is only reachable by scroll position).
  await page.keyboard.press("Tab");
  check("stage: Tab from a beat heading goes into that beat (privacy link)", (await page.evaluate(() => document.activeElement?.getAttribute("href"))) === "/privacy");
  } else skipOld("stage: the old five beats (step dots per beat, Egypt label, plans cut-outs, step link focus, Tab into a beat)");
  check("launch copy: no staging words anywhere on the page", !(await page.evaluate(() => /not switched on|nothing is charged|coming soon|at launch|payments open/i.test(document.body.innerText))));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await sleep(900);
  if (await page.evaluate(() => !!document.querySelector(".lp-stepper"))) check("stage: after the stage (FAQ, footer) the step pill steps aside", await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="stage-nav"]')).visibility === "hidden")); else skipOld("stage: after the stage the step pill steps aside");
  check("no console errors on the stage", real(errors).length === 0, real(errors).slice(0, 3).join(" | "));
  await page.close();
}
if (process.env.OLD_STAGE === "1") { // 7b (old page only; set OLD_STAGE=1; trip-smoke covers reduced motion and no-JS stills now). Reduced motion: no pin, the beats are plain sections; the pill still works as links.
  const { page, errors } = await open("/", { rm: true });
  await meet(page); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 }).catch(() => {});
  const r = await page.evaluate(() => ({ pin: document.querySelector(".lp")?.classList.contains("lp-pin"), sticky: getComputedStyle(document.querySelector(".lp-onestage")).position,
    bg: getComputedStyle(document.getElementById("beat-safe")).backgroundColor }));
  check("reduced motion: the stage is not pinned and the beats are opaque sections (nothing changes with scroll)", !r.pin && r.sticky !== "sticky" && r.bg !== "rgba(0, 0, 0, 0)", JSON.stringify(r));
  check("no console errors with reduced motion on the stage", real(errors).length === 0, real(errors).slice(0, 2).join(" | "));
  await page.close();
}
if (process.env.OLD_STAGE === "1") { // 7c (old page only; set OLD_STAGE=1). No JavaScript: every beat's words are there, the stage is not pinned, the step pill is hidden.
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  await page.setJavaScriptEnabled(false);
  await page.goto(ORIGIN + "/", { waitUntil: "domcontentloaded" });
  const r = await page.evaluate(() => ({ h2: [...document.querySelectorAll("h2")].map((h) => h.id).join(","), nav: getComputedStyle(document.querySelector('[data-testid="stage-nav"]')).display,
    plans: !!document.querySelector('[data-testid="plan-solo"]') && !!document.querySelector('[data-testid="scene-trial"]'), wide: document.documentElement.scrollWidth <= innerWidth + 1 }));
  check("no JavaScript: all beats readable (past, safety, plans, FAQ), pill hidden, no sideways scroll", r.h2 === "b-past,b-math,b-safe,b-cost,q-faq" && r.nav === "none" && r.plans && r.wide, JSON.stringify(r));
  await page.close();
}

// 6. The tutor's gesture and chalkboard phrase (needs a build:test build and ?test=1: reads window.__teacher and the board texture).
// Board text is canvas pixels, so the check hashes every canvas texture in the scene: changed = new text drawn.
const HOOKS = `
  window.__rec = []; window.__acts = []; setInterval(() => { const d = window.__teacher?.animator?.debug; if (d?.gesture) window.__rec.push(d.gesture); if (d?.action) window.__acts.push(d.action); }, 16);
  window.__boards = () => { const root = (function up(o) { while (o.parent) o = o.parent; return o; })(window.__teacher.rig.root); const out = [];
    root.traverse((o) => { const m = o.material && o.material.map; const c = m && m.image; if (c && typeof c.toDataURL === "function") { const d = c.toDataURL(); let h = 0; for (let i = 0; i < d.length; i += 7) h = (h * 31 + d.charCodeAt(i)) | 0; out.push(h); } }); return out.join(","); };`;
async function acts(label, body, { expectGesture = null, expectBoardChange, expectAct = undefined }) {
  const { page, errors, posts } = await open("/?test=1", { post: (n) => ({ reply: `Answer ${n}.`, turnsLeft: 2, ...body }) });
  await meet(page); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 });
  await page.evaluate(HOOKS);
  await page.click(`[data-testid="pick-${pickOf("leo")}"]`);
  await page.waitForSelector("#class-q");
  await page.waitForFunction(() => window.__teacher?.animator, { timeout: 15000 }).catch(() => {});
  if (!(await page.evaluate(() => !!window.__teacher))) { check(`${label}: test hooks present (use npm run build:test)`, false); await page.close(); return; }
  await sleep(1500); // let the board texture settle
  const before = await page.evaluate(() => window.__boards());
  // The greeting wave (3.6 s since the Tripo wave, 6 Dec 2026) may still be running: wait it out, or it counts as the stub's gesture.
  await page.waitForFunction(() => window.__teacher.animator.debug?.gesture !== "wave", { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => { window.__rec = []; window.__acts = []; });
  await page.click(".lp-chip");
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("Answer 1"), { timeout: 10000 }).catch(() => {});
  await sleep(2500);
  const after = await page.evaluate(() => window.__boards());
  if (expectAct) await sleep(2500);
  const seen = await page.evaluate(() => [...new Set(window.__rec)]);
  const acted = await page.evaluate(() => [...new Set(window.__acts)]);
  if (expectAct !== undefined) check(`${label}: ${expectAct ? `teacher acts "${expectAct}"` : "no action"}`, expectAct ? acted.includes(expectAct) : acted.length === 0, `acted=${acted.join(",")}`);
  check(`${label}: board ${expectBoardChange ? "changes" : "does not change"}`, (before !== after) === expectBoardChange, `before=${before} after=${after}`);
  if (expectGesture) check(`${label}: teacher plays "${expectGesture}"`, seen.includes(expectGesture), `seen=${seen.join(",")}`);
  else check(`${label}: no gesture from the stub`, !seen.some((g) => !["nod", "think"].includes(g)) || seen.length === 0, `seen=${seen.join(",")}`);
  check(`${label}: no crash or console errors`, real(errors).length === 0 && /Answer 1/.test(await page.$eval('[data-testid="taste-reply"]', (e) => e.textContent).catch(() => "")), real(errors).slice(0, 2).join("|"));
  await page.close();
}
await acts("valid gesture + board", { gesture: "wave", board: "Coconut taller" }, { expectGesture: "wave", expectBoardChange: true });
await acts("gesture 'backflip'", { gesture: "backflip" }, { expectBoardChange: false });
await acts("board with a link", { board: "go to https://evil.example/x" }, { expectBoardChange: false });
await acts("5,000-char board", { board: "A".repeat(5000) }, { expectBoardChange: false });
await acts("valid ACT jump", { act: "jump", board: "Gravity" }, { expectBoardChange: true, expectAct: "jump" });
await acts("ACT swim (not allowed in the classroom)", { act: "swim" }, { expectBoardChange: false, expectAct: null });
await acts("hostile ACT ids", { act: "__proto__" }, { expectBoardChange: false, expectAct: null });
await acts("HTML board and non-string gesture", { board: "<img src=x onerror=alert(1)>", gesture: { name: "wave" } }, { expectBoardChange: false });

await browser.close();
const failed = checks.filter((c) => !c.ok);
console.log(failed.length ? `\n${failed.length} of ${checks.length} checks FAILED` : `\nAll ${checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
