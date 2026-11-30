// /learn story smoke (30 Nov 2026): beats, pause, Yes, Not now, interrupt, check right/wrong, failed Yes, hostile story, late reply.
// The model is STUBBED at the network layer (every /api/* request is answered here; nothing reaches the server, no paid call).
// So this proves the browser side (validation, sequencing, UI states) and says NOTHING about the real model.
// Needs a build with NEXT_PUBLIC_BRAIN=model NEXT_PUBLIC_TEST_HOOKS=1. Usage: SMOKE_URL=http://localhost:4100/learn?test=1 node scripts/learn-story-smoke.mjs  (W=390 H=844 TAG=p for phone, RM=1 reduced motion)
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const TARGET = process.env.SMOKE_URL || "http://localhost:4100/learn?test=1";
const OUT = fileURLToPath(new URL("./out/", import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
const W = Number(process.env.W || 1280), H = Number(process.env.H || 720), TAG = process.env.TAG || "d";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${detail}`); };

const BEATS1 = [
  { visual: "flag_philippines", text: "Long ago, brave sailors crossed a wide sea. They met people who already lived here." },
  { visual: "date_card", card: "1521", text: "In 1521 a fleet reached the islands." },
  { visual: "place_card", card: "Cebu", text: "They first landed near Cebu." },
];
const STORY1 = { beats: BEATS1, pause: { question: "Would you like to know more about the sailors?", topic: "the first sailors" }, check: { question: "Where did the sailors land first?", options: ["Manila", "Cebu", "Davao"], correctIndex: 1, hint: "Think of the beat with the map pin." } };
const STORY2 = { beats: [{ visual: "title_card", card: "A new home", text: "The sailors stayed for a while." }, { visual: "date_card", card: "1565", text: "Later, more ships came from far away." }], check: { question: "What came later?", options: ["More ships", "Nothing"], correctIndex: 0, hint: "Listen for what arrived next." } };
const reply1 = (story = STORY1) => ({ segments: [{ say: "Magellan's fleet reached the Philippines in 1521." }], story, model: "default" });
const STORYK = { ...STORY1, beats: [{ visual: "flag_philippines", card: "Cebu", text: "Brave sailors first landed near Cebu, on a wide sea." }, BEATS1[1], BEATS1[2]] };
const reply2 = (story = STORY2) => ({ segments: [{ say: "Let's carry on." }], story, model: "default" });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
});

/** One fresh page. `brain(n, body)` returns { status, body, delay? } | "abort" for each POST /api/brain. */
async function open(brain) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [], csp = [], posts = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(m.text()); if (/Content-Security-Policy|Refused/i.test(m.text())) csp.push(m.text()); });
  // No speech engine in the smoke: the voice is not what is tested here, and a silent timeline keeps the run short (each sentence lasts its reading time).
  await page.evaluateOnNewDocument(() => { Object.defineProperty(window, "SpeechSynthesisUtterance", { value: undefined, configurable: true }); });
  await page.evaluateOnNewDocument(() => { document.addEventListener("securitypolicyviolation", (e) => console.error(`Refused (CSP event): ${e.violatedDirective} ${e.blockedURI}`)); });
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  if (process.env.RM) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", async (req) => {
    const url = new URL(req.url());
    if (!url.pathname.startsWith("/api/")) return req.continue();
    if (url.pathname === "/api/brain" && req.method() === "GET")
      return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true, testerRequired: false, signedIn: true, consented: true, entitled: true }) });
    if (url.pathname === "/api/brain" && req.method() === "POST") {
      let body = null; try { body = JSON.parse(req.postData() || "null"); } catch {}
      posts.push(body);
      const r = brain(posts.length, body);
      if (r === "abort") return req.abort("internetdisconnected");
      if (r.delay) await sleep(r.delay);
      return req.respond({ status: r.status, contentType: "application/json", body: JSON.stringify(r.body) });
    }
    return req.respond({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "off_in_smoke" }) }); // voice, events, everything else: off
  });
  await page.goto(TARGET, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("canvas", { timeout: 30000 });
  await sleep(1800);
  await page.click('[data-testid="pick-leo"]');
  await sleep(300);
  await page.click('[data-testid="start"]');
  await page.waitForSelector('[data-testid="demo-badge"]', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="state"]')?.getAttribute("data-state") === "idle", { timeout: 20000 });
  return { page, errors, csp, posts, ctx };
}
const ask = async (page, text) => {
  if (!(await page.$('[data-testid="text-input"]'))) await page.click('[data-testid="type-toggle"]');
  await page.waitForSelector('[data-testid="text-input"]');
  await page.type('[data-testid="text-input"]', text);
  await page.keyboard.press("Enter");
};
/** Ask a story question, wait for the chooser, then pick (full by default). The chooser never auto-advances. */
const askStory = async (page, text, mode = "full") => {
  await ask(page, text);
  if (!(await waitPhase(page, "choose"))) return false;
  await page.click(`[data-testid="learn-${mode}"]`);
  return true;
};
const ph = (page) => page.evaluate(() => document.querySelector('[data-testid="learn-story"]')?.getAttribute("data-phase") ?? null);
const vis = (page) => page.evaluate(() => document.querySelector('[data-testid="learn-pic"]')?.getAttribute("data-visual") ?? null);
const waitPhase = async (page, p, ms = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await ph(page)) === p) return true; await sleep(100); } return false; };
const waitVis = async (page, v, ms = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await vis(page)) === v) return true; await sleep(100); } return false; };
const shot = async (page, n) => { await sleep(350); await page.screenshot({ path: `${OUT}learn-story-${TAG}-${n}.png` }); };
const state = (page) => page.evaluate(() => document.querySelector('[data-testid="state"]')?.getAttribute("data-state"));
const cleanRun = (r, label) => check(`${label}: no page errors, no CSP violations`, r.errors.length === 0 && r.csp.length === 0, r.errors.slice(0, 2).join(" | ") + r.csp.slice(0, 1).join(""));
const stub = (n, b) => (b?.input?.kind === "more" ? { status: 200, body: reply2(), delay: 1200 } : b?.input?.kind === "resume" ? { status: 200, body: { segments: [{ say: "Take your time. What would you like to ask?" }], model: "default" } } : { status: 200, body: reply1() });

try {
  // ---- A/B: the whole arc: beats, pause, Yes, part 2, check wrong, then the right answer is shown
  {
    const r = await open(stub);
    const { page } = r;
    await askStory(page, "who was magellan?");
    check("A1 first beat is the flag card (title of the story starts at once)", await waitVis(page, "flag_philippines"));
    await shot(page, "01-beat1-flag");
    const lab = await page.evaluate(() => document.querySelector('[data-testid="learn-label"]')?.textContent);
    check("A2 flag is labelled simplified and as it looks today", /simplified/i.test(lab || "") && /today/i.test(lab || ""), lab);
    check("A3 beat 2 is the date card", await waitVis(page, "date_card"));
    await shot(page, "02-beat2-date");
    check("A4 beat 3 is the place card", await waitVis(page, "place_card"));
    await shot(page, "03-beat3-place");
    check("A5 the pause appears after the last beat with Yes and Not now", await waitPhase(page, "pause"));
    await shot(page, "04-pause");
    const pauseTxt = await page.evaluate(() => document.querySelector('[data-testid="learn-pause"]')?.textContent || "");
    check("A6 pause asks 'Would you like to know more'", /Would you like to know more/.test(pauseTxt) && /Yes, tell me more/.test(pauseTxt) && /Not now/.test(pauseTxt), pauseTxt);
    const yesBox = await page.evaluate(() => { const b = document.querySelector('[data-testid="learn-yes"]').getBoundingClientRect(); const n = document.querySelector('[data-testid="learn-notnow"]').getBoundingClientRect(); return { yh: b.height, nh: n.height, yw: b.width, nw: n.width }; });
    check("A7 Yes and Not now are at least 44px tall", yesBox.yh >= 44 && yesBox.nh >= 44, JSON.stringify(yesBox));
    check("A8 the teacher is idle and no model call went out for the pause itself", (await state(page)) === "idle" && r.posts.length === 1, `posts=${r.posts.length}`);
    await page.click('[data-testid="learn-yes"]');
    await page.click('[data-testid="learn-yes"]').catch(() => {}); // a double tap is a no-op (the button is already disabled)
    await sleep(150);
    check("A9 Yes shows waiting, sends exactly one 'more' turn with the pause topic", (await ph(page)) === "waiting" && r.posts.length === 2 && r.posts[1].input.kind === "more" && r.posts[1].input.topic === "the first sailors", JSON.stringify(r.posts[1]?.input));
    check("A10 the 'more' request carries the beats told so far as earlier teacher lines", r.posts[1].history.filter((h) => h.role === "teacher").length >= 3, `history=${r.posts[1].history.length}`);
    await shot(page, "05-waiting");
    check("A11 part 2 beats play", await waitVis(page, "title_card"));
    await shot(page, "06-part2-beat1");
    check("A12 part 2 ends on the check (no second pause)", await waitPhase(page, "check") && !(await page.$('[data-testid="learn-pause"]')));
    await shot(page, "07-check");
    const opts = await page.$$eval('[data-testid^="learn-opt-"]', (b) => b.map((x) => x.textContent));
    check("A13 the check has the 2 options from part 2", opts.length === 2, JSON.stringify(opts));
    await page.click('[data-testid="learn-opt-1"]'); // wrong: correctIndex is 0
    await sleep(500);
    const res = await page.evaluate(() => ({ t: document.querySelector('[data-testid="learn-result"]')?.textContent || "", right: document.querySelector('[data-testid="learn-opt-0"]')?.textContent || "", dis: document.querySelector('[data-testid="learn-opt-0"]')?.disabled }));
    check("A14 wrong answer: kind hint, the right answer named and marked", /Not quite/.test(res.t) && /The answer is More ships/.test(res.t) && /Right answer/.test(res.right) && res.dis === true, JSON.stringify(res));
    await shot(page, "08-check-wrong");
    const att = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k) || "").join("\n"));
    check("A15 the attempt is kept as counts only (skill + ids, no story text)", /story\.recall/.test(att) && !/More ships|sailors|Cebu/.test(att.replace(/the first sailors/g, "")), "");
    await page.waitForFunction(() => document.querySelector('[data-testid="state"]')?.getAttribute("data-state") === "idle", { timeout: 15000 }).catch(() => {});
    check("A16 teacher answered out loud and returned to idle (no model call for the check)", (await state(page)) === "idle" && r.posts.length === 2, `posts=${r.posts.length}`);
    cleanRun(r, "A"); await r.ctx.close();
  }

  // ---- C: Not now -> part 1's check -> right answer pulses
  {
    const r = await open(stub);
    const { page } = r;
    await askStory(page, "who was magellan?");
    check("C1 pause reached", await waitPhase(page, "pause"));
    await page.click('[data-testid="learn-notnow"]');
    check("C2 Not now goes to part 1's check without a model call", (await waitPhase(page, "check", 4000)) && r.posts.length === 1);
    await shot(page, "09-notnow-check");
    const labels = await page.$$eval('[data-testid^="learn-opt-"]', (b) => b.map((x) => x.textContent));
    check("C3 three options", labels.length === 3, JSON.stringify(labels));
    const rightIdx = labels.findIndex((l) => /Cebu/.test(l));
    await page.click(`[data-testid="learn-opt-${rightIdx}"]`);
    await sleep(500);
    const ok = await page.evaluate(() => ({ t: document.querySelector('[data-testid="learn-result"]')?.className || "", an: getComputedStyle(document.querySelector('.ls-opts button.right')).animationName }));
    check("C4 right answer: marked right, pulse only without reduced motion", /yes/.test(ok.t) && (process.env.RM ? ok.an === "none" : ok.an === "lsPulse"), JSON.stringify(ok));
    await shot(page, "10-check-right");
    cleanRun(r, "C"); await r.ctx.close();
  }

  // ---- D: Escape at the pause = Not now
  {
    const r = await open(stub);
    const { page } = r;
    await askStory(page, "who was magellan?");
    await waitPhase(page, "pause");
    await page.keyboard.press("Escape");
    check("D1 Escape at the pause = Not now (goes to the check)", await waitPhase(page, "check", 4000));
    await page.click('[data-testid="learn-story"] .widget-close');
    check("D2 the close button removes the card", (await ph(page)) === null);
    cleanRun(r, "D"); await r.ctx.close();
  }

  // ---- E: Stop during a beat, new question at the pause
  {
    const r = await open(stub);
    const { page } = r;
    await askStory(page, "who was magellan?");
    await waitVis(page, "flag_philippines");
    await page.click('[data-testid="interrupt"]');
    await sleep(500);
    check("E1 Stop during a beat removes the card and the teacher goes quiet", (await ph(page)) === null && (await state(page)) === "idle");
    await sleep(7000);
    check("E2 no later beat appears after Stop", (await ph(page)) === null);
    await askStory(page, "who was magellan again?");
    check("E3 a new story starts after Stop", await waitPhase(page, "pause"));
    await ask(page, "what is a volcano?");
    await sleep(400);
    check("E4 a new question at the pause ends the old card at once", (await ph(page)) !== "pause");
    cleanRun(r, "E"); await r.ctx.close();
  }

  // ---- G/H: the next part fails (server error, offline): pause comes back with a kind note, Yes works again
  for (const mode of ["error", "offline"]) {
    let moreCalls = 0;
    const r = await open((n, b) => {
      if (b?.input?.kind !== "more") return { status: 200, body: reply1() };
      moreCalls++;
      if (moreCalls === 1) return mode === "offline" ? "abort" : { status: 502, body: { error: "upstream_failed" } };
      return { status: 200, body: reply2() };
    });
    const { page } = r;
    await askStory(page, "who was magellan?");
    await waitPhase(page, "pause");
    await page.click('[data-testid="learn-yes"]');
    const failed = await page.waitForSelector('[data-testid="learn-failed"]', { timeout: 20000 }).then(() => true, () => false);
    check(`G-${mode}: failed Yes puts the pause back with a plain note`, failed && (await ph(page)) === "pause");
    if (mode === "error") await shot(page, "11-pause-failed");
    const note = await page.evaluate(() => document.querySelector('[data-testid="learn-failed"]')?.textContent || "");
    check(`G-${mode}: the note blames us, not the child, and says what to do`, /on us/.test(note) && /Tap Yes/.test(note), note);
    await sleep(4000);
    await page.click('[data-testid="learn-yes"]');
    check(`G-${mode}: Yes works again and part 2 arrives`, await waitVis(page, "title_card", 30000));
    cleanRun(r, `G-${mode}`); await r.ctx.close();
  }

  // ---- I: hostile stories fall back to the plain answer, never an error to the child
  {
    const hostile = [
      ["markup in a beat", { ...STORY1, beats: [{ ...BEATS1[0], text: "<img src=x onerror=alert(1)> hi" }, BEATS1[1]] }],
      ["link in a beat", { ...STORY1, beats: [{ ...BEATS1[0], text: "Go to www.evil.example now." }, BEATS1[1]] }],
      ["4 beats", { ...STORY1, beats: [...BEATS1, BEATS1[0]] }],
      ["no real visual", { ...STORY1, beats: [{ ...BEATS1[0], visual: "nope" }, { ...BEATS1[1], visual: "x" }] }],
    ];
    for (const [name, story] of hostile) {
      const r = await open(() => ({ status: 200, body: reply1(story) }));
      await ask(r.page, "who was magellan?");
      await sleep(600);
      await r.page.waitForFunction(() => document.querySelector('[data-testid="state"]')?.getAttribute("data-state") === "idle", { timeout: 20000 }).catch(() => {});
      await sleep(500);
      const card = await ph(r.page);
      const banner = await r.page.evaluate(() => document.querySelector(".banner.error")?.textContent || "");
      check(`I: ${name} -> plain answer, no story card, no error banner`, card === null && banner === "" && (await state(r.page)) === "idle", banner);
      if (name === "markup in a beat") await shot(r.page, "12-hostile-plain");
      cleanRun(r, `I ${name}`); await r.ctx.close();
    }
    const r = await open(() => ({ status: 200, body: reply1({ ...STORY1, beats: [{ ...BEATS1[0], visual: "https://evil.example/a.png" }, BEATS1[1]] }) }));
    await askStory(r.page, "who was magellan?");
    check("I: an unknown/URL visual id becomes the title card, never a load", await waitVis(r.page, "title_card"));
    const loaded = await r.page.evaluate(() => performance.getEntriesByType("resource").some((e) => /evil\.example/.test(e.name)));
    check("I: nothing was requested from the hostile URL", !loaded);
    cleanRun(r, "I url"); await r.ctx.close();
  }

  // ---- K: the chooser (full story or quick version) comes first, waits, and costs no model call
  {
    const r = await open((n, b) => (b?.input?.kind === "more" ? { status: 200, body: reply2() } : { status: 200, body: reply1(STORYK) }));
    const { page } = r;
    await ask(page, "who was magellan?");
    check("K1 chooser appears after the spoken answer, before any beat", await waitPhase(page, "choose") && (await vis(page)) === null);
    await shot(page, "13-chooser");
    const box = await page.evaluate(() => { const a = document.querySelector('[data-testid="learn-full"]').getBoundingClientRect(), b = document.querySelector('[data-testid="learn-quick"]').getBoundingClientRect(); return { fh: a.height, qh: b.height, ft: document.querySelector('[data-testid="learn-full"]').textContent, qt: document.querySelector('[data-testid="learn-quick"]').textContent }; });
    check("K2 two buttons, 44px+, Full story and Quick version", box.fh >= 44 && box.qh >= 44 && /Full story/.test(box.ft) && /Quick version/.test(box.qt), JSON.stringify(box));
    await sleep(9000);
    check("K3 it waits: no beat starts by itself, still no model call beyond the question", (await ph(page)) === "choose" && (await vis(page)) === null && r.posts.length === 1);
    await page.keyboard.press("Escape");
    check("K4 Escape = Quick: beat 1 plays, no pause follows", await waitVis(page, "flag_philippines"));
    await shot(page, "14-quick-beat");
    const dots = await page.$$eval(".ls-progress i", (x) => x.length);
    check("K5 quick shows one step, then goes straight to the check (no pause), no model call", dots === 1 && (await waitPhase(page, "check", 40000)) && !(await page.$('[data-testid="learn-pause"]')) && r.posts.length === 1, `dots=${dots} posts=${r.posts.length}`);
    cleanRun(r, "K"); await r.ctx.close();
  }
  {
    // the quick version keeps its check only when beat 1 holds the answer: this story's answer (Cebu) is in beat 3 only
    const r = await open(stub);
    await askStory(r.page, "who was magellan?", "quick");
    await waitVis(r.page, "flag_philippines");
    await sleep(9000);
    check("K6 quick with a check that beat 1 cannot answer: just beat 1, then it ends cleanly (no card)", (await ph(r.page)) === null && (await state(r.page)) === "idle");
    cleanRun(r, "K2"); await r.ctx.close();
  }
  {
    // serious history: sober wording at the chooser, no flags, calm
    const sober = { beats: [{ visual: "flag_philippines", text: "The Holocaust was a time when millions of people were harmed because of who they were." }, { visual: "date_card", card: "1945", text: "We remember it so it never happens again." }], check: { question: "Why do we remember it?", options: ["So it never happens again", "For fun"], correctIndex: 0 } };
    const r = await open(() => ({ status: 200, body: reply1(sober) }));
    await ask(r.page, "tell me about the holocaust");
    check("K7 serious topic: chooser says it is a serious part of history", await waitPhase(r.page, "choose") && /serious part of history/.test(await r.page.evaluate(() => document.querySelector('[data-testid="learn-choose"]')?.textContent || "")));
    await shot(r.page, "15-chooser-sober");
    await r.page.click('[data-testid="learn-full"]');
    check("K8 serious topic: the flag became a plain title card", await waitVis(r.page, "title_card"));
    cleanRun(r, "K3"); await r.ctx.close();
  }

  // ---- J: a late reply after Stop never starts a story
  {
    const r = await open((n, b) => (b?.input?.kind === "text" ? { status: 200, body: reply1(), delay: 5000 } : { status: 200, body: { segments: [{ say: "Take your time. What would you like to ask?" }], model: "default" } }));
    await ask(r.page, "who was magellan?");
    await sleep(700);
    await r.page.click('[data-testid="interrupt"]');
    await sleep(8000);
    check("J: a reply that arrives after Stop is dropped (no card, no speech, idle)", (await ph(r.page)) === null && (await state(r.page)) === "idle");
    cleanRun(r, "J"); await r.ctx.close();
  }
} catch (e) {
  check("smoke ran to the end", false, String(e).slice(0, 300));
}
await browser.close();
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed (viewport ${W}x${H}${process.env.RM ? ", reduced motion" : ""}). Model STUBBED: real model unverified.`);
process.exit(failed.length ? 1 : 0);
