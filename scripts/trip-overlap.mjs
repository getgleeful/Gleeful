// Field-trip overlap check (designer tool): at each story position, does any caption text sit on moving art, does the Moon cross a label,
// is a tap ring / the fox / the sum cut off by the screen edge? Geometry only; LOOK at scripts/trip-film.mjs sheets as well.
//   SIZES=1280x720,1440x900,1920x1080,390x844,768x1024 node scripts/trip-overlap.mjs      (ORIGIN, FROM, TO, N to narrow)
import puppeteer from "puppeteer-core";
const ORIGIN = process.env.ORIGIN || "http://localhost:3111";
const SIZES = (process.env.SIZES || "1280x720,1440x900,1920x1080,390x844,768x1024").split(",").map((s) => s.split("x").map(Number));
const A = Number(process.env.FROM || 0.13), B = Number(process.env.TO || 0.87), N = Number(process.env.N || 149);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let total = 0;
try {
  for (const [W, H] of SIZES) {
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
    await page.setRequestInterception(true);
    page.on("request", (r) => { const u = new URL(r.url()); const json = (b) => r.respond({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
      if (u.pathname === "/api/voice") return json({ configured: false, public: false, landing: false });
      if (u.pathname === "/api/taste" && r.method() === "GET") return json({ available: true, maxTurns: 3, used: 0 });
      return r.continue(); });
    await page.goto(ORIGIN + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
    await sleep(4000);
    const hits = new Map();
    for (let i = 0; i < N; i++) {
      const p = A + ((B - A) * i) / (N - 1);
      await page.evaluate((p) => { const t = document.querySelector("[data-trip-track]"); window.scrollTo({ top: t.offsetTop + (t.offsetHeight - innerHeight) * p, behavior: "instant" }); }, p);
      await sleep(60);
      const found = await page.evaluate(() => {
        const out = [], W = innerWidth, H = innerHeight;
        const seen = (e) => { if (!e) return false; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); if (c.visibility === "hidden" || c.display === "none" || Number(c.opacity) < 0.35) return false; } const d = e.getAttribute("display"); return d !== "none"; };
        const textRects = (e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].filter((x) => x.width > 1 && x.height > 1); };
        const box = (e) => [e.getBoundingClientRect()];
        const scene = [...document.querySelectorAll(".tr-scene")].find((s) => getComputedStyle(s).visibility !== "hidden" && seen(s.querySelector(".tr-cap")));
        if (!scene) return out;
        const words = [], art = [];
        const add = (list, sel, name, how = box, pad = 0) => scene.querySelectorAll(sel).forEach((e, i) => { if (seen(e)) for (const r of how(e)) list.push({ name: name + (i ? i : ""), l: r.left - pad, t: r.top - pad, r: r.right + pad, b: r.bottom + pad }); });
        for (const [sel, name] of [[".tr-place", "place"], [".tr-q", "question"], [".tr-line", "line"], [".tr-hint", "hint"], [".tr-asknote", "asknote"], [".tr-story", "sentence"], [".tr-read", "read"], [".tr-clue", "clue"], [".tr-fe figcaption", "fromEarthWords"]]) add(words, sel, name, textRects);
        add(words, ".tr-askbtn", "askbtn"); add(words, ".tr-fe svg", "fromEarthDisc"); add(words, ".tr-eq span[aria-hidden]", "sum", textRects);
        add(words, "[data-trip=key]", "phaseName", box); add(words, "[data-trip=sunlabel]", "sunlight"); add(words, "[data-trip=scale]", "notToScale"); add(words, "[data-trip=count]", "count");
        add(art, "[data-trip=orange]", "orange"); add(art, "[data-trip=crate]", "crate"); add(art, "[data-trip=fox]", "fox"); add(art, "[data-trip=dog]", "dog"); add(art, "[data-trip=stone-face]", "stone");
        add(art, "[data-trip=earth]", "earth"); add(art, ".tr-moonbtn", "moonRing"); add(art, ".tr-stone:not(.tr-moonbtn)", "stoneRing"); add(art, "[data-trip=mia]", "mia"); add(art, "[data-ray]", "ray"); add(art, ".tr-birds path", "bird");
        const car = document.querySelector("[data-trip=carrier]"); if (car && getComputedStyle(car).visibility !== "hidden") { const r = car.getBoundingClientRect(); art.push({ name: "moon", l: r.left, t: r.top, r: r.right, b: r.bottom }); }
        // A scene's words on a SOLID card (short wide screens, 200% zoom): art passing behind the card is not art under the words. Words vs words still count.
        const card = (() => { const cap = scene.querySelector(".tr-cap"); if (!cap) return null; const bg = getComputedStyle(cap, "::before").backgroundColor; const m = bg.match(/rgba?\(([^)]+)\)/); const al = m ? (m[1].split(",")[3] === undefined ? 1 : Number(m[1].split(",")[3])) : 0;
          if (!/^rgb/.test(bg) || al < 0.98 || /gradient/.test(getComputedStyle(cap, "::before").backgroundImage)) return null; const r = cap.getBoundingClientRect(); return { l: r.left - 16, t: r.top - 12, r: r.right + 16, b: r.bottom + 12 }; })();
        const onCard = (w) => card && w.l >= card.l - 1 && w.r <= card.r + 1 && w.t >= card.t - 1 && w.b <= card.b + 1;
        const hit = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
        for (const w of words) for (const a of art) { if (!onCard(w) && hit(w, a) && !(w.name.startsWith("count") && /orange|crate/.test(a.name) === false && false)) out.push(`${w.name} x ${a.name}`); }
        for (let i = 0; i < words.length; i++) for (let j = i + 1; j < words.length; j++) { const a = words[i], b = words[j]; if (a.name.replace(/\d+$/, "") !== b.name.replace(/\d+$/, "") && hit(a, b)) out.push(`${a.name} x ${b.name}`); }
        const top = document.querySelector(".lp-top")?.getBoundingClientRect();
        for (const w of [...words, ...art.filter((a) => /Ring/.test(a.name))]) { if (w.l < 0 || w.r > W || w.b > H) out.push(`${w.name} cut off (${Math.round(w.l)},${Math.round(w.t)},${Math.round(w.r)},${Math.round(w.b)})`); if (top && w.t < top.bottom - 2 && !/Ring/.test(w.name)) out.push(`${w.name} under the top bar`); }
        return out;
      });
      for (const f of found) { const k = f.replace(/\(.*\)/, "").replace(/\d+/g, "#"); const e = hits.get(k) || { from: p, to: p, n: 0, eg: f }; e.to = p; e.n++; hits.set(k, e); }
    }
    console.log(`\n== ${W}x${H}: ${hits.size ? "" : "no overlaps"}`);
    for (const [k, e] of hits) { total++; console.log(`  ${k}   p ${e.from.toFixed(3)}..${e.to.toFixed(3)} (${e.n} frames)  e.g. ${e.eg}`); }
    await page.close();
  }
} finally { await browser.close(); }
console.log(total ? `\n${total} kinds of overlap` : "\nclean");
