// GLB teachers (Leo and Mia as rigged characters) in the browser: every gesture and act plays, walking, pointing,
// interruption, hostile ids, stale turns, no CSP violations, and screenshots to compare with the procedural rig.
// Needs a TEST build (NEXT_PUBLIC_TEST_HOOKS=1) whose controller exposes window.__ctl.
//   SMOKE_URL=http://localhost:3333/learn?test=1&rig=glb       [TEACHER=leo|mia] [W=390 H=844 TAG=p] [RM=1] node scripts/glb-smoke.mjs
//   SMOKE_URL=http://localhost:3333/learn?test=1&rig=procedural EXPECT=procedural TAG=proc node scripts/glb-smoke.mjs   (the same run on the procedural rig, for the screenshots)
//   FALLBACK=1 ... blocks /assets/characters/* so the GLB load fails: the procedural rig must appear and everything still works.
// Software rendering: behaviour and screenshots, never fps. Triangle and draw-call counts come from the renderer's info.
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import sharp from "sharp";
import { fileURLToPath } from "node:url";
const TARGET = process.env.SMOKE_URL || "http://localhost:3333/learn?test=1&rig=glb";
const OUT = fileURLToPath(new URL("./out/", import.meta.url)); fs.mkdirSync(OUT, { recursive: true });
const W = Number(process.env.W || 1280), H = Number(process.env.H || 720), TAG = process.env.TAG || "d";
const WHO = process.env.TEACHER || "leo";
const EXPECT = process.env.EXPECT || (process.env.FALLBACK ? "procedural" : "glb");
const RM = !!process.env.RM;
const CLIPS = new Set(["idle", "walk", "run", "jump", "jump_down", "run_upstairs", "sit", "look_around", "bow", "swim", "laugh_01", "greet_01", "cheer", "agree", "climb", "clap", "wave_goodbye_01", "t_think", "t_wave", "t_explain", "t_cheer", "t_laugh", "t_hop"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, d = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${n} ${d}`); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
if (RM) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
const errors = [], files = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error" || /Refused|Content Security/i.test(m.text())) errors.push(m.text()); });
page.on("response", (r) => { if (r.url().includes("/assets/characters/")) files.push(r.status() + " " + r.url().split("/characters/")[1]); });
await page.evaluateOnNewDocument(() => document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.violatedDirective} ${e.blockedURI}`)));
if (process.env.FALLBACK) {
  await page.setRequestInterception(true);
  page.on("request", (r) => (r.url().includes("/assets/characters/") ? r.abort() : r.continue()));
}
await page.setViewport({ width: W, height: H });
await page.goto(TARGET, { waitUntil: "domcontentloaded" });
await page.waitForSelector("canvas", { timeout: 30000 });
await page.waitForFunction((who) => !!window.__teachers?.[who], { timeout: 40000 }, WHO);
await sleep(1500);
const isGlb = await page.evaluate((who) => !!window.__teachers[who].rig.glb, WHO);
check(`rig is ${EXPECT}`, EXPECT === "glb" ? isGlb : !isGlb, `glb=${isGlb}`);
if (EXPECT === "glb") check("character files fetched (200)", ["leo.glb", "mia.glb", "clips.glb"].filter((f) => f.startsWith(WHO) || f === "clips.glb").every((f) => files.some((x) => x === "200 " + f)), files.join(","));
if (process.env.FALLBACK) check("failed load shows no error to the visitor", errors.filter((e) => !/Failed to load resource|ERR_FAILED|net::/i.test(e)).length === 0, errors.slice(0, 3).join(" | "));
await page.screenshot({ path: `${OUT}${TAG}-glb-0-onboarding.png` });
await page.click(`[data-testid="pick-${WHO}"]`); await sleep(300);
await page.click('[data-testid="start"]');
await page.waitForSelector('[data-testid="demo-badge"]', { timeout: 20000 });
await page.waitForFunction(() => document.querySelector('[data-testid="state"]')?.getAttribute("data-state") === "idle", { timeout: 30000 });
await sleep(800);
const preErr = errors.length;

const call = (name, args, stale = false) => page.evaluate((name, args, stale) => {
  const c = window.__ctl; const id = "r" + Math.random();
  c.responseTurn.set(id, stale ? c.s.conv.turnId - 1 : c.s.conv.turnId);
  const before = c.s.rejectedCommands, sb = c.s.staleDropped;
  c.events.onToolCall(id, "c" + Math.random(), name, JSON.stringify(args));
  return { rej: c.s.rejectedCommands - before, stale: c.s.staleDropped - sb };
}, name, args, stale);
const dbg = () => page.evaluate((who) => { const t = window.__teachers[who]; return { ...t.animator.debug, y: t.rig.root.position.y, x: t.rig.root.position.x, z: t.rig.root.position.z, pointed: t.animator.pointed }; }, WHO);
const seen = new Set();
const note = (d) => { if (d.upper) { seen.add(d.upper); seen.add(d.lower); } };
const shot = (name) => page.screenshot({ path: `${OUT}${TAG}-glb-${name}.png` });
/** Wait until `pick(debug)` is truthy, polling; returns the last debug and whether it happened. */
async function until(pick, ms, shotAt = null, shotName = null) {
  const t0 = Date.now(); let shotDone = false, d = await dbg();
  while (Date.now() - t0 < ms) {
    d = await dbg(); note(d);
    if (shotAt !== null && !shotDone && Date.now() - t0 > shotAt) { shotDone = true; await shot(shotName); }
    if (pick(d)) return [d, true];
    await sleep(60);
  }
  return [d, false];
}

check("hook present", await page.evaluate(() => !!window.__ctl));
const info = await page.evaluate(() => window.__renderInfo?.());
console.log("render info (idle, one teacher in the lesson):", JSON.stringify(info));
if (EXPECT === "glb") {
  const tri = await page.evaluate((who) => { const g = window.__teachers[who].rig.skinned.geometry; return (g.index?.count ?? 0) / 3; }, WHO);
  console.log("character triangles:", tri);
  check("character triangle count is 90k-100k (full detail, not simplified; 7 Dec 2026)", tri > 90000 && tri < 100000, String(tri));
}

// ---------------------------------------------------------------- gestures
for (const g of ["wave", "nod", "thumbs_up", "shrug", "think", "open_hands"]) {
  const r = await call("gesture", { gesture: g });
  check(`gesture ${g}: accepted`, r.rej === 0 && r.stale === 0, JSON.stringify(r));
  const [, started] = await until((d) => d.gesture === g, 6000);
  check(`gesture ${g}: started`, started);
  await sleep(g === "wave" ? 700 : 500); await shot(`gesture-${g}`);
  const [d2, ended] = await until((d) => !d.gesture, 8000);
  check(`gesture ${g}: returned to idle`, ended && Math.abs(d2.y) < 0.06, `y=${d2.y?.toFixed(3)}`);
  await sleep(500);
}
// ---------------------------------------------------------------- acts (the classroom allows run, jump, eat, sit, clap)
const SEC = { run: 2.6, jump: 1.3, hop: 1.9, eat: 3.4, sit: 3.4, clap: 2.2 };
for (const a of Object.keys(SEC)) {
  const r = await call("act", { action: a });
  check(`act ${a}: accepted`, r.rej === 0 && r.stale === 0, JSON.stringify(r));
  let peak = 0;
  const t0 = Date.now(); let started = false, shotDone = false, d = await dbg();
  while (Date.now() - t0 < (SEC[a] * (RM ? 0.5 : 1) + 16) * 1000) {
    d = await dbg(); note(d); peak = Math.max(peak, d.y);
    if (d.action === a) started = true;
    if (started && !shotDone && Date.now() - t0 > SEC[a] * (a === "jump" ? 380 : 560)) { shotDone = true; await shot(`act-${a}`); }
    if (started && !d.action) break;
    await sleep(60);
  }
  check(`act ${a}: started`, started);
  check(`act ${a}: returned to idle`, d.action === null);
  if (a === "jump" && EXPECT === "glb") check("jump: " + (RM ? "small with reduced motion" : "visible"), RM ? peak < 0.2 : peak > 0.08, "peak " + peak.toFixed(2));
  // The crossfade back to idle takes a moment (and software rendering runs slowly): wait for the floor, do not guess a delay.
  [d] = await until((x) => Math.abs(x.y) < 0.06 && (EXPECT !== "glb" || (x.upper === "idle" && x.lower === "idle")), 6000);
  check(`act ${a}: back on the floor, layers back to idle`, Math.abs(d.y) < 0.06 && (EXPECT !== "glb" || (d.upper === "idle" && d.lower === "idle")), `y=${d.y.toFixed(3)} ${d.upper}/${d.lower}`);
}
// ---------------------------------------------------------------- walk to a spot
{
  const r = await call("moveTeacherTo", { spot: "board_side" });
  check("walk: accepted", r.rej === 0, JSON.stringify(r));
  const [, walking] = await until((d) => d.walking, 6000);
  check("walk: started", walking);
  await sleep(500); await shot("walk");
  if (EXPECT === "glb") { const d = await dbg(); check("walk: plays a locomotion clip", d.lower === "walk" || d.lower === "run", `${d.upper}/${d.lower}`); }
  const [d2, done] = await until((d) => !d.walking, 20000);
  check("walk: arrived and stopped", done && Math.hypot(d2.x + 1.35, d2.z + 1.75) < 0.2, `at ${d2.x.toFixed(2)},${d2.z.toFixed(2)}`);
  await sleep(700);
  const d3 = await dbg();
  check("walk: back to the idle clip, on the floor", Math.abs(d3.y) < 0.06 && (EXPECT !== "glb" || d3.lower === "idle"), `${d3.upper}/${d3.lower}`);
  await call("moveTeacherTo", { spot: "center" });
  await until((d) => !d.walking && Math.hypot(d.x + 0.15, d.z + 0.7) < 0.3, 20000);
}
// ---------------------------------------------------------------- point at the board
{
  const r = await call("pointAt", { target: "board" });
  check("pointAt: accepted", r.rej === 0, JSON.stringify(r));
  const [d, ok] = await until((x) => x.pointed === "board", 5000);
  check("pointAt: pointing at the board", ok, `pointing=${d.pointing} pointed=${d.pointed}`);
  await sleep(500); await shot("point");
  const [, ended] = await until((x) => !x.pointing, 8000);
  check("pointAt: ended", ended);
}
// ---------------------------------------------------------------- hostile ids, stale turn, interruption
for (const bad of ["swim", "climb", "fly", "__proto__", "https://evil.example/x.glb", "../../etc/passwd"]) {
  const r = await call("act", { action: bad });
  const d = await dbg();
  check(`act rejected: ${bad}`, r.rej === 1 && d.action === null, JSON.stringify(r));
}
for (const bad of ["backflip", "__proto__", "https://evil.example/x.glb"]) {
  const r = await call("gesture", { gesture: bad });
  const d = await dbg();
  check(`gesture rejected: ${bad}`, r.rej === 1 && d.gesture === null, JSON.stringify(r));
}
{
  const st = await call("act", { action: "jump" }, true);
  const d = await dbg();
  check("stale turn dropped", st.stale === 1 && d.action === null, JSON.stringify(st));
}
await call("act", { action: "sit" });
const [, sitting] = await until((d) => d.action === "sit", 4000);
check("sit running", sitting);
await page.evaluate(() => window.__ctl.sendText("hello"));
const [, stopped] = await until((d) => d.action === null, 3000);
check("a new child turn stops the act", stopped);
// ---------------------------------------------------------------- speaking / thinking pose (the scripted answer)
{
  const t0 = Date.now(); let state = "", shotDone = false;
  while (Date.now() - t0 < 14000) {
    state = await page.$eval('[data-testid="state"]', (e) => e.getAttribute("data-state")).catch(() => "");
    if (state === "speaking" && !shotDone) { shotDone = true; await sleep(700); await shot("speaking"); break; }
    await sleep(100);
  }
  console.log(shotDone ? "speaking shot taken" : "NOTE: never reached the speaking state in 14 s (headless voice); no speaking shot");
  const d = await dbg(); note(d);
  if (EXPECT === "glb") check("speaking: no mouth value is ever claimed", d.mouthOpen === 0);
  if (EXPECT === "glb" && d.face?.swap) {
    // Painted face states, sampled per frame. The mouth is only counted on frames where the state is 'speaking' (headless voice may never get
    // there: then that check is skipped with a NOTE, not failed). A blink is independent of speech and must happen within ~7 s. Reduced motion
    // keeps a static neutral face over the whole window.
    const f = await page.evaluate((who, rm) => new Promise((res) => {
      const a = window.__teachers[who].animator; const el = () => document.querySelector('[data-testid="state"]');
      let b = 0, m = 0, speakMs = 0, last = performance.now(); const t0 = last;
      const tick = () => {
        const now = performance.now(), dt = now - last; last = now;
        const sp = el()?.getAttribute("data-state") === "speaking";
        b = Math.max(b, a.debug.face.blink);
        if (sp) { speakMs += dt; m = Math.max(m, a.debug.face.mouth); }
        if (rm) m = Math.max(m, a.debug.face.mouth); // reduced motion: any mouth value at any time is a failure
        const el0 = now - t0;
        if ((el0 >= 7000 && speakMs >= 2000) || el0 >= 14000) res({ b, m, speakMs: Math.round(speakMs), ms: Math.round(el0) }); else requestAnimationFrame(tick);
      };
      tick();
    }), WHO, RM);
    if (RM) check("reduced motion: static neutral face (no blink, no mouth)", f.b === 0 && f.m === 0, JSON.stringify(f));
    else {
      if (f.ms >= 6500) check("face: blinks within the window (painted states)", f.b > 0.9, JSON.stringify(f));
      if (f.speakMs >= 2000) check("face: the mouth moves while speaking (painted states)", f.m > 0.05, JSON.stringify(f));
      else console.log(`NOTE: only ${f.speakMs} ms of 'speaking' seen; mouth-moves check skipped`, JSON.stringify(f));
    }
    // Pixels: forcing the closed-eye and open-mouth states must change the picture (shader swap really draws the strip). The driver is frozen and the
    // state set directly and the pose frozen (test hook). Baseline = two identical rest shots; the face shots must differ from rest by far more than that.
    const force = (e, mo) => page.evaluate((who, e, mo) => { const t = window.__teachers[who]; t.animator.update = () => {}; t.animator.face.update = () => {}; t.rig.face.set(e, mo); }, WHO, e, mo); // freezes the whole pose too, so only the face differs between shots
    const shotRaw = async () => { const png = await page.screenshot(); const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
    const changed = (x, y, th) => { const m = new Uint8Array(x.w * x.h); for (let i = 0; i < m.length; i++) { const q = i * 3; if (Math.abs(x.data[q] - y.data[q]) + Math.abs(x.data[q + 1] - y.data[q + 1]) + Math.abs(x.data[q + 2] - y.data[q + 2]) > th) m[i] = 1; } return m; };
    const grow = (m, w, h, r) => { const o = new Uint8Array(m.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < h && xx >= 0 && xx < w) o[yy * w + xx] = 1; } return o; };
    await force(0, 0); await sleep(250); const rest1 = await shotRaw(); await sleep(250); const rest2 = await shotRaw(); await sleep(250); const rest3 = await shotRaw();
    await force(1, 0); await sleep(250); const closed = await shotRaw();
    await force(0, 1); await sleep(250); const open = await shotRaw();
    await page.evaluate((who) => { const t = window.__teachers[who]; delete t.animator.update; delete t.animator.face.update; t.rig.face.set(0, 0); }, WHO);
    // Anything that changes between identical rest shots (UI, background) is noise: leave those pixels (and a 2 px margin) out of the count.
    const nm = changed(rest1, rest2, 30), nm2 = changed(rest2, rest3, 30); for (let i = 0; i < nm.length; i++) nm[i] |= nm2[i];
    const mask = grow(nm, rest1.w, rest1.h, 2);
    const count = (m) => { let n = 0; for (let i = 0; i < m.length; i++) if (m[i] && !mask[i]) n++; return n; };
    const dc = count(changed(rest3, closed, 60)), dm = count(changed(rest3, open, 60));
    console.log(`pixels changed outside the noise mask: eyes closed ${dc}, mouth open ${dm} (noise mask ${mask.reduce((a, b) => a + b, 0)} px)`);
    check("pixels: eyes-closed state differs from rest at the face", dc > 40, `${dc} px`);
    check("pixels: mouth-open state differs from rest at the face", dm > 40, `${dm} px`);
  }
}
// ---------------------------------------------------------------- clip names, cost, errors
if (EXPECT === "glb") {
  const bad = [...seen].filter((n) => !CLIPS.has(n));
  check("only shipped clip names were ever played", bad.length === 0, `seen=${[...seen].join(",")} bad=${bad.join(",")}`);
  const ri = await page.evaluate(() => window.__renderInfo?.());
  console.log("render info (end):", JSON.stringify(ri));
}
check("no page errors / CSP violations", errors.length === preErr, errors.slice(preErr, preErr + 5).join(" | "));
await browser.close();
console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
