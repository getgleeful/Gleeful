// Hand close-ups from fixed angles (front, side, 3/4) of a GLB teacher's hands in idle, wave, open_hands, point.
// Renders extra tiles with the page's own renderer (same lights, tone mapping, textures), so what you see is what ships.
// Needs a TEST build or dev server with NEXT_PUBLIC_TEST_HOOKS=1.
//   ORIGIN=http://localhost:3888 PREFIX=base node scripts/hand-closeups.mjs
// Output: scripts/out/closeup-<PREFIX>-<pose>.png: rows = leo, mia; columns = front, side, 3/4 of the named hand(s).
// Software rendering: looks only, never fps.
import puppeteer from "puppeteer-core";
import sharp from "sharp";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ORIGIN = process.env.ORIGIN || "http://localhost:3888";
const PREFIX = process.env.PREFIX || "after";
const OUT = fileURLToPath(new URL("./out/", import.meta.url)); fs.mkdirSync(OUT, { recursive: true });
const W = Number(process.env.W || 1280), H = Number(process.env.H || 720);
const DIST = Number(process.env.DIST || 0.8);
const POSES = (process.env.POSES || "idle,wave,open_hands,point").split(",");
const WHO = (process.env.WHO || "leo,mia").split(",");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });

async function newPage() {
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    const json = (status, body) => r.respond({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (u.pathname.startsWith("/audio/")) return r.respond({ status: 404, body: "" });
    if (u.pathname === "/api/taste") return json(200, r.method() === "GET" ? { available: true, maxTurns: 3, used: 0 } : { error: "stub" });
    if (u.pathname === "/api/voice") return json(200, { configured: false, public: false, landing: false });
    r.continue();
  });
  return page;
}
const until = async (page, who, pick, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await page.evaluate((who, pick) => !!new Function("d", "return " + pick)(window.__teachers[who].animator.debug), who, pick)) return true; await sleep(50); }
  return false;
};
const call = (page, name, args) => page.evaluate((name, args) => {
  const c = window.__ctl; const id = "r" + Math.random(); c.responseTurn.set(id, c.s.conv.turnId);
  c.events.onToolCall(id, "c" + Math.random(), name, JSON.stringify(args));
}, name, args);

async function shoot(page, who, hands, label) {
  // views of each requested hand: front (+Z local), side (outside of the body), three-quarter
  const views = ["front", "side", "q34"];
  const data = await page.evaluate((who, hands, views, DIST) => {
    const t = window.__teachers[who]; const st = t.rig.root.__r3f.root.getState();
    const { gl, scene } = st;
    const V3 = st.camera.position.constructor;
    const cam = st.camera.clone(); cam.fov = 26; cam.aspect = 1; cam.near = 0.02; cam.far = 60; cam.updateProjectionMatrix();
    const root = t.rig.root; root.updateMatrixWorld(true);
    const q = root.getWorldQuaternion(new root.quaternion.constructor());
    const el = gl.domElement; const bw = el.width, bh = el.height;
    const T = Math.floor(Math.min(bw / views.length, bh / hands.length));
    const mk = () => ({ x: 0, y: 0, z: 0, w: 0, copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; return this; } });
    const prevVp = gl.getViewport(mk());
    const prevSc = gl.getScissor(mk());
    const prevScOn = gl.getScissorTest();
    gl.setScissorTest(true);
    gl.autoClear = true;
    hands.forEach((hs, row) => {
      const hb = hs === "L" ? t.rig.bones.left.hand : t.rig.bones.right.hand;
      const out = hs === "L" ? 1 : -1;
      const p = hb.getWorldPosition(new V3());
      // shift the target a little along the hand (toward the fingers) so the whole hand sits in the tile
      const dirs = { front: new V3(0, 0, 1), side: new V3(out, 0, 0), q34: new V3(out * 0.7, 0.25, 0.7) };
      views.forEach((v, col) => {
        const d = dirs[v].clone().normalize().applyQuaternion(q);
        const mid0 = (hs === "L" ? t.rig.hands.left : t.rig.hands.right).fingers[2][2].bone.getWorldPosition(new V3());
        cam.position.copy(p).add(mid0).multiplyScalar(0.5).addScaledVector(d, DIST);
        const mid = (hs === "L" ? t.rig.hands.left : t.rig.hands.right).fingers[2][2].bone.getWorldPosition(new V3());
        cam.up.set(0, 1, 0); cam.lookAt(p.clone().add(mid).multiplyScalar(0.5));
        cam.updateMatrixWorld(true);
        const x = col * T, y = bh - (row + 1) * T;
        gl.setViewport(x, y, T, T); gl.setScissor(x, y, T, T);
        gl.render(scene, cam);
      });
    });
    const url = el.toDataURL("image/png");
    gl.setScissorTest(prevScOn);
    gl.setViewport(prevVp.x, prevVp.y, prevVp.z, prevVp.w); gl.setScissor(prevSc.x, prevSc.y, prevSc.z, prevSc.w);
    return { url, T, rows: hands.length, cols: views.length, bw, bh, dbg: hands.map((hs) => { const hb = hs === "L" ? t.rig.bones.left.hand : t.rig.bones.right.hand; return hb.getWorldPosition(new V3()).toArray(); }) };
  }, who, hands, views, DIST);
  if (process.env.DBG) console.log(JSON.stringify({ T: data.T, bw: data.bw, bh: data.bh, dbg: data.dbg }));
  const buf = Buffer.from(data.url.split(",")[1], "base64");
  const top = 0; // GL rows run from the bottom: row 0 was drawn at the top of the image
  return sharp(buf).extract({ left: 0, top, width: data.cols * data.T, height: data.rows * data.T }).png().toBuffer();
}

const sheets = new Map(); // pose -> [{who, png}]
for (const who of WHO) {
  const page = await newPage();
  await page.goto(`${ORIGIN}/learn?test=1&rig=glb`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("canvas", { timeout: 60000 });
  await page.waitForFunction((w) => !!window.__teachers?.[w], { timeout: 60000 }, who);
  await sleep(1500);
  await page.click(`[data-testid="pick-${who}"]`); await sleep(300);
  await page.click('[data-testid="start"]');
  await page.waitForSelector('[data-testid="demo-badge"]', { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="state"]')?.getAttribute("data-state") === "idle", { timeout: 40000 });
  await sleep(1000);
  const keep = async (pose, hands) => { const png = await shoot(page, who, hands, pose); (sheets.get(pose) ?? sheets.set(pose, []).get(pose)).push({ who, png }); };
  if (POSES.includes("idle")) await keep("idle", ["L", "R"]);
  if (POSES.includes("wave")) {
    await call(page, "gesture", { gesture: "wave" });
    await until(page, who, 'd.gesture === "wave"', 6000); await sleep(700); await keep("wave", ["R"]);
    await until(page, who, "!d.gesture", 8000); await sleep(500);
  }
  if (POSES.includes("open_hands")) {
    await call(page, "gesture", { gesture: "open_hands" });
    await until(page, who, 'd.gesture === "open_hands"', 6000); await sleep(600); await keep("open_hands", ["L", "R"]);
    await until(page, who, "!d.gesture", 8000); await sleep(500);
  }
  if (POSES.includes("point")) {
    await call(page, "pointAt", { target: "board" });
    await until(page, who, 'd.pointing === "board"', 5000); await sleep(900);
    // which hand is up?
    const side = await page.evaluate((who) => { const b = window.__teachers[who].rig.bones; return b.left.hand.getWorldPosition(new b.left.hand.position.constructor()).y > b.right.hand.getWorldPosition(new b.left.hand.position.constructor()).y ? "L" : "R"; }, who);
    await keep("point", [side]);
  }
  await page.close();
}
await browser.close();
const written = [];
for (const [pose, rows] of sheets) {
  const imgs = await Promise.all(rows.map(async (r) => ({ ...r, meta: await sharp(r.png).metadata() })));
  const width = Math.max(...imgs.map((i) => i.meta.width)), height = imgs.reduce((a, i) => a + i.meta.height, 0);
  const file = `${OUT}closeup-${PREFIX}-${pose}.png`;
  let y = 0; const comp = [];
  for (const i of imgs) { comp.push({ input: i.png, left: 0, top: y }); y += i.meta.height; }
  await sharp({ create: { width, height, channels: 3, background: "#222" } }).composite(comp).png().toFile(file);
  written.push(file + `  (rows: ${imgs.map((i) => i.who).join(", ")})`);
}
console.log(written.join("\n"));
