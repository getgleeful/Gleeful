// Full-body views (front, left side, 3/4, back) of the GLB teachers in idle (3 sway frames) and wave. Same renderer as the page.
// Renders extra tiles with the page's own renderer (same lights, tone mapping, textures), so what you see is what ships.
// Needs a TEST build or dev server with NEXT_PUBLIC_TEST_HOOKS=1.
//   ORIGIN=http://localhost:3888 PREFIX=base node scripts/body-shots.mjs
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
const POSES = (process.env.POSES || "idle,wave").split(",");
const WHO = (process.env.WHO || "leo,mia").split(",");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });

async function newPage() {
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 2 });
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


async function shoot(page, who, label) {
  const views = ["front", "q34", "q34r", "side"];
  const data = await page.evaluate((who, views, DIST) => {
    const t = window.__teachers[who]; const st = t.rig.root.__r3f.root.getState();
    const { gl, scene } = st; const V3 = st.camera.position.constructor;
    const cam = st.camera.clone(); cam.fov = 30; cam.aspect = 1; cam.near = 0.05; cam.far = 80; cam.updateProjectionMatrix();
    const root = t.rig.root; root.updateMatrixWorld(true);
    const q = root.getWorldQuaternion(new root.quaternion.constructor());
    const el = gl.domElement; const bw = el.width, bh = el.height;
    const T = Math.floor(Math.min(bw / views.length, bh));
    const mk = () => ({ x: 0, y: 0, z: 0, w: 0, copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; return this; } });
    const prevVp = gl.getViewport(mk()), prevSc = gl.getScissor(mk()), prevScOn = gl.getScissorTest();
    gl.setScissorTest(true); gl.autoClear = true;
    const c = root.getWorldPosition(new V3()); c.y += 0.92;
    const dirs = { front: new V3(0, 0, 1), side: new V3(1, 0, 0), q34: new V3(0.7, 0.15, 0.7), q34r: new V3(-0.7, 0.15, 0.7) };
    views.forEach((v, col) => {
      const d = dirs[v].clone().normalize().applyQuaternion(q);
      cam.position.copy(c).addScaledVector(d, DIST); cam.up.set(0, 1, 0); cam.lookAt(c); cam.updateMatrixWorld(true);
      const x = col * T, y = bh - T;
      const pr = gl.getPixelRatio(); gl.setViewport(x / pr, y / pr, T / pr, T / pr); gl.setScissor(x / pr, y / pr, T / pr, T / pr); gl.render(scene, cam);
    });
    const url = el.toDataURL("image/png");
    gl.setScissorTest(prevScOn); { const pr = gl.getPixelRatio(); gl.setViewport(prevVp.x, prevVp.y, prevVp.z, prevVp.w); gl.setScissor(prevSc.x, prevSc.y, prevSc.z, prevSc.w); void pr; }
    return { url, T, cols: views.length };
  }, who, views, Number(process.env.BDIST || 4.3));
  const buf = Buffer.from(data.url.split(",")[1], "base64");
  const file = `${OUT}body-${PREFIX}-${who}-${label}.png`;
  await sharp(buf).extract({ left: 0, top: 0, width: data.cols * data.T, height: data.T }).flatten({ background: "#222" }).png().toFile(file);
  return file;
}

const written = [];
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
  await sleep(1500);
  if (POSES.includes("idle")) for (const k of [0, 1, 2]) { written.push(await shoot(page, who, `idle${k}`)); await sleep(2600); }
  if (POSES.includes("wave")) {
    await call(page, "gesture", { gesture: "wave" });
    await until(page, who, 'd.gesture === "wave"', 6000); await sleep(700); written.push(await shoot(page, who, "wave"));
  }
  await page.close();
}
await browser.close();
console.log(written.join("\n"));
