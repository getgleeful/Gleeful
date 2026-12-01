// Time-travel scene smoke (docs/TIME_TRAVEL.md steps 3-4) in headless Chrome. Needs a TEST build (NEXT_PUBLIC_TEST_HOOKS=1) and a running server:
//   ORIGIN=http://localhost:3666 node scripts/era-smoke.mjs            (all viewports below, then a desktop shot)
//   ORIGIN=... ONLY=390x844 RM=1 node scripts/era-smoke.mjs            (one viewport, reduced motion)
// /api/taste and /api/voice are STUBBED (no model, no ElevenLabs). Software GL: behaviour, layout and screenshots, NEVER fps.
// `?era=on` (test builds only) skips the device gate (this box has 2 cores) and the 22 fps check. Screenshots land in scripts/out/era-*.png.
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ORIGIN = process.env.ORIGIN || "http://localhost:3666";
const OUT = fileURLToPath(new URL("./out/", import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
const VIEWS = process.env.ONLY ? [process.env.ONLY.split("x").map(Number)] : [[390, 844], [360, 740], [412, 915], [1280, 800]];
const RMS = process.env.RM === "1" ? [true] : process.env.RM === "0" ? [false] : [false, true];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (n, ok, d = "") => { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${n} ${d}`); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const REPLY = (era, extra = {}) => ({
  reply: "Let's travel back to ancient Egypt, long before your grandparents were born.", turnsLeft: 2, mode: "story", part: 1, board: "Ancient Egypt", topic: "Ancient Egypt", choices: ["Who built the pyramids?", "What did people eat?"], era,
  beats: [
    { visual: "title_card", card: "Ancient Egypt", text: "We arrive by the great river, where a huge pyramid rises from the sand.", props: ["pyramid", "palm_tree"], cam: "wide" },
    { visual: "place_card", card: "The Nile", text: "A pharaoh-style king watches from beside the road, and children carry baskets of grain.", props: ["pharaoh", "basket"], cam: "medium" },
    { visual: "date_card", card: "2500 BC", text: "Look at the treasure chest. People kept their finest things safe.", props: ["treasure_chest"], cam: "close" },
  ],
  pause: { question: "Would you like to know how they built the pyramids?", topic: "Ancient Egypt" }, ...extra,
});
async function run(W, H, rm, opts = {}) {
  const tag = `${W}x${H}${rm ? "-rm" : ""}${opts.tag ? "-" + opts.tag : ""}`;
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon|404/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem("gleeful.grownup.v1", "no"); } catch {} delete window.SpeechSynthesisUtterance; });
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  if (rm) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    const json = (s, b) => r.respond({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname.startsWith("/audio/")) return r.respond({ status: 404, body: "" });
    if (u.pathname === "/api/voice") return json(200, { configured: false, public: false, landing: false });
    if (opts.failFiles && u.pathname.startsWith("/assets/scenes/")) return r.abort("failed");
    if (u.pathname !== "/api/taste") return r.continue();
    if (r.method() === "GET") return json(200, { available: true, maxTurns: 3, used: 0 });
    return json(200, REPLY(opts.era ?? "egypt", opts.extra));
  });
  await page.goto(ORIGIN + (opts.url ?? "/?test=1&era=on&storyms=7"), { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 45000 });
  await sleep(1200);
  await page.click('[data-testid="pick-leo"]'); await page.waitForSelector("#class-q"); await sleep(500);
  const stop = await page.$('[data-testid="taste-stop"]'); if (stop) { await stop.click(); await sleep(150); }
  await page.type("#class-q", "Take me to ancient Egypt"); await page.keyboard.press("Enter");
  await page.waitForSelector('[data-testid="story-choose"]', { timeout: 40000 });
  const era = () => page.evaluate(() => window.__era?.() ?? null);
  const shot = async (name) => { await page.screenshot({ path: `${OUT}era-${tag}-${name}.png` }); };
  const geom = () => page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
    const T = window.__teacher; const cam = null;
    return { live: r('[data-testid="taste-live"]'), tag: r('[data-testid="era-label"]'), vh: innerHeight, vw: innerWidth, docW: document.documentElement.scrollWidth };
  });
  // Where is Leo's head on screen? (test hook __project projects a named scene object; fall back to the rig root + 1.65 m)
  const faceY = () => page.evaluate(() => {
    const t = window.__teacher; if (!t?.rig?.root) return null;
    const p = t.rig.root.position;
    // project through the live camera via the stage hook
    return window.__faceTop?.(p.x, p.y + 1.62, p.z) ?? null;
  });
  await sleep(1500); // the chooser is up: era files load now
  const e0 = await era();
  check(`${tag}: chooser shown, era files loading or ready`, e0 !== null && (e0.load?.status === "ready" || e0.load?.status === "loading" || e0.load === null), JSON.stringify(e0?.load));
  await page.click('[data-testid="story-full"]');
  await page.waitForFunction(() => window.__era?.().on === true, { timeout: 40000 }).catch(() => {});
  const e0cam = (await era())?.cam;
  await sleep(rm ? 700 : 2200);
  const waitCap = (t) => page.waitForFunction((t) => document.querySelector('[data-testid="story-caption"]')?.textContent?.includes(t), { timeout: 40000 }, t).catch(() => {});
  await waitCap("great river");
  await sleep(2500);
  let e1 = await era();
  check(`${tag}: era scene is on (camera inside Egypt), Leo placed`, !!e1?.on && e1.era === "egypt", JSON.stringify({ on: e1?.on, era: e1?.era, phase: e1?.phase }));
  check(`${tag}: beat 1 props are on stage (pyramid from a file, palm_tree from the kit)`, e1 && e1.props.includes("pyramid") && e1.props.includes("palm_tree") && e1.kinds.includes("pyramid:file") && e1.kinds.includes("palm_tree:prim"), JSON.stringify(e1?.kinds));
  check(`${tag}: camera preset wide on beat 1`, e0cam === "wide", String(e0cam));
  const tag1 = await geom();
  check(`${tag}: pretend label visible`, !!tag1.tag && tag1.tag.right <= tag1.vw && tag1.tag.left >= 0, JSON.stringify(tag1.tag));
  check(`${tag}: no debug overlay without ?perf=1`, !(await page.$('[data-testid="perf-overlay"]')) && !(await page.$('[data-testid="voice-perf"]')));
  check(`${tag}: label text is the short pretend line`, (await page.$eval('[data-testid="era-label"]', (e) => e.textContent)).includes("A pretend picture, not the real thing."));
  await shot("beat1");
  const ri = await page.evaluate(() => window.__renderInfo?.());
  console.log(`INFO  ${tag} render counts (software GL, a count not a speed): ${JSON.stringify(ri)}`);
  await waitCap("pharaoh-style");
  await sleep(1800);
  const e2 = await era();
  check(`${tag}: beat 2 adds pharaoh + basket, earlier props stay (4 on stage)`, e2 && ["pyramid", "palm_tree", "pharaoh", "basket"].every((p) => e2.props.includes(p)), JSON.stringify(e2?.props));
  check(`${tag}: camera preset medium on beat 2`, e2?.cam === "medium", String(e2?.cam));
  await shot("beat2");
  await waitCap("treasure chest");
  await sleep(1800);
  const e3 = await era();
  check(`${tag}: beat 3 adds the chest (5 = the cap) and uses the close preset`, e3 && e3.props.length === 5 && e3.cam === "close", JSON.stringify({ n: e3?.props.length, cam: e3?.cam }));
  const g3 = await geom();
  check(`${tag}: nothing clipped (no sideways scroll, card inside the viewport)`, g3.live && g3.live.bottom <= g3.vh + 1 && g3.docW <= g3.vw, JSON.stringify(g3));
  await shot("beat3");
  await page.waitForSelector('[data-testid="story-pause"]', { timeout: 60000 }).catch(() => {});
  await sleep(600);
  await shot("pause");
  const gp = await geom();
  check(`${tag}: at the pause the card is short (question box folded away) and clear of the label`, gp.live && gp.tag && gp.live.top > gp.tag.bottom + 150, JSON.stringify({ live: gp.live, tag: gp.tag }));
  // Not now: the story ends, the warp brings the classroom back, everything is disposed.
  const no = await page.$('[data-testid="story-no"]'); if (no) await no.click();
  await page.waitForFunction(() => window.__era?.().phase === "idle" && window.__era?.().on === false, { timeout: 30000 }).catch(() => {});
  const e4 = await era();
  check(`${tag}: after the story the classroom is back and the era is disposed (no props, no era on)`, e4 && !e4.on && e4.props.length === 0 && e4.phase === "idle", JSON.stringify({ on: e4?.on, props: e4?.props, phase: e4?.phase, load: e4?.load }));
  await sleep(2500); // the leftover picture card is cleared a moment after the warp back
  check(`${tag}: after: no leftover picture card over the blackboard (story-panel gone)`, !(await page.$('[data-testid="story-panel"]')));
  await shot("after");
  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}
async function fallback(W, H, name, opts, url) {
  // The scene must NOT start: cards show instead, and the story still completes.
  const tag = `${W}x${H}-${name}`;
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem("gleeful.grownup.v1", "no"); } catch {} delete window.SpeechSynthesisUtterance; });
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url()); const json = (s, b) => r.respond({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname.startsWith("/audio/")) return r.respond({ status: 404, body: "" });
    if (u.pathname === "/api/voice") return json(200, { configured: false, public: false, landing: false });
    if (opts.failFiles && u.pathname.startsWith("/assets/scenes/")) return r.abort("failed");
    if (u.pathname !== "/api/taste") return r.continue();
    if (r.method() === "GET") return json(200, { available: true, maxTurns: 3, used: 0 });
    return json(200, REPLY("egypt"));
  });
  await page.goto(ORIGIN + url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 45000 });
  await sleep(1000);
  await page.click('[data-testid="pick-leo"]'); await page.waitForSelector("#class-q"); await sleep(400);
  const stop = await page.$('[data-testid="taste-stop"]'); if (stop) { await stop.click(); await sleep(150); }
  await page.type("#class-q", "Take me to ancient Egypt"); await page.keyboard.press("Enter");
  await page.waitForSelector('[data-testid="story-choose"]', { timeout: 40000 });
  await sleep(2500);
  await page.click('[data-testid="story-full"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="story-caption"]')?.textContent?.includes("great river"), { timeout: 40000 });
  await sleep(2500);
  const st = await page.evaluate(() => ({ era: window.__era?.() ?? null, cards: !!document.querySelector('[data-testid="story-panel"]'), label: !!document.querySelector('[data-testid="era-label"]') }));
  check(`${tag}: no 3D scene, the cards show instead`, (!st.era || !st.era.on) && st.cards && !st.label, JSON.stringify({ on: st.era?.on, cards: st.cards, label: st.label }));
  await page.screenshot({ path: `${OUT}era-${tag}.png` });
  await page.waitForSelector('[data-testid="story-pause"]', { timeout: 60000 }).catch(() => {});
  check(`${tag}: the story still reaches its pause`, !!(await page.$('[data-testid="story-pause"]')));
  await page.close();
}
if (!process.env.FB) for (const [W, H] of VIEWS) for (const rm of RMS) await run(W, H, rm);
if (!process.env.ONLY || process.env.FB) {
  await fallback(390, 844, "files-fail", { failFiles: true }, "/?test=1&era=on&storyms=7");
  await fallback(390, 844, "device-gate", {}, "/?test=1&era=try&storyms=7"); // era=try: opted in but WITHOUT skipping the device checks; this 2-core box is below the 4-core gate, so the gate itself must say no
  await fallback(390, 844, "default-off", {}, "/?test=1&storyms=7"); // staged rollout: no opt-in = no 3D scene
}
await browser.close();
console.log(bad ? `${bad} FAILED` : "All passed");
process.exit(bad ? 1 : 0);
