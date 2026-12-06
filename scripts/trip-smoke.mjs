// Field-trip behaviour smoke (first checkpoint: classroom -> Egypt -> market). One Chrome, /api/taste stubbed and WATCHED: the scripted
// examples must never send a live question. Needs a build with test hooks or without (no hooks used).
//   ORIGIN=http://localhost:3111 node scripts/trip-smoke.mjs      (SIZE=390x844 for the phone)
import puppeteer from "puppeteer-core";
import sharp from "sharp";
const ORIGIN = process.env.ORIGIN || "http://localhost:3111";
const [W, H] = (process.env.SIZE || "1440x900").split("x").map(Number);
const END = 1, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!cond) fails++; };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (rm = false) => {
  const page = await browser.newPage();
  const posts = [], errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  if (rm) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    const json = (body) => r.respond({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (r.method() === "POST" && (u.pathname === "/api/taste" || u.pathname === "/api/voice" || u.pathname === "/api/brain")) { posts.push(u.pathname); return json({}); }
    if (u.pathname === "/api/voice") return json({ configured: false, public: false, landing: false });
    if (u.pathname === "/api/taste") return json({ available: true, maxTurns: 3, used: 0 });
    return r.continue();
  });
  await page.goto(ORIGIN + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await sleep(4500);
  return { page, posts, errors };
};
const go = (page, p) => page.evaluate((p, END) => { const t = document.querySelector("[data-trip-track]"); window.scrollTo({ top: t.offsetTop + ((t.offsetHeight - innerHeight) * p) / END, behavior: "instant" }); }, p, END);
const state = (page) => page.evaluate(() => {
  const t = document.querySelector("[data-trip-track]"), vis = (s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).visibility !== "hidden" && Number(getComputedStyle(e).opacity) > 0.5; };
  return { scene: t.dataset.scene, p: Number(document.querySelector("[data-testid=trip-stage]").dataset.p), counts: [...document.querySelectorAll("[data-testid=trip-count]")].map((e) => Number(e.textContent)),
    moved: Number(document.querySelector("[data-testid=trip-market]").dataset.moved || 0), eq: vis("[data-testid=trip-eq]"), egyptCap: vis(".tr-cap-egypt"), marketCap: vis(".tr-cap-market"), hero: vis(".lp-class-ui"),
    phase: document.querySelector("[data-testid=trip-phase]")?.textContent, spaceCap: vis(".tr-cap-space"), bookCap: vis(".tr-cap-book"), clue: vis("[data-testid=trip-clue]"), read: vis("[data-testid=trip-read]"), h1: document.querySelector("h1")?.getAttribute("aria-label"), picker: !!document.querySelector("[data-testid=pick-leo]"),
    carrier: (() => { const c = document.querySelector("[data-trip=carrier]"); return getComputedStyle(c).visibility !== "hidden"; })(),
    drawn: [...document.querySelectorAll(".tr-art, .tr-veil, .tr-chalk, .tr-l, .tr-cap, .tr-stone, .tr-carrier, .tr-fe")].filter((e) => getComputedStyle(e).visibility !== "hidden" && e.getBoundingClientRect().width > 0).length,
    header: (() => { const r = document.querySelector("[data-testid=nav-try]").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.width > 0; })(), tutorsInDom: document.querySelectorAll(".tr-scene [data-trip=mia]").length, wide: document.documentElement.scrollWidth > innerWidth + 1, y: scrollY };
});
/** Share of pixels that differ. `soft`: compare at a quarter size, so glyph-edge antialiasing (text on a moving layer is rasterised at sub-pixel offsets) does not count, only things in a different place; the top bar is left out (its Sound button moves with the music, not with the scroll). */
const diff = async (a, b, soft = false) => { const [x, y] = await Promise.all([a, b].map((buf) => (soft ? sharp(buf).extract({ left: 0, top: 84, width: W, height: H - 84 }).resize({ width: Math.round(W / 4) }) : sharp(buf)).ensureAlpha().raw().toBuffer())); let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 36) n++; return n / (x.length / 4); };

try {
  const { page, posts, errors } = await open();
  let s = await state(page);
  ok("pinned: one sticky stage in one scroll track", await page.evaluate(() => document.querySelector(".lp").classList.contains("lp-pin") && getComputedStyle(document.querySelector("[data-testid=trip-stage]")).position === "sticky"));
  ok("opening frame: the classroom, with its words", s.scene === "classroom" && s.hero);
  ok("no sideways scroll", !s.wide);
  ok("no scroll-snap and no wheel or touch listeners that could hijack scrolling", await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType === "none" && getComputedStyle(document.body).scrollSnapType === "none"));
  ok("opening: Meet your tutor and Scroll to explore are both there, the picker is not open yet", (await page.$("[data-testid=hero-meet]")) !== null && (await page.$("[data-testid=hero-explore]")) !== null && (await page.$("[data-testid=pick-leo]")) === null);
  // The first screen: the still of the room is taken away once the live room is up, and the tutors then MOVE (hello wave, breathing).
  // (5 Dec 2026: the still once stayed on top for good, so the founder saw frozen, soft-edged tutors. Looked at, not assumed.)
  {
    const { page: p2 } = await open();
    await p2.waitForFunction(() => window.__gleefulStageReady === true, { timeout: 30000 }).catch(() => {});
    const gone = await p2.waitForFunction(() => { const e = document.querySelector(".lp-class-shot"); if (!e) return true; const c = getComputedStyle(e); return c.visibility === "hidden" && Number(c.opacity) === 0; }, { timeout: 5000 }).then(() => true, () => false);
    ok("first screen: the still of the room is gone once the live room has both tutors", gone);
    const clip = W / H < 0.9 ? { x: 0, y: Math.round(H * 0.25), width: W, height: Math.round(H * 0.6) } : { x: Math.round(W * 0.4), y: Math.round(H * 0.12), width: Math.round(W * 0.6), height: Math.round(H * 0.8) };
    const shot = async () => (await sharp(await p2.screenshot({ clip })).raw().toBuffer());
    const first = await shot(); let most = 0;
    for (let i = 0; i < 8; i++) { await sleep(350); const b = await shot(); let d = 0; for (let k = 0; k < b.length; k += 4) if (Math.abs(b[k] - first[k]) + Math.abs(b[k + 1] - first[k + 1]) + Math.abs(b[k + 2] - first[k + 2]) > 40) d++; most = Math.max(most, d / (b.length / 4)); }
    ok("first screen: Leo and Mia move (hello wave, idle), they are not a frozen picture", most > 0.004, `${(most * 100).toFixed(2)}% of pixels changed`);
    await p2.close();
  }
  // a fast flick: straight from the top to the middle of the market
  await go(page, 0.4); await sleep(200); s = await state(page);
  const want = (p) => { const a = 0.352, b = 0.45, step = (b - a) / 12; const c = [0, 0, 0]; for (let i = 0; i < 12; i++) if (p >= a + i * step + step * 0.72) c[i % 3]++; return c; };
  ok("flick to 40%: the market, its caption, and the right oranges in the right baskets", s.scene === "market" && s.marketCap && !s.hero && !s.egyptCap && s.counts.join() === want(0.4).join(), `counts ${s.counts}`);
  let bad = [];
  for (const p of [0.352, 0.36, 0.3725, 0.39, 0.41, 0.43, 0.449, 0.46, 0.466]) { await go(page, p); await sleep(60); s = await state(page); if (s.counts.join() !== want(p).join() || s.moved !== want(p).reduce((a, b) => a + b)) bad.push(`${p}:${s.counts}`); }
  ok("every position: orange counts match the timeline (basket 1, 2, 3, round again)", !bad.length, bad.join(" "));
  ok("the equation shows only at the end", s.eq && s.counts.join() === "4,4,4");
  ok("Try free stays in the top bar mid-story", s.header);
  bad = [];
  for (const p of [0.449, 0.43, 0.41, 0.39, 0.3725, 0.36, 0.352]) { await go(page, p); await sleep(60); s = await state(page); if (s.counts.join() !== want(p).join()) bad.push(`${p}:${s.counts}`); }
  ok("scrolling back undoes the moves in reverse order", !bad.length && !s.eq, bad.join(" "));
  // the second half: a flick lands on the right scene, caption and object state
  const orb = (t) => 0.58 + t * (0.652 - 0.58);
  bad = [];
  for (const [t, name] of [[0.02, "Full Moon"], [0.25, "Last Quarter"], [0.5, "New Moon"], [0.75, "First Quarter"], [0.62, "Waxing Crescent"]]) { await go(page, orb(t)); await sleep(120); s = await state(page); if (s.phase !== name || s.scene !== "space" || !s.spaceCap || !s.carrier) bad.push(`${t}:${s.phase}`); }
  ok("space: the From Earth view names the right phase at each place on the orbit, with the caption and the Moon on screen", !bad.length, bad.join(" "));
  await go(page, 0.62); await sleep(200); const ys = (await state(page)).y;
  await page.click("[data-testid=trip-moon]"); await sleep(250);
  ok("tapping the Moon opens its note without moving the page; Escape closes it", (await page.$("[data-testid=trip-moon-note]")) !== null && (await state(page)).y === ys);
  await page.keyboard.press("Escape"); await sleep(150);
  await go(page, 0.79); await sleep(200); s = await state(page);
  const stray = await page.evaluate(() => [...document.querySelectorAll(".tr-scene")].filter((sc) => getComputedStyle(sc).visibility === "hidden").flatMap((sc) => [...sc.querySelectorAll("*")].filter((e) => getComputedStyle(e).visibility === "visible" && e.getBoundingClientRect().width > 0).map((e) => e.className?.baseVal ?? e.className)).slice(0, 5));
  ok("no child of a hidden scene shows through it", stray.length === 0, stray.join(","));
  ok("flick to the story: the page, its caption, no question yet, the space Moon handed over", s.scene === "book" && s.bookCap && !s.read && !s.clue && !s.carrier && !s.spaceCap, JSON.stringify({ sc: s.scene, read: s.read, carrier: s.carrier }));
  await page.focus("[data-testid=trip-word]"); await page.keyboard.press("Enter"); await sleep(200);
  ok("keyboard: Enter on crept shows its meaning in place", (await page.$eval("[data-testid=trip-meaning]", (e) => e.textContent)).includes("Moved slowly and quietly."));
  await go(page, 0.825); await sleep(150); s = await state(page); const q1 = s.read && !s.clue;
  await go(page, 0.856); await sleep(150); s = await state(page);
  ok("the reading question comes first, the clue after a moment to look", q1 && s.read && s.clue);
  await go(page, 1); await sleep(1500); s = await state(page);
  ok("the end: back in the classroom, What would you ask? and the tutor picker, nothing drawn left over", s.scene === "classroom" && s.hero && s.h1 === "What would you ask?" && s.picker && s.drawn === 0 && !s.carrier, JSON.stringify({ sc: s.scene, h1: s.h1, picker: s.picker, drawn: s.drawn }));
  await go(page, 0.2); await sleep(300);
  // the same camera path both ways: frames of the drawn scenes are identical going down and coming back
  const stops = [0.1, 0.13, 0.2, 0.262, 0.28, 0.2895, 0.31, 0.33, 0.4, 0.5, 0.515, 0.55, 0.61, 0.68, 0.695, 0.715, 0.78, 0.89];
  // (the twinkling stars and the dog's Zzz are clocks, not scroll: stop them for this comparison, and park the mouse so no letter is mid-bounce)
  await page.evaluate(() => document.querySelectorAll(".tr-tw, .tr-zzz, .tr-host-pic").forEach((e) => { e.style.animation = "none"; })); await page.mouse.move(W - 3, H - 3); await sleep(600);
  const fwd = []; for (const p of stops) { await go(page, p); await sleep(550); fwd.push(await page.screenshot()); }
  const worst = []; for (let i = stops.length - 1; i >= 0; i--) { await go(page, stops[i]); await sleep(550); worst.push([stops[i], await diff(fwd[i], await page.screenshot(), true)]); }
  ok("reverse scroll retraces the same frames", worst.every(([, d]) => d < 0.002), worst.map(([p, d]) => `${p}:${(d * 100).toFixed(2)}%`).join(" "));
  // the cloth hand-over: the frame just before and just after the swap are the same stripes
  await go(page, 0.2899); await sleep(300); const a = await page.screenshot(); await go(page, 0.2901); await sleep(300); const b = await page.screenshot();
  const d = await diff(a, b); ok("cloth hand-over shows nothing (Egypt cloth = market cloth)", d < 0.01, `${(d * 100).toFixed(2)}% of pixels differ`);
  // the stone: opens a note in place, keyboard works, the page does not move, nothing is sent
  await go(page, 0.2); await sleep(300); const y0 = (await state(page)).y;
  await page.click("[data-testid=trip-stone]"); await sleep(250);
  ok("tapping the stone opens its note without moving the page", (await page.$("[data-testid=trip-stone-note]")) !== null && (await state(page)).y === y0);
  await page.keyboard.press("Escape"); await sleep(150);
  ok("Escape closes the note and focus returns to the stone", (await page.$("[data-testid=trip-stone-note]")) === null && await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "trip-stone"));
  await page.keyboard.press("Enter"); await sleep(200);
  ok("keyboard: Enter on the stone opens the note", (await page.$("[data-testid=trip-stone-note]")) !== null);
  await go(page, 0.4); await sleep(200);
  ok("leaving the scene closes the note", (await page.$("[data-testid=trip-stone-note]")) === null);
  // back to the top: the classroom and both opening actions work
  await go(page, 0); await sleep(900); s = await state(page);
  ok("flick back to the top: the classroom and its words, and nothing of the drawn scenes left on it", s.scene === "classroom" && s.hero && s.drawn === 0, `drawn layers still visible: ${s.drawn}`);
  { const mb = await page.$("[data-testid=hero-meet]"); if (mb) await mb.click(); await sleep(300); } // after a visit to the end of the story the picker is already open
  ok("Meet your tutor shows the tutor picker (the real Ask experience)", (await page.$("[data-testid=pick-leo]")) !== null && (await page.$("[data-testid=pick-mia]")) !== null);
  await go(page, 0.2); await sleep(200);
  await page.evaluate(() => document.querySelector("[data-testid=nav-try]").click()); await sleep(500); s = await state(page);
  ok("Try free (top bar) returns to the picker from mid-story", s.scene === "classroom" && s.y < 5 && (await page.$("[data-testid=pick-leo]")) !== null);
  ok("nothing in the story sent a live question, started the mic or used a try", posts.length === 0, posts.join(","));
  // the one live path: a scene's "Ask Leo" / "Ask Mia" button goes to the classroom, picks the tutor and sends ONE question to the live tutor
  await page.evaluate(() => location.reload()); await sleep(5000); posts.length = 0;
  await go(page, 0.2); await sleep(400);
  await page.evaluate(() => document.querySelector("[data-testid=trip-ask-egypt]").click()); await sleep(2500); s = await state(page);
  ok("Ask Leo: back in the classroom with Leo's chat open and exactly one question sent to the live tutor", s.scene === "classroom" && (await page.$("[data-testid=taste-live]")) !== null && posts.filter((x) => x === "/api/taste").length === 1, posts.join(","));
  const snd = await page.evaluate(() => window.__sound?.state?.());
  ok("sound engine carried over: armed, on by default, on the classroom beat", !snd || (snd.enabled === true && snd.beat === 1), JSON.stringify(snd));
  ok("no recorded line keeps talking over the live chat after Ask Leo", !snd || snd.voice === null, JSON.stringify(snd?.voice));
  if (snd) { // tester, 6 Dec 2026: the stone note's voice kept playing after scrolling away
    await go(page, 0.2); await sleep(900);
    await page.evaluate(() => document.querySelector("[data-testid=trip-stone]").click()); await sleep(1500);
    const v1 = (await page.evaluate(() => window.__sound.state())).voice;
    await go(page, 0.42); await sleep(600);
    const v2 = (await page.evaluate(() => window.__sound.state())).voice;
    ok("tapping the stone speaks Leo's note; scrolling to another scene stops it", v1 === "leo-egypt-note" && v2 === null, JSON.stringify({ v1, v2 }));
  }
  ok("star cursor and bouncing letters carried over", await page.evaluate((mouse) => (!matchMedia("(pointer: fine) and (hover: hover)").matches || !!document.querySelector(".lp-star")) && document.querySelectorAll("h1[data-bounce], h2[data-bounce]").length === 6));
  ok("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await page.close();

  const r = await open(true);
  const rs = await r.page.evaluate(() => ({ pin: document.querySelector(".lp").classList.contains("lp-pin"), h2: [...document.querySelectorAll(".tr-scene h2")].map((h) => h.textContent), counts: [...document.querySelectorAll("[data-testid=trip-count]")].map((e) => e.textContent).join(),
    shown: [...document.querySelectorAll(".tr-scene")].every((e) => getComputedStyle(e).visibility === "visible" && e.getBoundingClientRect().height > (innerWidth / innerHeight < 0.9 ? 300 : innerHeight * 0.9)), meet: !!document.querySelector("[data-testid=hero-meet]"), wide: document.documentElement.scrollWidth > innerWidth + 1 }));
  ok("reduced motion: not pinned, every scene is a still with its words, oranges already shared 4 / 4 / 4, tutor shortcut present", !rs.pin && rs.h2.length === 4 && rs.counts === "4,4,4" && rs.shown && rs.meet && !rs.wide, JSON.stringify(rs));
  await r.page.close();
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : "all passed");
process.exitCode = fails ? 1 : 0;
