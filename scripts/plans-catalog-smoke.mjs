// Plans with the optional catalog configured (annual + top-up packs), in headless Chrome. Start a server WITH fake product ids first:
//   DODO_PRODUCT_SOLO_ANNUAL=pdt_fakeSoloAnnual001 DODO_PRODUCT_FAMILY_ANNUAL=pdt_fakeFamAnnual002 DODO_PRODUCT_TOPUP_5=pdt_fakeTop5003 DODO_PRODUCT_TOPUP_10=pdt_fakeTop10004 npx next start -p 3222
//   ORIGIN=http://localhost:3222 node scripts/plans-catalog-smoke.mjs
// Never use real product ids. Found at stage e3cc16e: Monthly showed both big prices on each card; Mia's cut-out pushed the page 15px wide at 768px.
import puppeteer from "puppeteer-core";
const ORIGIN = process.env.ORIGIN || "http://localhost:3222";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, d = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${n} ${d}`); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const visiblePrices = (page, root) => page.evaluate((root) => [...document.querySelectorAll(`${root} .lp-plan2`)].map((c) => [...c.querySelectorAll(".lp-plan2-price")].filter((p) => p.getClientRects().length && getComputedStyle(p).display !== "none").map((p) => p.textContent.replace(/\s+/g, " ").trim())), root);
for (const path of ["/pricing", "/"]) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(ORIGIN + path, { waitUntil: "load", timeout: 60000 }); await sleep(1500);
  const root = path === "/" ? '[data-testid="beat-cost"]' : "main";
  check(`${path}: the Monthly/Annual switch is there when annual products are configured`, !!(await page.$(`${root} [data-testid="pricing-toggle"]`)));
  let p = await visiblePrices(page, root);
  check(`${path}: Monthly shows exactly ONE price per card, the monthly one`, p.length === 2 && p.every((x) => x.length === 1) && /29 a month/.test(p[0][0]) && /79 a month/.test(p[1][0]), JSON.stringify(p));
  await page.evaluate((root) => document.querySelector(`${root} [data-testid="bill-annual"]`).click(), root); await sleep(500);
  p = await visiblePrices(page, root);
  check(`${path}: Annual shows exactly ONE price per card, the yearly one`, p.length === 2 && p.every((x) => x.length === 1) && /300 a year/.test(p[0][0]) && /850 a year/.test(p[1][0]), JSON.stringify(p));
  check(`${path}: the extra-hours pack disclosure is there`, !!(await page.$(`${root} [data-testid="pricing-packs"]`)));
  await page.close();
}
// Sideways scroll sweep (tester, stage e3cc16e: 15px at 768 wide): every 20px from 320 to 1100, on the landing and /pricing, annual + packs open.
for (const path of ["/", "/pricing"]) {
  const page = await browser.newPage();
  await page.goto(ORIGIN + path, { waitUntil: "load", timeout: 60000 });
  const bad = [];
  for (let w = 320; w <= 1100; w += 20) {
    await page.setViewport({ width: w, height: 1000 }); await sleep(250);
    await page.evaluate(() => { document.querySelector('[data-testid="bill-annual"]')?.click(); document.querySelectorAll(".lp-extra").forEach((d) => (d.open = true)); });
    await sleep(150);
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    if (sw > cw) bad.push(`${w}px: ${sw}>${cw}`);
  }
  check(`${path}: no sideways scroll at any width 320-1100px (20px steps, annual and packs open)`, bad.length === 0, bad.join(", "));
  await page.close();
}
// Text on the plans: every line under the cards sits on its own solid light card (not on the scene behind it), at a short window and a phone.
for (const [w, h] of [[1280, 500], [390, 844], [1440, 900]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  await page.goto(ORIGIN + "/pricing", { waitUntil: "load", timeout: 60000 }); await sleep(800);
  await page.evaluate(() => { document.querySelector('[data-testid="bill-annual"]')?.click(); document.querySelectorAll(".lp-extra").forEach((d) => (d.open = true)); });
  await sleep(300);
  const rows = await page.evaluate(() => {
    const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const rgba = (s) => s.match(/[\d.]+/g).map(Number);
    return [...document.querySelectorAll(".lp-bill-fine, .lp-extra summary, .lp-extra p")].filter((e) => e.getClientRects().length).map((e) => {
      let bg = null;
      for (let a = e; a && !bg; a = a.parentElement) { const c = rgba(getComputedStyle(a).backgroundColor); if (c.length < 4 || c[3] >= 0.9) { if (c[0] + c[1] + c[2] > 0 || c.length < 4) bg = c; } }
      const fg = rgba(getComputedStyle(e).color), L1 = lum(fg), L2 = lum(bg ?? [0, 0, 0]);
      return { t: e.textContent.trim().slice(0, 24), ratio: +((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)).toFixed(1), solid: !!bg };
    });
  });
  check(`/pricing at ${w}x${h}: notes and packs text have a solid card behind them and >= 4.5:1`, rows.length >= 2 && rows.every((r) => r.solid && r.ratio >= 4.5), JSON.stringify(rows));
  await page.close();
}
await browser.close();
console.log(fails ? `${fails} FAILED` : "ALL PASSED"); process.exit(fails ? 1 : 0);
