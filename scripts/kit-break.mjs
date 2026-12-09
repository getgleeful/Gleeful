// Break run for the show table (showThings). Needs a test build made with NEXT_PUBLIC_BRAIN=model; the brain is stubbed
// in the browser, so this proves the BROWSER side only (validation, panel, cleanup), never the live model.
//   SMOKE_URL=http://localhost:3222/learn?test=1 SIZE=811x970 [RM=1] [ONLY=a,b] node scripts/kit-break.mjs
// Shots: /tmp/shots/kb-<w>[-rm]-<name>.png
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
const URL_ = process.env.SMOKE_URL || "http://localhost:3222/learn?test=1";
const [w, h] = (process.env.SIZE || "811x970").split("x").map(Number);
const RM = process.env.RM === "1";
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const on = (n) => !ONLY || ONLY.includes(n);
mkdirSync("/tmp/shots", { recursive: true });

const LONG = ["Abcdefghijklmnop", "Wwwwwwwwwwwwwwww", "Mmmmmmmm Mmmmmmm"]; // 16 characters each
const show = (args) => ({ say: "Here it is on the table.", actions: [{ name: "showThings", args }] });
const REPLIES = {
  count1: show({ move: "count", thing: "apple", count: 1 }),
  count7: show({ move: "count", thing: "apples", count: 7 }),
  count20: show({ move: "count", thing: "apples", count: 20 }),
  count20u: show({ move: "count", thing: "zorblaxes", count: 20 }),
  share24: show({ move: "share", thing: "stickers", count: 24, groups: 6, group_name: "friends" }),
  share2: show({ move: "share", thing: "apples", count: 2, groups: 2, group_name: "plates" }),
  share13: show({ move: "share", thing: "apples", count: 13, groups: 3, group_name: "baskets" }),
  sort: show({ move: "sort", bins: ["Living", "Nonliving"], items: [{ thing: "frog", bin: 0 }, { thing: "rock", bin: 1 }, { thing: "plant", bin: 0 }] }),
  sortbig: show({ move: "sort", bins: LONG, items: [{ thing: "quasar thingamabob", bin: 0 }, { thing: "frog", bin: 1 }, { thing: "zorblax", bin: 2 }, { thing: "Wwwwwwwwwwwwwwwwww", bin: 0 }, { thing: "rock", bin: 1 }, { thing: "flibbertigibbet", bin: 2 }] }),
  bad1: show({ move: "count", thing: "<img src=x onerror=alert(1)>", count: 3 }),
  bad2: show({ move: "count", thing: "apples", count: 99 }),
  bad3: { say: "Here it is on the table.", actions: [{ name: "showThings", args: { kit: { move: "count", item: { label: "apples", thing: "apple" }, n: 5 } } }] },
  bad4: show({ move: "sort", bins: ["__proto__", "constructor"], items: [{ thing: "frog", bin: 0 }, { thing: "rock", bin: 7 }] }),
  bad5: show({ move: "share", thing: "apples", count: 3, groups: 6 }),
  bad6: { say: "Here it is on the table.", actions: [{ name: "showThings", args: "count" }, { name: "showThings" }, { name: "showThings", args: null }] },
  mars: { say: "Off we go to Mars.", actions: [{ name: "openWorld", args: { world: "mars" } }] },
  hello: { say: "Hello there. What shall we look at?" },
};

const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
page.on("console", (m) => { if (m.type() === "error" || /Refused/.test(m.text())) errs.push("console: " + m.text().slice(0, 200)); });
await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
if (RM) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
await page.setRequestInterception(true);
const posts = [];
let slowMs = 0;
page.on("request", (r) => {
  const u = new URL(r.url());
  if (u.pathname === "/api/brain" && r.method() === "GET") return r.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true, testerRequired: false, signedIn: true, consented: true, entitled: true, children: [{ id: "11111111-2222-4333-8444-555555555555", name: "Gaddi", grade: 3 }] }) });
  if (u.pathname === "/api/brain" && r.method() === "POST") {
    const body = JSON.parse(r.postData() || "{}"); posts.push(body.input);
    const key = body.input?.kind === "text" ? String(body.input.text || "").replace(/^k /, "") : "";
    const reply = body.input?.kind === "kit" ? { say: "Thank you for telling me." } : Object.hasOwn(REPLIES, key) ? REPLIES[key] : { say: "Okay." };
    const send = () => r.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ model: "default", segments: [reply] }) }).catch(() => {});
    if (slowMs) { const ms = slowMs; slowMs = 0; setTimeout(send, ms); return; }
    return send();
  }
  if (u.pathname === "/api/voice") return r.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: false }) });
  r.continue();
});

const tag = `${w}${RM ? "-rm" : ""}`;
const shot = (n) => page.screenshot({ path: `/tmp/shots/kb-${tag}-${n}.png` });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (id) => `[data-testid="${id}"]`;
let fails = 0, passes = 0;
const check = (ok, name, detail = "") => { ok ? passes++ : fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${detail}`); };
const note = (name, detail = "") => console.log(`NOTE  ${name} ${detail}`);
const has = (sel) => page.$(sel).then((e) => !!e);
const text = (sel) => page.$eval(sel, (e) => e.innerText).catch(() => null);
const kitPosts = () => posts.filter((p) => p?.kind === "kit");
async function idle(ms = 30000) { await page.waitForFunction(() => { const s = document.querySelector('[data-testid="state"]'); return !document.querySelector('[data-testid="interrupt"]') && (!s || !/speaking|thinking/.test(s.textContent || "")); }, { timeout: ms }).catch(() => {}); }
async function type(key) {
  if (!(await has(T("text-input")))) await page.click(T("type-toggle"));
  await page.waitForSelector(T("text-input"), { timeout: 5000 });
  await page.click(T("text-input")); await page.type(T("text-input"), "k " + key); await page.keyboard.press("Enter");
}
async function open(key, move) {
  await idle(); await type(key);
  const ok = await page.waitForFunction((m) => document.querySelector('[data-testid="kit"]')?.getAttribute("data-move") === m, { timeout: 20000 }, move).then(() => true, () => false);
  await idle();
  return ok;
}
const spam = (id, n = 30) => page.evaluate((sel, n) => { for (let i = 0; i < n; i++) document.querySelector(sel)?.click(); }, T(id), n);
/** Panel inside the screen, no sideways scroll, every kit button on top at its centre and its words not cut off. */
async function layout(name) {
  const r = await page.evaluate(() => {
    const k = document.querySelector('[data-testid="kit"]'); if (!k) return null;
    const b = k.getBoundingClientRect(); const out = { sw: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight, l: b.left, r: b.right, t: b.top, b: b.bottom, bad: [] };
    for (const el of k.querySelectorAll("button")) {
      const q = el.getBoundingClientRect(); const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      if (!(top === el || el.contains(top))) out.bad.push("covered:" + (el.dataset.testid || el.ariaLabel));
      if (el.scrollWidth > el.clientWidth + 1) out.bad.push("cut:" + (el.dataset.testid || el.ariaLabel));
      if (q.height < 44 || q.width < 44) out.bad.push(`small(${Math.round(q.width)}x${Math.round(q.height)}):` + (el.dataset.testid || el.ariaLabel));
      if (q.left < 0 || q.right > innerWidth || q.bottom > innerHeight) out.bad.push("off:" + (el.dataset.testid || el.ariaLabel));
    }
    for (const sel of ['[data-testid="mic"]', '[data-testid="type-toggle"]', '[data-testid="text-input"]']) { const el = document.querySelector(sel); if (!el) continue; const q = el.getBoundingClientRect(); if (q.top < b.bottom - 1 && q.bottom > b.top + 1 && q.left < b.right && q.right > b.left) out.bad.push("panel overlaps " + sel); }
    return out;
  });
  check(!!r && r.sw <= r.iw && r.l >= 0 && r.r <= r.iw && r.b <= r.ih && r.bad.length === 0, `layout ${name}`, r ? JSON.stringify({ sw: r.sw, box: [r.l, r.t, r.r, r.b].map(Math.round), bad: r.bad }) : "no panel");
}

await page.goto(URL_, { waitUntil: "load", timeout: 60000 });
await page.waitForSelector(T("onboarding")); await wait(5000);
async function start() { await page.click(T("pick-leo")); await wait(500); await page.click(T("start")); await page.waitForSelector(T("demo-badge")); await wait(9000); await idle(); }
await start();

if (on("count")) {
  check(await open("count1", "count"), "count 1 opens"); await shot("count1"); await layout("count1");
  await page.click(T("kit-tap")); await idle(); await page.click(T("kit-tell")); await wait(600);
  let p = kitPosts().at(-1); check(p?.value === 1 && p?.expect === 1, "count 1: tell carries 1/1", JSON.stringify(p));
  // a second showThings while one is open replaces it and starts from nothing
  check(await open("count20", "count"), "second showThings replaces the first");
  check((await text(T("kit-count"))) === "0", "count starts again at 0", String(await text(T("kit-count"))));
  await wait(2500); await shot("count20-a"); await layout("count20");
  for (let i = 0; i < 5; i++) await page.click(T("kit-tap"));
  await idle(); await page.click(T("kit-tell")); await wait(600);
  p = kitPosts().at(-1); check(p?.value === 5 && p?.expect === 20 && p.value !== p.expect, "early Tell carries the wrong number (5, expect 20)", JSON.stringify(p));
  await idle(); await spam("kit-tap", 30); await wait(400);
  check((await text(T("kit-count"))) === "20", "30 fast taps stop at 20", String(await text(T("kit-count"))));
  await wait(2500); await shot("count20-b");
  const before = kitPosts().length; await spam("kit-tell", 30); await wait(1500);
  check(kitPosts().length - before === 1, "30 fast Tell clicks send one turn", `sent ${kitPosts().length - before}`);
  check(await open("count20u", "count"), "unknown thing (counters) opens"); await wait(2500); await spam("kit-tap", 9); await wait(1500); await shot("count20-unknown");
  // the same with real, separate mouse clicks (a child hammering the button)
  await idle(); const b3 = kitPosts().length;
  for (let i = 0; i < 10; i++) await page.click(T("kit-tell")).catch(() => {});
  await wait(1500); check(kitPosts().length - b3 === 1, "10 real fast clicks on Tell send one turn", `sent ${kitPosts().length - b3}`);
}
if (on("share")) {
  check(await open("share24", "share"), "share 24 into 6 opens"); await wait(2500); await shot("share24-a"); await layout("share24");
  await page.click(T("kit-deal")); await wait(1200); await shot("share24-b");
  await spam("kit-deal", 30); await wait(2500);
  check((await text(T("kit-left"))) === "0", "30 fast deals stop at 0 left", String(await text(T("kit-left")))); await shot("share24-c");
  await idle(); await page.click(T("kit-tell")); await wait(600);
  let p = kitPosts().at(-1); check(p?.value === 4 && p?.expect === 4 && p?.left === 0, "share 24/6: 4 each", JSON.stringify(p));
  check(await open("share2", "share"), "share 2 into 2 opens"); await wait(2500); await shot("share2-a");
  await spam("kit-deal", 30); await wait(1500); await shot("share2-b");
  await idle(); await page.click(T("kit-tell")); await wait(600);
  p = kitPosts().at(-1); check(p?.value === 1 && p?.expect === 1, "share 2/2: 1 each", JSON.stringify(p));
  check(await open("share13", "share"), "share 13 into 3 opens"); await wait(2500);
  await page.click(T("kit-deal")); await idle(); await page.click(T("kit-tell")); await wait(600);
  p = kitPosts().at(-1); check(p?.value === 1 && p?.expect === 4 && p?.left === 1, "share 13/3 early Tell: 1, expect 4, left 1", JSON.stringify(p));
  await idle(); await spam("kit-deal", 30); await wait(2500); check((await text(T("kit-left"))) === "1", "13/3 leaves 1 in the pile", String(await text(T("kit-left")))); await shot("share13");
}
if (on("sort")) {
  check(await open("sortbig", "sort"), "sort 6 things, 3 long groups, unknown things opens"); await wait(2500); await shot("sortbig-a"); await layout("sortbig");
  check((await text(T("kit-current"))) === "quasar thingamabob", "first thing is asked", String(await text(T("kit-current"))));
  await page.click(T("kit-bin-2")); await wait(900); await shot("sortbig-wrong");
  check((await text(T("kit-current"))) === "quasar thingamabob", "a wrong group bounces back");
  const before = kitPosts().length;
  for (let round = 0; round < 6 && (await has(T("kit-bin-0"))); round++) for (const b of [0, 1, 2]) { await spam(`kit-bin-${b}`, 30); await wait(250); if (round === 1 && b === 0) await shot("sortbig-mid"); }
  await wait(600); await shot("sortbig-done"); await layout("sortbig-done");
  await wait(2500);
  const p = kitPosts().at(-1);
  check(kitPosts().length - before === 1 && p?.move === "sort" && p?.value === 6, "sort: one report after the last thing lands", `sent ${kitPosts().length - before} ${JSON.stringify(p)}`);
  check(typeof p?.tries === "number" && p.tries >= 1 && p.tries <= 99, "sort: tries counted and within what the server accepts (0-99)", String(p?.tries));
  await idle(); await wait(2500); await shot("sortbig-end");
  if (await has(T("kit-tell"))) { const b2 = kitPosts().length; await page.click(T("kit-tell")).catch(() => {}); await wait(800); note("Tell after the automatic report sends again", `extra posts ${kitPosts().length - b2}`); }
}
if (on("close")) {
  check(await open("count7", "count"), "count 7 opens"); for (let i = 0; i < 3; i++) await page.click(T("kit-tap"));
  await page.click(`${T("kit")} .widget-close`); await wait(1500);
  check(!(await has(T("kit"))), "close X mid-way clears the table"); await shot("closed");
  const n = posts.length; await idle(); await type("hello"); await wait(2500);
  check(posts.length === n + 1 && !(await has(T("kit"))), "lesson continues after the close, no table");
  // sort: close inside the 900 ms before the automatic report
  check(await open("sort", "sort"), "small sort opens"); const b = kitPosts().length;
  for (const k of [0, 1]) { await page.click(T(`kit-bin-${k}`)); await wait(150); }
  await page.evaluate(() => { document.querySelector('[data-testid="kit-bin-0"]')?.click(); document.querySelector('[data-testid="kit"] .widget-close')?.click(); });
  await wait(2500); check(kitPosts().length === b && !(await has(T("kit"))), "closing right after the last sort sends no late report", `sent ${kitPosts().length - b}`);
}
if (on("stale")) {
  await idle(); slowMs = 4000; await type("count7"); await wait(1200);
  const had = await has(T("interrupt")); if (had) await page.click(T("interrupt"));
  await wait(6000);
  check(had && !(await has(T("kit"))), "a showThings that arrives after Stop shows no table", had ? "" : "(no Stop button while thinking)");
  await idle();
  check(await open("count7", "count"), "table opens again after the stopped turn");
  await idle(); await type("hello"); await wait(700); if (await has(T("interrupt"))) await page.click(T("interrupt")); await wait(1500);
  note("Stop while a table is open", (await has(T("kit"))) ? "table stays" : "table cleared");
  await page.click(`${T("kit")} .widget-close`).catch(() => {}); await wait(500);
}
if (on("bad")) {
  for (const k of ["bad1", "bad2", "bad3", "bad4", "bad5", "bad6"]) {
    await idle(); const n = posts.length; await type(k); await wait(5000);
    const dom = await page.evaluate(() => ({ kit: !!document.querySelector('[data-testid="kit"]'), img: !!document.querySelector('img[src="x"]'), html: document.body.innerHTML.includes("onerror=alert") }));
    check(posts.length === n + 1 && !dom.kit && !dom.img && !dom.html, `invalid showThings (${k}) shows no table and no markup`, JSON.stringify(dom));
  }
  await shot("after-bad");
  check(await open("count7", "count"), "lesson continues: a valid table opens after the invalid ones");
  await page.click(`${T("kit")} .widget-close`); await wait(500);
}
if (on("keys")) {
  check(await open("count7", "count"), "keyboard: count opens");
  await page.evaluate(() => document.activeElement?.blur?.());
  const tabTo = async (id, max = 60) => { for (let i = 0; i < max; i++) { await page.keyboard.press("Tab"); if (await page.evaluate((id) => document.activeElement?.getAttribute("data-testid") === id || (id === "close" && document.activeElement?.classList.contains("widget-close") && !!document.activeElement.closest('[data-testid="kit"]')), id)) return true; } return false; };
  const ring = () => page.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); return { fv: e.matches(":focus-visible"), outline: `${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor}`, shadow: c.boxShadow.slice(0, 60) }; });
  const visible = (r) => r.fv && ((!/^none/.test(r.outline) && !/ 0px/.test(r.outline)) || (r.shadow && r.shadow !== "none"));
  let ok = await tabTo("kit-tap"); let r = ok ? await ring() : null;
  check(ok && visible(r), "Tab reaches Count one more with a visible focus ring", JSON.stringify(r)); await shot("focus-tap");
  await page.keyboard.press("Enter"); await page.keyboard.press("Enter"); await wait(300);
  check((await text(T("kit-count"))) === "2", "Enter counts", String(await text(T("kit-count"))));
  await idle(); ok = await tabTo("kit-tell", 3); r = ok ? await ring() : null; check(ok && visible(r), "Tab reaches Tell with a visible focus ring", JSON.stringify(r));
  await page.keyboard.press("Enter"); await wait(600);
  let p = kitPosts().at(-1); check(p?.move === "count" && p?.value === 2 && p?.expect === 7, "Enter on Tell sends 2 (expect 7)", JSON.stringify(p));
  check(await open("share13", "share"), "keyboard: share opens"); await page.evaluate(() => document.activeElement?.blur?.());
  ok = await tabTo("kit-deal"); await page.keyboard.press("Enter"); await wait(300);
  check(ok && (await text(T("kit-left"))) === "10", "Tab + Enter deals one round", String(await text(T("kit-left"))));
  check(await open("sort", "sort"), "keyboard: sort opens"); await page.evaluate(() => document.activeElement?.blur?.());
  ok = await tabTo("kit-bin-0"); r = ok ? await ring() : null; check(ok && visible(r), "Tab reaches the first group with a visible focus ring", JSON.stringify(r)); await shot("focus-bin");
  await page.keyboard.press("Enter"); await wait(300); // frog -> Living
  check((await text(T("kit-current"))) === "rock", "Enter sorts the first thing", String(await text(T("kit-current"))));
  await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); await wait(300); // rock -> Nonliving
  await page.keyboard.down("Shift"); await page.keyboard.press("Tab"); await page.keyboard.up("Shift"); await page.keyboard.press("Enter"); await wait(400); // plant -> Living
  const after = await page.evaluate(() => ({ done: !document.querySelector('[data-testid="kit-bin-0"]'), focus: document.activeElement?.getAttribute("data-testid") || document.activeElement?.tagName }));
  check(after.done, "keyboard alone finishes the sort", JSON.stringify(after));
  if (after.focus === "BODY") note("focus falls to <body> when the group buttons go away after the last thing", "keyboard users must Tab from the top again");
  await wait(2500); await idle();
  ok = await tabTo("close"); check(ok, "Tab reaches Clear the table"); if (ok) { await page.keyboard.press("Enter"); await wait(500); check(!(await has(T("kit"))), "Enter on it clears the table"); }
}
if (on("end")) {
  check(await open("share13", "share"), "table open before End lesson"); await page.click(T("kit-deal"));
  await page.click('button[aria-label="End lesson"]'); await wait(2500); await shot("ended");
  check(!(await has(T("kit"))), "End lesson clears the table");
  // start again: whatever screen comes next, get back into a lesson
  for (let i = 0; i < 4 && !(await has(T("pick-leo"))) && !(await has(T("start"))); i++) { await wait(1500); }
  if (await has(T("pick-leo"))) await page.click(T("pick-leo")); await wait(500);
  await page.click(T("start")).catch(() => {}); await wait(10000); await idle();
  check(!(await has(T("kit"))), "no table left over after starting again"); await shot("restarted");
  check(await open("count7", "count"), "a table opens in the new lesson");
  await idle(); await type("mars");
  const gone = await page.waitForFunction(() => !document.querySelector('[data-testid="kit"]'), { timeout: 8000 }).then(() => true, () => false);
  check(gone, "openWorld (Mars) clears the table"); await wait(14000); await idle(60000); await shot("mars");
  await type("count7"); await wait(6000);
  check(!(await has(T("kit"))), "showThings outside the classroom is refused (no table on Mars)"); await shot("mars-no-table");
}
check(errs.length === 0, "no page or console errors", JSON.stringify(errs.slice(0, 4)));
console.log(`\n${passes}/${passes + fails} checks passed (${tag})`);
await browser.close();
process.exit(fails ? 1 : 0);
