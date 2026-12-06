// Contrast of every visible text pair on the landing at several scroll offsets (designer pass; looks, not behaviour). One Chrome at a time.
//   ORIGIN=http://localhost:3340 node scripts/landing-contrast.mjs        Knobs: SIZES ("1440x900,390x844"), RM=1, PACKS=1 (annual selected, packs open: needs the catalog env)
// For each beat and offset (beat top at the top of the screen, at the middle of the screen as it arrives, and the end of a tall beat) it
// screenshots the page with all text made transparent, then compares each text element's colour with the WORST 5th-percentile pixel
// behind its box. Pass: >= 4.5:1 body, >= 3:1 large (>= 24px, or >= 18.66px bold). Software rendering: the 3D canvas is one frame.
import puppeteer from "puppeteer-core";
import sharp from "sharp";
const ORIGIN = process.env.ORIGIN || "http://localhost:3340";
const SIZES = (process.env.SIZES || "1440x900,390x844").split(",").map((s) => s.split("x").map(Number));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let fails = 0, checked = 0;
for (const [w, h] of SIZES) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: w < 700, hasTouch: w < 700 });
  await page.setBypassCSP(true);
  if (process.env.RM === "1") await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url()); const json = (b) => r.respond({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
    if (u.pathname === "/api/voice") return json({ configured: false, public: false, landing: false });
    if (u.pathname === "/api/taste" && r.method() === "GET") return json({ available: true, maxTurns: 3, used: 0 });
    return r.continue();
  });
  await page.goto(ORIGIN + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await sleep(6000);
  if (process.env.PACKS === "1") await page.evaluate(() => { document.querySelector('[data-testid="bill-annual"]')?.click(); document.querySelectorAll('.lp-extra').forEach((d) => (d.open = true)); }); // needs a server with the catalog env (scripts/plans-catalog-smoke.mjs header)
  // Since 5 Dec 2026 the landing is the field trip (one scroll track): measure at resting points in each scene (classroom, Egypt,
  // market, space, story, back in class). The old page's five beats are measured only if they exist (OLD_STAGE pages).
  const trip = await page.evaluate(() => { const t = document.querySelector("[data-trip-track]"); return t ? { top: t.getBoundingClientRect().top + scrollY, h: t.offsetHeight } : null; });
  const beats = trip
    ? [["classroom", 0], ["egypt", 0.22], ["market", 0.42], ["market-sum", 0.47], ["space", 0.62], ["story", 0.8], ["back-in-class", 0.97]].map(([id, p]) => ({ id, top: id === "classroom" ? 0 : trip.top + (trip.h - h) * p, h: 0, one: true }))
    : await page.evaluate(() => ["beat-hello", "beat-past", "beat-math", "beat-safe", "beat-cost"].map((id) => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return { id, top: r.top + scrollY, h: r.height }; }).filter(Boolean));
  for (const b of beats) {
    const offs = b.one ? [["rest", b.top]] : [["top", b.top], ["arriving", b.top - h * 0.5]];
    if (b.h > h * 1.15) offs.push(["end", b.top + b.h - h]);
    for (const [name, y] of offs) {
      await page.evaluate((y) => window.scrollTo(0, Math.max(0, y)), y); await sleep(1500);
      const els = await page.evaluate((h) => {
        const out = [];
        document.querySelectorAll(".lp *").forEach((el) => {
          // Stage E: headline letters live in an aria-hidden wrapper (BounceText); each WORD span (.lp-bw) stands for its letters.
          const word = el.classList.contains("lp-bw");
          if (el.closest("svg, script, style, .lp-sr, [data-testid='taste-live']") || (!word && el.closest("[aria-hidden='true']")) || el.classList.contains("lp-bl")) return;
          const own = word || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          if (!own) return;
          const cs = getComputedStyle(el); if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) return;
          const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > h || r.right < 0) return;
          const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(h - 1, Math.max(0, r.top + r.height / 2));
          const hit = document.elementFromPoint(cx, cy); if (!hit || !(el === hit || el.contains(hit) || hit.contains(el))) return;
          if (r.height > 200) return;
          if (r.bottom > h - 64 && document.querySelector('.lp-steps-bar') && getComputedStyle(document.querySelector('.lp-steps-bar')).visibility !== 'hidden') return; // under the fixed step rail while scrolling past: covered by design
          const m = cs.color.match(/[\d.]+/g).map(Number); if (m.length > 3 && m[3] < 1) return;
          let op = 1; for (let p = el; p; p = p.parentElement) op *= +getComputedStyle(p).opacity; if (op < 0.99) return;
          out.push({ s: (el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase()), t: el.textContent.trim().slice(0, 28), x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(innerWidth, r.right) - Math.max(0, r.left), h: Math.min(h, r.bottom) - Math.max(0, r.top),
            c: m.slice(0, 3), px: parseFloat(cs.fontSize), bold: +cs.fontWeight >= 700 });
        });
        return out;
      }, h);
      await page.addStyleTag({ content: ".lp *, .lp *::before, .lp *::after { color: transparent !important; text-shadow: none !important; -webkit-text-fill-color: transparent !important; caret-color: transparent !important; text-decoration-color: transparent !important; }" });
      await page.evaluate(() => document.querySelectorAll(".lp-icon, .lp-icon *").forEach((e) => { e.style.visibility = "hidden"; }));
      await sleep(250);
      const { data: raw, info } = await sharp(await page.screenshot({ type: "png" })).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      await page.evaluate(() => { document.querySelectorAll(".lp-icon, .lp-icon *").forEach((e) => { e.style.visibility = ""; }); document.querySelectorAll("style").forEach((s) => { if (s.textContent.startsWith(".lp *, .lp *::before")) s.remove(); }); });
      const bad = [];
      for (const e of els) {
        const L = lum(...e.c), vals = [];
        const ins = Math.min(4, e.w / 4, e.h / 4); // inset: rounded corners of a button are not behind its text
        for (let yy = Math.floor(e.y + ins); yy < Math.min(h, e.y + e.h - ins); yy += 2) for (let xx = Math.floor(e.x + ins); xx < Math.min(w, e.x + e.w - ins); xx += 2) { const i = (yy * info.width + xx) * 4; vals.push(ratio(L, lum(raw[i], raw[i + 1], raw[i + 2]))); }
        if (!vals.length) continue; vals.sort((a, b) => a - b);
        const worst = vals[Math.floor(vals.length * 0.05)], large = e.px >= 24 || (e.px >= 18.66 && e.bold), need = large ? 3 : 4.5;
        checked++; if (worst < need) { fails++; bad.push(`${e.s} "${e.t}" ${worst.toFixed(2)}:1 < ${need} (${e.px}px)`); }
      }
      console.log(`${w}x${h} ${b.id} ${name}: ${els.length} text boxes${bad.length ? "\n   FAIL " + bad.join("\n   FAIL ") : " ok"}`);
    }
  }
  await page.close();
}
await browser.close();
console.log(fails ? `FAILED ${fails} of ${checked}` : `all ${checked} text pairs pass`);
process.exitCode = fails ? 1 : 0;
