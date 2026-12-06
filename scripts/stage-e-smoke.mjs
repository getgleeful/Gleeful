// Stage E browser checks: sound gating and toggle, quiet last beat, canvas pause, ducking, hidden tab, bouncing letters, star cursor, Fair Share Market.
//   ORIGIN=http://localhost:3350 node scripts/stage-e-smoke.mjs         (test build: reads window.__sound and window.__frameloop)
//   W=390 H=844 TAG=e-p ...        phone       RM=1 ...   reduced motion       PROD=1 ...  against a production build: asserts the test hooks are NOT installed
// One Chrome at a time. /api/taste and /api/voice are stubbed. Software rendering: behaviour, never fps.
import puppeteer from "puppeteer-core";
const ORIGIN = process.env.ORIGIN || "http://localhost:3350";
const W = Number(process.env.W || 1440), H = Number(process.env.H || 900), RM = process.env.RM === "1", PROD = process.env.PROD === "1";
const PHONE = W < 700;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${detail}`); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  // Headless Chrome reports (pointer: none), so a mouse is declared the way a desktop browser would (Blink settings); phones are declared touch (coarse, no hover).
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
    ...(W < 700 ? ["--blink-settings=primaryHoverType=1,availableHoverTypes=1,primaryPointerType=3,availablePointerTypes=3"] : ["--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4"])] });

async function open({ rm = RM, nojs = false } = {}) {
  const page = await browser.newPage();
  const errors = [], audio = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: PHONE, hasTouch: PHONE });
  if (rm) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  if (nojs) await page.setJavaScriptEnabled(false);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/assets/audio/landing/")) audio.push(u.pathname.split("/").pop());
    const json = (b) => r.respond({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname === "/api/voice") return json({ configured: false, public: false, landing: false });
    if (u.pathname === "/api/taste" && r.method() === "GET") return json({ available: true, maxTurns: 3, used: 0 });
    return r.continue();
  });
  await page.goto(ORIGIN + (PROD ? "/" : "/?test=1"), { waitUntil: "domcontentloaded", timeout: 60000 });
  return { page, errors, audio };
}
const state = (page) => page.evaluate(() => window.__sound?.state());
const goto = async (page, id) => { await page.evaluate((id) => window.scrollTo(0, document.getElementById(id).getBoundingClientRect().top + scrollY), id); await sleep(1100); };

// ---------- production build: the test hooks must not exist ----------
if (PROD) {
  const { page } = await open({ rm: false });
  await sleep(4000);
  check("production build: window.__sound and window.__frameloop are NOT installed", await page.evaluate(() => typeof window.__sound === "undefined" && typeof window.__frameloop === "undefined"));
  const sb = await page.$('[data-testid="sound-toggle"]');
  check("production build: the Sound button is there", !!sb);
  await page.close(); await browser.close();
  process.exit(checks.every((c) => c.ok) ? 0 : 1);
}

// ---------- 1. audio gating, the button, the beats ----------
{
  const { page, errors, audio } = await open();
  await page.waitForSelector('[data-testid="sound-toggle"]', { timeout: 20000 });
  await sleep(3500);
  let s = await state(page);
  check("hooks (test build): __sound is installed", !!s);
  // Before the first tap the button asks for it ("Tap for sound", a plain button with no aria-pressed), 6 Dec 2026.
  const btn0 = await page.$eval('[data-testid="sound-toggle"]', (b) => ({ p: b.getAttribute("aria-pressed"), t: b.textContent.trim() }));
  check("default: sound is ON and armed, nothing started; the button says Tap for sound with no aria-pressed", s.enabled && !s.started && btn0.p === null && /tap for sound/i.test(btn0.t), JSON.stringify({ en: s.enabled, st: s.started, btn0 }));
  // scrolling alone never starts audio
  for (const id of ["beat-past", "beat-math", "beat-safe", "beat-cost"]) await goto(page, id);
  await page.evaluate(() => scrollTo(0, 0)); await sleep(800);
  s = await state(page);
  // Files MAY be downloaded ahead (founder, 5 Dec 2026: the music must start at once on the first tap); nothing may be decoded or PLAY.
  check("nothing plays before the first gesture, even after scrolling through every beat (no audio context, nothing decoded)", !s.started && s.ctxState === "none" && s.requested.length === 0, JSON.stringify({ st: s.started, ctx: s.ctxState, req: s.requested }));
  // one click anywhere (an empty spot) starts the first loop
  await page.mouse.click(Math.round(W * 0.92), Math.round(H * 0.8)); await sleep(2500);
  s = await state(page);
  check("one gesture starts the engine and loads the first beat's loop (classroom music) and no other bed", s.started && s.requested.some((f) => /music-classroom\.(ogg|mp3)$/.test(f)) && !s.requested.some((f) => /egypt|night|desert|nile/.test(f)), JSON.stringify(s.requested));
  check("the context is running and the master fades in", s.ctxState === "running" && s.master === 1, JSON.stringify({ ctx: s.ctxState, m: s.master }));
  // beats
  await goto(page, "beat-past"); await sleep(1500); s = await state(page);
  check("beat 2 (the past): Egypt music and desert wind are the targets", s.beat === 2 && s.targets["music-egypt"] > 0 && s.targets["amb-desert-wind"] > 0 && s.targets["music-classroom"] === 0, JSON.stringify(s.targets));
  await goto(page, "beat-math"); await sleep(1200); s = await state(page);
  check("beat 3 (math): classroom music, lower than on beat 1", s.beat === 3 && s.targets["music-classroom"] > 0 && s.targets["music-classroom"] < 0.25 && s.targets["music-egypt"] === 0, JSON.stringify(s.targets));
  await goto(page, "beat-safe"); await sleep(1200); s = await state(page);
  check("beat 4 (safe): night music, quietly", s.beat === 4 && s.targets["music-night"] > 0 && s.targets["music-night"] <= 0.125, JSON.stringify(s.targets));
  await goto(page, "beat-cost"); await sleep(1500); s = await state(page);
  const beds = Object.entries(s.targets).filter(([k, v]) => /^(music|amb)-/.test(k) && v > 0);
  check("beat 5 (plans): only the Nile at night, at the very quiet value (<= 0.06)", s.beat === 5 && beds.length === 1 && beds[0][0] === "amb-nile-night" && beds[0][1] <= 0.06, JSON.stringify(s.targets));
  check("only the beds of beats that were visited were fetched (lazy per beat)", ["music-classroom", "music-egypt", "amb-desert-wind", "music-night", "amb-nile-night"].every((p) => audio.some((f) => f.startsWith(p))), JSON.stringify([...new Set(audio)]));
  // canvas pause (3D) when not on the first beat, resume when back
  await sleep(2500);
  if (!PHONE || true) {
    const fl = await page.evaluate(() => window.__frameloop?.());
    check("leaving beat 1 pauses the WebGL loop (frameloop never)", fl === "never", String(fl));
    await page.evaluate(() => scrollTo(0, 0)); await sleep(1500);
    check("back on beat 1 the WebGL loop runs again (frameloop always)", (await page.evaluate(() => window.__frameloop?.())) === "always");
  }
  // ducking
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("gleeful:speaking", { detail: { speaking: true } }))); await sleep(200);
  s = await state(page);
  check("the tutor speaking ducks the master to 20%", s.ducked && s.master === 0.2, JSON.stringify({ d: s.ducked, m: s.master }));
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("gleeful:speaking", { detail: { speaking: false } }))); await sleep(200);
  check("when the tutor stops, the master is restored", (await state(page)).master === 1);
  // hidden tab
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { get: () => "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); await sleep(500);
  s = await state(page);
  check("a hidden tab pauses audio (context suspended)", s.hidden && s.ctxState === "suspended", JSON.stringify({ h: s.hidden, c: s.ctxState }));
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { get: () => "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); await sleep(600);
  check("back on the tab it resumes", (await state(page)).ctxState === "running");
  // button toggles aria-pressed, persists
  await page.click('[data-testid="sound-toggle"]'); await sleep(500);
  check("Sound button: aria-pressed false after a click, choice saved off, master 0", (await page.$eval('[data-testid="sound-toggle"]', (b) => b.getAttribute("aria-pressed"))) === "false" && (await page.evaluate(() => localStorage.getItem("gleeful.sound"))) === "off" && (await state(page)).master === 0);
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-testid="sound-toggle"]'); await sleep(2500);
  s = await state(page);
  check("the choice is remembered after a reload (still off, aria-pressed false, still nothing fetched)", !s.enabled && (await page.$eval('[data-testid="sound-toggle"]', (b) => b.getAttribute("aria-pressed"))) === "false" && s.requested.length === 0);
  await page.click('[data-testid="sound-toggle"]'); await sleep(2500);
  s = await state(page);
  check("turning it on again (that click is a gesture) starts the engine and saves on", s.enabled && s.started && (await page.evaluate(() => localStorage.getItem("gleeful.sound"))) === "on");
  await page.evaluate(() => localStorage.removeItem("gleeful.sound"));
  check("no console errors (sound)", errors.length === 0, errors.slice(0, 3).join(" | "));
  await page.close();
}

// ---------- 2. bouncing letters ----------
{
  const { page, errors } = await open();
  await page.waitForSelector("h1.lp-bt", { timeout: 20000 }); await sleep(2500);
  const h = await page.evaluate(() => { const e = document.querySelector("h1"); return { name: e.getAttribute("aria-label"), text: e.innerText.replace(/\s+/g, " ").trim(), hiddenWrap: e.firstElementChild?.getAttribute("aria-hidden"), letters: e.querySelectorAll(".lp-bl").length }; });
  check("h1: accessible name is the plain text; the letters sit in an aria-hidden wrapper; visible text unchanged", h.name === "A personal tutor for curious kids." && h.text === h.name && h.hiddenWrap === "true" && h.letters > 20, JSON.stringify(h));
  const before = await page.evaluate(() => { const r = document.querySelector("h1").getBoundingClientRect(); return [r.width, r.height]; });
  const box = await page.evaluate(() => { const l = document.querySelectorAll("h1 .lp-bl")[6]; const r = l.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (PHONE) { await page.touchscreen.tap(box.x, box.y); } else { await page.mouse.move(box.x - 40, box.y); await page.mouse.move(box.x, box.y, { steps: 4 }); }
  await sleep(120);
  const anim = await page.evaluate(() => document.querySelectorAll("h1 .lp-bl")[6].getAnimations().length);
  if (RM) check("reduced motion: a letter does not bounce", anim === 0, String(anim));
  else check(PHONE ? "a tap bounces a letter (WAAPI animation running)" : "hovering a letter bounces it (WAAPI animation running)", anim === 1, String(anim));
  await sleep(600);
  const after = await page.evaluate(() => { const r = document.querySelector("h1").getBoundingClientRect(); return [r.width, r.height]; });
  check("no layout shift from the bounce (heading box unchanged)", Math.abs(before[0] - after[0]) < 0.5 && Math.abs(before[1] - after[1]) < 0.5, JSON.stringify({ before, after }));
  check("no console errors (letters)", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

// ---------- 3. star cursor ----------
{
  const { page, errors } = await open();
  await page.waitForSelector('[data-testid="sound-toggle"]', { timeout: 20000 }); await sleep(2500);
  const has = await page.evaluate(() => !!document.querySelector(".lp-starwrap"));
  if (PHONE) {
    check("touch device: no star cursor element at all", !has);
  } else {
    check("desktop mouse: the star element exists, hidden until the mouse moves, aria-hidden, pointer-events none", has && await page.evaluate(() => { const w = document.querySelector(".lp-starwrap"), s = document.querySelector(".lp-star"); return w.getAttribute("aria-hidden") === "true" && getComputedStyle(s).pointerEvents === "none" && s.dataset.show === "0" && document.querySelector(".lp").dataset.star === undefined; }));
    await page.mouse.move(300, 600); await page.mouse.move(420, 640, { steps: 6 }); await sleep(2500); // software rendering draws few frames: give the easing time to arrive
    let r = await page.evaluate(() => { const s = document.querySelector(".lp-star"); const b = s.getBoundingClientRect(); return { show: s.dataset.show, mode: s.dataset.mode, root: document.querySelector(".lp").dataset.star, cx: b.left + b.width / 2, cy: b.top + b.height / 2, cur: getComputedStyle(document.body).cursor }; });
    check("moving the mouse shows the star at the pointer (native cursor hidden while it is up)", r.show === "1" && r.root === "on" && Math.abs(r.cx - 420) < 6 && Math.abs(r.cy - 640) < 6, JSON.stringify(r));
    check(RM ? "reduced motion: no sparkle trail" : "a sparkle trail appears while moving (at most 6 elements)", RM ? (await page.evaluate(() => document.querySelectorAll(".lp-star-spark").length === 6 && [...document.querySelectorAll(".lp-star-spark")].every((e) => e.getAnimations().length === 0))) : (await page.evaluate(() => document.querySelectorAll(".lp-star-spark").length <= 6 && [...document.querySelectorAll(".lp-star-spark")].some((e) => e.getAnimations().length > 0))));
    const link = await page.evaluate(() => { const a = document.querySelector('[data-testid="nav-try"]'); const b = a.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    await page.mouse.move(link.x, link.y, { steps: 5 }); await sleep(350);
    check("over a button or link the star grows (mode link)", (await page.evaluate(() => document.querySelector(".lp-star").dataset.mode)) === "link");
    const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("data-testid"), [link.x, link.y]);
    check("the star never blocks a click: the link is what is under the pointer", under === "nav-try", String(under));
    // a text field: the native text cursor takes over
    await page.evaluate(() => { const i = document.createElement("input"); i.id = "tmp-in"; i.style.cssText = "position:fixed;left:200px;top:300px;width:200px;height:40px;z-index:50"; document.querySelector(".lp").appendChild(i); });
    await page.mouse.move(300, 320, { steps: 4 }); await sleep(300);
    r = await page.evaluate(() => ({ show: document.querySelector(".lp-star").dataset.show, root: document.querySelector(".lp").dataset.star, cur: getComputedStyle(document.getElementById("tmp-in")).cursor }));
    check("over a text input the star steps aside and the native text cursor shows", r.show === "0" && r.root === "text" && r.cur !== "none", JSON.stringify(r));
    await page.evaluate(() => document.getElementById("tmp-in").remove());
    await page.mouse.move(700, 500, { steps: 3 }); await sleep(200);
    check("and the star comes back off the field", (await page.evaluate(() => document.querySelector(".lp-star").dataset.show)) === "1");
  }
  check("no console errors (cursor)", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

// ---------- 4. Fair Share Market ----------
{
  const { page, errors } = await open();
  await page.waitForSelector("#beat-math", { timeout: 20000 }); await sleep(2500);
  const tally = () => page.evaluate(() => {
    const baskets = [...document.querySelectorAll('[data-testid="basket-count"]')].map((t) => { const r = t.getBoundingClientRect(); return r.left + r.width / 2; });
    const crate = document.querySelector(".lp-mk-n12").getBoundingClientRect();
    const out = { moved: 0, crate: 0, per: [0, 0, 0] };
    for (const o of document.querySelectorAll('[data-testid="orange"]')) {
      const r = o.getBoundingClientRect(), cx = r.left + r.width / 2;
      const k = baskets.findIndex((b) => Math.abs(b - cx) < (baskets[1] - baskets[0]) / 2.1);
      if (k >= 0 && r.top + r.height / 2 < crate.top + 30 + 9999) out.per[k]++; else out.crate++;
    }
    out.moved = out.per.reduce((a, b) => a + b, 0);
    return out;
  });
  const sec = await page.evaluate(() => { const e = document.getElementById("beat-math"); const r = e.getBoundingClientRect(); return { h: r.height, top: r.top + scrollY }; });
  const pinned = await page.evaluate(() => document.querySelector(".lp")?.classList.contains("lp-pin"));
  check(RM ? "reduced motion: the math beat is not pinned (static)" : "the math beat is tall and scrolls through a sticky frame", RM ? !pinned : sec.h > H * 2, JSON.stringify({ h: sec.h, H }));
  const label = await page.evaluate(() => document.querySelector('[data-testid="math-label"]')?.textContent?.trim());
  check('the label reads "Pretend market · a practice scene"', /Pretend market · a practice scene/.test(label), String(label));
  if (RM) {
    await goto(page, "beat-math");
    const t = await tally();
    check("reduced motion: static final state, 12 oranges sorted 4 / 4 / 4", t.per.join() === "4,4,4" && t.crate === 0, JSON.stringify(t));
    check("reduced motion: the answer sentence is fully visible", (await page.evaluate(() => +getComputedStyle(document.querySelector('[data-testid="math-answer"]')).opacity)) === 1);
  } else {
    await page.evaluate((y) => scrollTo(0, y), sec.top); await sleep(900);
    const t0 = await tally();
    check("start of the beat: all 12 oranges are in the crate, none in a basket", t0.per.join() === "0,0,0" && t0.crate === 12, JSON.stringify(t0));
    await page.evaluate((y) => scrollTo(0, y), sec.top + (sec.h - H) * 0.5); await sleep(900);
    const t1 = await tally();
    check("half way: some have hopped, some are still in the crate", t1.moved > 2 && t1.moved < 12 && t1.crate > 0, JSON.stringify(t1));
    await page.evaluate((y) => scrollTo(0, y), sec.top + (sec.h - H) - 4); await sleep(900);
    const t2 = await tally();
    check("end of the beat: 12 oranges sorted 4 / 4 / 4, none left in the crate", t2.per.join() === "4,4,4" && t2.crate === 0, JSON.stringify(t2));
    check("the answer sentence has faded in", (await page.evaluate(() => +getComputedStyle(document.querySelector('[data-testid="math-answer"]')).opacity)) > 0.99);
  }
  check("no console errors (math)", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}
{ // no JavaScript: static state, label, answer
  const { page } = await open({ nojs: true });
  await sleep(1200);
  const r = await page.evaluate(() => ({ oranges: document.querySelectorAll('[data-testid="orange"]').length, ans: document.querySelector('[data-testid="math-answer"]')?.textContent, op: +getComputedStyle(document.querySelector('[data-testid="math-answer"]')).opacity, label: document.querySelector('[data-testid="math-label"]')?.textContent, h2: document.querySelector("#b-math")?.getAttribute("aria-label"),
    out: [...document.querySelectorAll('[data-testid="orange"]')].filter((o) => o.getBoundingClientRect().left > document.querySelector(".lp-mk-n12").getBoundingClientRect().right + 20).length }));
  check("no JavaScript: the math beat shows the sorted state, the sentence (opacity 1), the label and its heading", r.oranges === 12 && /4 in each/.test(r.ans) && r.op === 1 && /Pretend market/.test(r.label) && r.h2 === "Share fairly, one by one." && r.out === 12, JSON.stringify(r));
  await page.close();
}
await browser.close();
const bad = checks.filter((c) => !c.ok);
console.log(bad.length ? `\n${bad.length} FAILED of ${checks.length}` : `\nALL ${checks.length} PASSED`);
process.exit(bad.length ? 1 : 0);
