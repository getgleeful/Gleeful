// Tester round on Stage E (5 Dec 2026): adversarial browser checks that the builders' smokes do not make.
//   ORIGIN=http://localhost:3222 node scripts/tester-stage-e.mjs        (TEST build: reads window.__sound)
// One Chrome at a time. Known-open findings are tagged [OPEN] so a FAIL there is the bug, not a flake; a failing [OPEN] check turns green when it is fixed.
//   D  deep links (#beat-safe, #beat-cost, #faq) must land on their beat even though the Math beat grows to 300svh after hydration
//   K  keyboard scroll (PageDown / Space / ArrowDown) must still scroll after a click in the hero (overflow:hidden on .lp-class)
//   S  sound: one AudioContext and no stacked loops after rapid scrolling, throwing localStorage, Save-Data, tampered saved value
//   M  math: scrolling back up shows the same orange positions as scrolling down; oranges only move forward
//   P  /sign-in uses the shared header, skip link and main landmark
import puppeteer from "puppeteer-core";
const ORIGIN = process.env.ORIGIN || "http://localhost:3222";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const check = (n, ok, d = "") => { checks.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n} ${String(d).slice(0, 400)}`); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const real = (e) => e.filter((x) => !/Failed to load resource/.test(x));
async function open(path, { w = 1440, h = 900, pre = null, arg = null, rm = false } = {}) {
  const page = await browser.newPage(); const errors = [], audio = [];
  page.on("pageerror", (e) => errors.push("pageerror " + e));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) errors.push(m.type() + " " + m.text()); });
  await page.evaluateOnNewDocument(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error("CSP " + e.violatedDirective + " " + e.blockedURI));
    window.__ac = { ctx: 0, active: new Set() };
    const O = window.AudioContext;
    window.AudioContext = class extends O { constructor(...a) { super(...a); window.__ac.ctx++; }
      createBufferSource() { const s = super.createBufferSource(); const st = s.start.bind(s), sp = s.stop.bind(s);
        s.start = (...a) => { if (s.loop) window.__ac.active.add(s); return st(...a); }; s.stop = (...a) => { if (s.loop) window.__ac.active.delete(s); return sp(...a); }; return s; } };
  });
  if (pre) await page.evaluateOnNewDocument(pre, arg);
  await page.setViewport({ width: w, height: h });
  if (rm) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", (r) => { const u = new URL(r.url()); if (u.pathname.startsWith("/assets/audio/landing/")) audio.push(u.pathname.split("/").pop());
    const j = (b) => r.respond({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname === "/api/voice") return j({ configured: false, public: false, landing: false });
    if (u.pathname === "/api/taste" && r.method() === "GET") return j({ available: true, maxTurns: 3, used: 0 });
    r.continue(); });
  await page.goto(ORIGIN + path, { waitUntil: "domcontentloaded" }); await sleep(3500);
  return { page, errors, audio };
}
const goto = (page, id) => page.evaluate((id) => window.scrollTo(0, document.getElementById(id).getBoundingClientRect().top + scrollY), id);
const ids = ["beat-hello", "beat-past", "beat-math", "beat-safe", "beat-cost"];

// D. deep links [OPEN]
for (const [w, h] of [[1440, 900], [390, 844]]) for (const hash of ["beat-safe", "beat-cost", "faq"]) {
  const { page } = await open("/?test=1#" + hash, { w, h }); await sleep(4000);
  const r = await page.evaluate((id) => ({ y: Math.round(scrollY), top: Math.round(document.getElementById(id).getBoundingClientRect().top) }), hash);
  check(`[OPEN] D ${w}px: /#${hash} lands on its beat (its top within 200px of the viewport top)`, Math.abs(r.top) < 200, JSON.stringify(r));
  await page.close();
}

// K. keyboard scroll after a click in the hero [OPEN]
for (const key of ["PageDown", "Space", "ArrowDown"]) {
  const { page } = await open("/?test=1"); await page.mouse.click(300, 500); await sleep(400);
  await page.keyboard.press(key); await sleep(1800);
  const y = await page.evaluate(() => Math.round(scrollY));
  check(`[OPEN] K ${key} after a click on the hero scrolls the page`, y > 20, `scrollY=${y}`);
  await page.close();
}

// S. sound
{ const { page, errors, audio } = await open("/?test=1");
  let c = await page.evaluate(() => window.__ac.ctx); check("S1 no AudioContext and no audio request before the first gesture", c === 0 && audio.length === 0, JSON.stringify({ c, audio }));
  await page.mouse.click(700, 450); await sleep(1200);
  for (let i = 0; i < 80; i++) { await goto(page, ids[(i * 7 + (i >> 2)) % 5]); await sleep(60 + ((i * 37) % 120)); }
  await goto(page, "beat-hello"); await sleep(5000);
  const s = await page.evaluate(() => ({ ctx: window.__ac.ctx, loops: window.__ac.active.size, t: window.__sound.state().targets }));
  const want = Object.entries(s.t).filter(([k, v]) => v > 0 && (k.startsWith("music") || k.startsWith("amb"))).length;
  check("S2 after 80 rapid beat jumps: one AudioContext and only the current beat's loops run", s.ctx === 1 && s.loops === want, JSON.stringify({ ...s, want }));
  check("S3 no console errors or warnings", real(errors).length === 0, JSON.stringify(real(errors).slice(0, 3)));
  await page.close(); }
{ const { page, errors } = await open("/?test=1", { pre: () => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("denied", "SecurityError"); }, configurable: true }); } });
  await page.click('[data-testid="sound-toggle"]'); await sleep(600);
  let s = await page.evaluate(() => window.__sound.state()); const off = !s.enabled;
  await page.click('[data-testid="sound-toggle"]'); await sleep(1500); s = await page.evaluate(() => window.__sound.state());
  check("S4 localStorage throws: page loads, toggle off then on works, nothing throws", off && s.enabled && s.started && real(errors).length === 0, JSON.stringify(real(errors).slice(0, 2)));
  await page.close(); }
{ const { page, audio } = await open("/?test=1", { pre: () => { Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true }); } });
  const s0 = await page.evaluate(() => window.__sound.state()); await page.mouse.click(700, 450); await sleep(800);
  check("S5 Save-Data: starts off and a click on the page fetches nothing", !s0.enabled && audio.length === 0, JSON.stringify(audio));
  await page.close(); }
for (const v of ["ON", "{\"a\":1}", "__proto__", "x".repeat(100000)]) {
  const { page, errors } = await open("/?test=1", { pre: (v) => { localStorage.setItem("gleeful.sound", v); }, arg: v });
  const s = await page.evaluate(() => window.__sound.state());
  check(`S6 tampered saved sound value (${v.slice(0, 8)}, ${v.length} chars) is ignored: default on, no errors`, s.enabled && real(errors).length === 0, JSON.stringify(real(errors).slice(0, 2)));
  await page.close();
}

// M. math monotonic and repeatable
{ const { page } = await open("/?test=1");
  const sec = await page.evaluate(() => { const e = document.getElementById("beat-math"); const r = e.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height }; });
  const sig = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="orange"]')].map((o) => { const r = o.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; }));
  const ys = []; for (let y = sec.top - 100; y <= sec.top + sec.h; y += 60) ys.push(Math.round(y));
  const down = [], up = [];
  for (const y of ys) { await page.evaluate((y) => window.scrollTo(0, y), y); await sleep(120); down.push(await sig()); }
  for (const y of [...ys].reverse()) { await page.evaluate((y) => window.scrollTo(0, y), y); await sleep(120); up.push(await sig()); }
  up.reverse(); let diff = 0, back = 0;
  for (let i = 0; i < ys.length; i++) for (let k = 0; k < 12; k++) { if (Math.abs(down[i][k][0] - up[i][k][0]) > 2 || Math.abs(down[i][k][1] - up[i][k][1]) > 2) diff++; if (i && down[i][k][0] < down[i - 1][k][0] - 2) back++; }
  check("M1 scrolling back up shows the same orange positions as going down (no flicker)", diff === 0, `diff=${diff}`);
  check("M2 each orange only moves forward while scrolling down", back === 0, `back=${back}`);
  await page.close(); }

// P. /sign-in shell [OPEN]
{ const { page } = await open("/sign-in");
  const m = await page.evaluate(() => ({ header: !!document.querySelector("header"), skip: !!document.querySelector('a[href="#main"]'), main: !!document.querySelector("main"), title: document.title }));
  check("[OPEN] P /sign-in has the shared header, a skip link and a main landmark", m.header && m.skip && m.main, JSON.stringify(m));
  check("[OPEN] P /sign-in title does not repeat the brand", !/Gleeful.*Gleeful/.test(m.title), m.title);
  await page.close(); }
await browser.close();
console.log(checks.every(Boolean) ? "ALL PASS" : `${checks.filter((c) => !c).length} FAILED`);
process.exit(checks.every(Boolean) ? 0 : 1);
