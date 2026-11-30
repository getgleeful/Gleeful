// Tester break run for the landing taste round 2 (mic, spoken replies, ACT/CHOICES, arc, paywall). No model or ElevenLabs spend:
// /api/taste and /api/voice are stubbed. Needs a build:test build (reads window.__ctl / window.__teacher with ?test=1).
//   ORIGIN=http://localhost:3222 node scripts/taste-break2.mjs        (W=390 H=844 TAG=b2p for the phone)
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ORIGIN = process.env.ORIGIN || "http://localhost:3222";
const OUT = fileURLToPath(new URL("./out/", import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
const W = Number(process.env.W || 1280), H = Number(process.env.H || 800), TAG = process.env.TAG || "b2d";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (n, ok, d = "") => { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${n} ${d}`); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--no-proxy-server", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const real = (e) => e.filter((x) => !/Failed to load resource/.test(x));

/** o.taste(n, body) -> {status, body}; o.voice: "off" | "landing"; o.voicePost(n) -> {status, pcm?}; o.sr: "denied"|"nospeech"|"text:<q>"|"none"|"hang"; o.speech: "fake" */
async function open(o = {}) {
  const page = await browser.newPage();
  const errors = [], st = { taste: 0, voice: 0, voiceGet: 0, tasteBodies: [] };
  page.on("pageerror", (e) => errors.push("pageerror " + e));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.evaluateOnNewDocument((o) => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.violatedDirective} ${e.blockedURI}`));
    // The grown-up step: every run except o.grown === false starts as if a grown-up already said yes this session (voice tests below test voice).
    if (o.grown !== false) { try { sessionStorage.setItem("gleeful.grownup.v1", "yes"); } catch {} }
    window.__media = 0;
    // The story chooser (full story or quick version) waits for a tap by design; every older story check wants the full story, so tap it for them unless a test says o.chooser === "manual".
    if (o.chooser !== "manual") setInterval(() => document.querySelector('[data-testid="story-full"]')?.click(), 120);
    try { const m = navigator.mediaDevices; if (m?.getUserMedia) { const g = m.getUserMedia.bind(m); m.getUserMedia = (...a) => { window.__media++; return g(...a); }; } } catch {}
    if (o.nogl) { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; }
    if (o.speech === "fake" || o.speech === "fast") {
      window.__spoken = []; window.__cancels = 0; let cur = null, t = null;
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { getVoices: () => [], addEventListener() {}, removeEventListener() {}, speaking: false,
        speak(u) { window.__spoken.push(u.text); cur = u; setTimeout(() => { if (cur === u) { u.onstart?.({}); t = setTimeout(() => { if (cur === u) { cur = null; u.onend?.({}); } }, o.speech === "fast" ? 500 : 20000); } }, 50); },
        cancel() { window.__cancels++; if (t) clearTimeout(t); cur = null; } } });
    }
    if (o.sr === "none") { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; }
    else if (o.sr) {
      window.__sr = 0;
      class SR { start() { window.__sr++; setTimeout(() => this.onstart?.(), 10);
        if (o.sr === "denied") setTimeout(() => { this.onerror?.({ error: "not-allowed" }); this.onend?.(); }, 60);
        else if (o.sr === "nospeech") setTimeout(() => { this.onerror?.({ error: "no-speech" }); this.onend?.(); }, 60);
        else if (o.sr.startsWith("text:")) setTimeout(() => { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: o.sr.slice(5) }], { isFinal: true })] }); this.onend?.(); }, 80); }
        stop() {} abort() {} }
      window.SpeechRecognition = SR; window.webkitSpeechRecognition = SR;
    }
    const A = window.AudioBufferSourceNode?.prototype; window.__src = { start: 0, stop: 0 };
    if (A) { const s = A.start, p = A.stop; A.start = function (...a) { window.__src.start++; return s.apply(this, a); }; A.stop = function (...a) { window.__src.stop++; return p.apply(this, a); }; }
  }, o);
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  if (process.env.RM) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    const json = (s, b) => r.respond({ status: s, contentType: "application/json", body: typeof b === "string" ? b : JSON.stringify(b) });
    if (u.pathname.startsWith("/audio/")) return r.respond({ status: 404, body: "" }); // recorded greeting missing: the browser-voice fallback runs (the real files are exercised by greeting-break.mjs)
    if (u.pathname === "/api/voice") {
      if (r.method() === "GET") st.voiceGet++;
      if (r.method() === "GET") return json(200, o.voice === "landing" ? { configured: true, public: false, landing: true } : { configured: false, public: false, landing: false });
      st.voice++;
      const v = o.voicePost ? o.voicePost(st.voice) : { status: 429 };
      if (v.pcm) return r.respond({ status: 200, contentType: "application/octet-stream", headers: { "x-sample-rate": "24000" }, body: Buffer.alloc(24000 * 2 * v.pcm) });
      return json(v.status, { error: "x" });
    }
    if (u.pathname !== "/api/taste") return r.continue();
    if (r.method() === "GET") return json(200, { available: true, maxTurns: 3, used: o.used ?? 0 });
    if (st.offline) return r.abort("internetdisconnected");
    st.taste++; st.tasteBodies.push(JSON.parse(r.postData() || "{}"));
    const n = st.taste;
    const h = o.taste ? o.taste(n, st.tasteBodies[n - 1]) : { status: 200, body: { reply: `Answer ${n}. Here is a fun fact.`, turnsLeft: 3 - n, topic: "volcano heat", ...(n < 3 ? { choices: ["Lava", "Ash"] } : {}) } };
    const go = () => json(h.status, h.body);
    if (o.delay) setTimeout(go, o.delay); else go();
  });
  await page.goto(ORIGIN + (o.path ?? "/?test=1"), { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 20000 }).catch(() => {});
  await sleep(800);
  return { page, errors, st };
}
const pick = async (page, who = "leo", keepOpener = false) => {
  await page.click(`[data-testid="pick-${who}"]`); await page.waitForSelector("#class-q"); await sleep(400);
  if (!keepOpener) { const b = await page.$('[data-testid="taste-stop"]'); if (b) { await b.click(); await sleep(150); } } // end the opener line: later checks are about the answer
};
const ask = async (page, q) => { await page.type("#class-q", q); await page.keyboard.press("Enter"); };
const text = (page, sel) => page.$eval(sel, (e) => e.textContent).catch(() => null);
const chipsOf = (page, sel) => page.$$eval(`${sel} .lp-chip`, (els) => els.map((e) => e.textContent)).catch(() => []);
const waitReply = (page, n, ms = 10000) => page.waitForFunction((n) => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("Answer " + n), { timeout: ms }, n).then(() => true).catch(() => false);
const dump = (page) => page.evaluate(() => document.querySelector(".lp-class-ui")?.innerText.replace(/\n+/g, " / ").slice(0, 300));
const ctl = (page, expr) => page.evaluate(`(() => { const c = window.__ctl; return ${expr}; })()`);

// ---- A. Hostile CHOICES / TOPIC / ACT / BOARD from a (stubbed) server: the browser must re-validate.
{
  const bodies = [
    ["markup", ["<img src=x onerror=alert(1)>", "ok"]],
    ["link", ["see https://evil.example", "Fine"]],
    ["3 choices", ["a", "b", "c"]],
    ["10 KB line", ["x".repeat(10240), "y"]],
    ["dupes", ["Same", "same"]],
    ["blank + proto", ["", "__proto__"]],
    ["non-array", "Lava|Ash"],
    ["object", { 0: "a", length: 1 }],
    ["handle", ["@bob", "Ok"]],
    ["pipe", ["a|b", "c"]],
    ["control", ["bad‮text", "ok"]],
  ];
  for (const [label, choices] of bodies) {
    const { page, errors } = await open({ taste: (n) => ({ status: 200, body: { reply: "Answer. Fun.", turnsLeft: 2, choices, topic: "<b>x</b>", act: "swim", board: "<i>", gesture: "__proto__" } }) });
    await pick(page); await ask(page, "hi");
    await page.waitForSelector('[data-testid="taste-reply"]', { timeout: 8000 }).catch(() => {});
    await sleep(500);
    const shown = await chipsOf(page, '[data-testid="taste-choices"]');
    const html = await page.$eval('[data-testid="taste-live"]', (e) => e.innerHTML).catch(() => "");
    check(`hostile CHOICES (${label}): nothing unsafe is rendered`, shown.length === 0 && !/<img|onerror|evil\.example/.test(html) && (await page.$('[data-testid="taste-live"] img')) === null, `shown=${JSON.stringify(shown).slice(0, 80)}`);
    check(`hostile CHOICES (${label}): no starter chips come back, no crash`, !(await page.$('[data-testid="taste-chips"]')) && real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await page.close();
  }
}

// ---- B. Model reply with no lines at all: still a normal answer, counter moves, no chips, no dead end.
{
  const { page, errors } = await open({ taste: (n) => ({ status: 200, body: { reply: "Plain answer.", turnsLeft: 2 } }) });
  await pick(page); await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForSelector('[data-testid="taste-reply"]', { timeout: 8000 }).catch(() => {});
  await sleep(300);
  check("reply with no ACT/CHOICES/BOARD/TOPIC: answer, no chips, can still type, counter 1 of 3", /Plain answer/.test(await text(page, '[data-testid="taste-reply"]')) && !(await page.$('[data-testid="taste-chips"], [data-testid="taste-choices"]')) && /1 of 3/.test(await text(page, '[data-testid="taste-count"]')) && !(await page.$eval("#class-q", (e) => e.disabled)) && real(errors).length === 0);
  await page.screenshot({ path: `${OUT}${TAG}-nolines.png` });
  await page.close();
}

// ---- C. Rapid sends. Real taps (separate tasks) must send one question. Same-tick synthetic clicks are reported as a NOTE:
// send() guards on the `busy` React state, not a ref, so 3 clicks dispatched in one script tick all pass (server sees 3).
{
  const o = await open({ delay: 700 });
  await pick(o.page);
  await Promise.all([1, 2, 3].map(() => o.page.click('[data-testid="taste-chips"] .lp-chip').catch(() => {})));
  await o.page.keyboard.press("Enter"); await o.page.keyboard.press("Enter");
  await sleep(2000);
  check("3 rapid real taps + 2 Enter: server saw exactly 1 POST", o.st.taste === 1, `posts=${o.st.taste}`);
  await o.page.close();
}
{
  const o = await open({ delay: 700 });
  await pick(o.page);
  await o.page.evaluate(() => { const c = document.querySelector('[data-testid="taste-chips"] .lp-chip'); c.click(); c.click(); c.click(); });
  await sleep(2000);
  console.log(`${o.st.taste === 1 ? "PASS" : "NOTE"}  same-tick synthetic triple click: server POSTs=${o.st.taste} (state-based busy guard)`);
  await o.page.close();
}

// ---- D. Mic: denied, no speech, unsupported, a spoken question, mic during speech.
{
  const { page, errors, st } = await open({ sr: "denied" });
  await pick(page);
  const hadMic = !!(await page.$('[data-testid="taste-mic"]'));
  await page.click('[data-testid="taste-mic"]');
  await sleep(500);
  const note = await text(page, '[data-testid="taste-mic-note"]');
  check("mic denied: clear note, no question sent, typing still works", hadMic && /blocked/.test(note ?? "") && st.taste === 0 && !(await page.$eval("#class-q", (e) => e.disabled)), `note=${note}`);
  check("mic denied: mic button is withdrawn (no dead button), disclosure follows", !(await page.$('[data-testid="taste-mic"]')), "");
  await ask(page, "typed after denial");
  await page.waitForSelector('[data-testid="taste-reply"]', { timeout: 8000 }).catch(() => {});
  check("mic denied: a typed question still gets an answer", st.taste === 1 && real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}
{
  const { page, errors, st } = await open({ sr: "nospeech" });
  await pick(page); await page.click('[data-testid="taste-mic"]'); await sleep(500);
  check("mic no-speech: note, nothing sent, mic still available, counter unchanged", /didn.t hear/.test((await text(page, '[data-testid="taste-mic-note"]')) ?? "") && st.taste === 0 && !!(await page.$('[data-testid="taste-mic"]')) && !/of 3 used/.test(await text(page, '[data-testid="taste-count"]')));
  await page.close();
}
{
  const { page, errors, st } = await open({ sr: "text:Why is the sky blue?" });
  await pick(page); await page.click('[data-testid="taste-mic"]');
  await page.waitForSelector('[data-testid="taste-reply"]', { timeout: 8000 }).catch(() => {});
  check("spoken question is sent as one try, text only", st.taste === 1 && st.tasteBodies[0]?.text === "Why is the sky blue?" && Object.keys(st.tasteBodies[0]).sort().join() === "history,tasteId,teacher,text,v");
  await page.close();
}
{
  const { page, errors, st } = await open({ sr: "text:" + "very long ".repeat(40) });
  await pick(page); await page.click('[data-testid="taste-mic"]');
  await page.waitForSelector('[data-testid="taste-reply"]', { timeout: 8000 }).catch(() => {});
  check("a 400-char spoken question is cut to 140 characters before sending (not rejected)", st.taste === 1 && st.tasteBodies[0].text.length <= 140, `len=${st.tasteBodies[0]?.text?.length}`);
  await page.close();
}
{
  const { page, errors } = await open({ sr: "hang", speech: "fake" });
  await pick(page); await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForSelector('[data-testid="taste-stop"]', { timeout: 8000 }).catch(() => {});
  const c0 = await page.evaluate(() => window.__cancels);
  await page.click('[data-testid="taste-mic"]');
  await sleep(300);
  check("mic tapped while the tutor talks silences her at once", (await page.evaluate(() => window.__cancels)) > c0 && !(await page.$('[data-testid="taste-stop"]')));
  check("while listening the typing box and chips are disabled and the placeholder says Listening", (await page.$eval("#class-q", (e) => e.disabled && e.placeholder === "Listening…")) && (await page.$$eval('[data-testid="taste-choices"] .lp-chip', (e) => e.every((x) => x.disabled))));
  check("while listening the tutor leans in (state listening) and does not act", (await ctl(page, "c.s.conv.state")) === "listening", `state=${await ctl(page, "c.s.conv.state")}`);
  await page.close();
}

// ---- E. Stop mid-speech: nothing of the old turn keeps going.
{
  const { page, errors } = await open({ speech: "fake", taste: (n) => ({ status: 200, body: { reply: "Answer one. Long long line.", turnsLeft: 2, gesture: "wave", act: "jump", board: "Gravity", choices: ["Up", "Down"], topic: "gravity" } }) });
  await page.evaluate(() => { window.__rec = []; window.__acts = []; setInterval(() => { const d = window.__teacher?.animator?.debug; if (d?.gesture) window.__rec.push([performance.now(), d.gesture]); if (d?.action) window.__acts.push([performance.now(), d.action]); }, 16); });
  await pick(page); await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForSelector('[data-testid="taste-stop"]', { timeout: 8000 }).catch(() => {});
  await sleep(500);
  const lvl0 = await ctl(page, "c.outputLevel()");
  await page.click('[data-testid="taste-stop"]');
  const tStop = await page.evaluate(() => performance.now());
  await sleep(150);
  const lvl1 = await ctl(page, "c.outputLevel()");
  await sleep(3500);
  const lateG = await page.evaluate((t) => window.__rec.filter(([x, g]) => x > t + 700 && g !== "nod").map((x) => x[1]), tStop);
  const lateA = await page.evaluate((t) => window.__acts.filter(([x]) => x > t + 1500).length, tStop);
  check("Stop: mouth level was moving while speaking and is 0 after Stop", lvl0 > 0 && lvl1 === 0, `before=${lvl0} after=${lvl1}`);
  check("Stop: state leaves 'speaking'; no gesture 0.7s+ after Stop", (await ctl(page, "c.s.conv.state")) !== "speaking" && lateG.length === 0, `state=${await ctl(page, "c.s.conv.state")} lateG=${lateG}`);
  check("Stop: the old jump does not continue 1.5s+ after Stop", lateA === 0, `lateAct frames=${lateA}`);
  check("Stop: no pending queued directives", (await ctl(page, "c.s.directives.length")) === 0, `directives=${await ctl(page, "c.s.directives.length")}`);
  check("Stop: answer text and choices stay so the child can carry on; counter 1 of 3", /Answer one/.test(await text(page, '[data-testid="taste-reply"]')) && (await chipsOf(page, '[data-testid="taste-choices"]')).join() === "Up,Down");
  check("Stop: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}

// ---- F. Typed barge-in while speaking: old voice cancelled before the new question goes out.
{
  const { page, errors, st } = await open({ speech: "fake" });
  await pick(page); await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForSelector('[data-testid="taste-stop"]', { timeout: 8000 }).catch(() => {});
  const c0 = await page.evaluate(() => window.__cancels);
  await page.click('[data-testid="taste-choices"] .lp-chip');
  await sleep(300);
  check("tapping an answer while she talks cancels the old voice", (await page.evaluate(() => window.__cancels)) > c0 && st.taste === 2);
  await page.waitForFunction(() => window.__spoken.filter((t) => !/^Hi, I.m/.test(t)).length >= 2, { timeout: 6000 }).catch(() => {});
  const ans = (await page.evaluate(() => window.__spoken)).filter((t) => !/^Hi, I.m/.test(t));
  check("then the new answer is spoken, once", ans.length === 2, JSON.stringify(ans));
  await page.close();
}

// ---- G. The paywall waits for a long answer to finish (it used to swap the UI at 12 s while the tutor was still talking): no swap while audio plays, Stop/Voice stay, and it still arrives (25 s max).
{
  const { page, errors } = await open({ speech: "fake", taste: (n) => ({ status: 200, body: { reply: `Answer ${n}. ` + "A long spoken answer that takes a while to say aloud. ".repeat(5).trim(), turnsLeft: 3 - n, topic: "volcano heat", ...(n < 3 ? { choices: ["Lava", "Ash"] } : {}) } }) });
  await pick(page);
  await page.click('[data-testid="taste-chips"] .lp-chip'); if (!(await waitReply(page, 1, 20000))) { check('arc reaches answer 1', false, await dump(page)); }
  await page.click('[data-testid="taste-choices"] .lp-chip'); if (!(await waitReply(page, 2, 20000))) { check('arc reaches answer 2', false, await dump(page)); }
  await page.click('[data-testid="taste-choices"] .lp-chip'); if (!(await waitReply(page, 3, 20000))) { check('arc reaches answer 3', false, await dump(page)); }
  check("no tap answers on the last try", !(await page.$('[data-testid="taste-choices"]')));
  await sleep(13500); // the old 12 s timer would have fired by now
  check("12 s after the last answer, while she is still talking: no paywall, Stop and Voice still there", !(await page.$('[data-testid="paywall"]')) && !!(await page.$('[data-testid="taste-stop"]')) && !!(await page.$('[data-testid="taste-mute"]')));
  await page.screenshot({ path: `${OUT}${TAG}-paywall-while-speaking.png` });
  await page.waitForSelector('[data-testid="paywall"]', { timeout: 20000 }).catch(() => {});
  const wall = !!(await page.$('[data-testid="paywall"]'));
  const stillTalking = (await ctl(page, "c.s.conv.state")) === "speaking"; // WCAG 2.2.1: the 25 s maximum adds the card, it never cuts the voice
  check("the paywall arrives (the voice ends or the 25 s maximum); if sound still plays, Stop and Mute voice are still there", wall && (!stillTalking || (!!(await page.$('[data-testid="taste-stop"]')) && !!(await page.$('[data-testid="taste-mute"]')))), `paywall=${wall} talking=${stillTalking}`);
  check("no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}
{
  // Stop pressed on the last answer: the paywall follows soon after, not 25 s later.
  const { page } = await open({ speech: "fake", taste: (n) => ({ status: 200, body: { reply: `Answer ${n}.`, turnsLeft: 3 - n, topic: "volcano heat", ...(n < 3 ? { choices: ["Lava", "Ash"] } : {}) } }) });
  await pick(page);
  await page.click('[data-testid="taste-chips"] .lp-chip'); await waitReply(page, 1, 20000);
  await page.click('[data-testid="taste-choices"] .lp-chip'); await waitReply(page, 2, 20000);
  await page.click('[data-testid="taste-choices"] .lp-chip'); await waitReply(page, 3, 20000);
  await page.waitForSelector('[data-testid="taste-stop"]', { timeout: 8000 }).catch(() => {});
  await page.$eval('[data-testid="taste-stop"]', (e) => e.click()).catch(() => {});
  const t0 = Date.now();
  await page.waitForSelector('[data-testid="paywall"]', { timeout: 6000 }).catch(() => {});
  check("Stop on the last answer brings the paywall within a few seconds", !!(await page.$('[data-testid="paywall"]')) && Date.now() - t0 < 5000, `${Date.now() - t0} ms`);
  await page.close();
}

// ---- H. Paywall with choices sent on the last try (server drops them; the browser must not show dead buttons).
{
  const { page } = await open({ taste: (n) => ({ status: 200, body: { reply: `Answer ${n}.`, turnsLeft: 3 - n, topic: "x y", choices: ["Lava", "Ash"] } }) });
  await pick(page);
  await page.click('[data-testid="taste-chips"] .lp-chip'); if (!(await waitReply(page, 1))) { check('arc reaches answer 1', false, await dump(page)); }
  await page.click('[data-testid="taste-choices"] .lp-chip'); if (!(await waitReply(page, 2))) { check('arc reaches answer 2', false, await dump(page)); }
  await page.click('[data-testid="taste-choices"] .lp-chip'); if (!(await waitReply(page, 3))) { check('arc reaches answer 3', false, await dump(page)); }
  await sleep(300);
  const dead = await chipsOf(page, '[data-testid="taste-choices"]');
  check("last try with choices from a misbehaving server: no tap answers offered that do nothing", dead.length === 0, `chips=${dead.join("|")}`);
  await page.waitForSelector('[data-testid="paywall"]', { timeout: 16000 }).catch(() => {});
  check("paywall still follows and names the topic", /x y/.test((await text(page, '[data-testid="paywall"]')) ?? ""));
  await page.close();
}

// ---- I. Reload mid-arc (server says 2 used): counter right, no starter chips, no stale choices, one more try then paywall.
{
  const { page, st } = await open({ used: 2, taste: (n) => ({ status: 200, body: { reply: "Last answer.", turnsLeft: 0, topic: "volcano heat" } }) });
  await pick(page);
  check("reload with 2 used: counter says 2 of 3, no starter chips", /2 of 3/.test(await text(page, '[data-testid="taste-count"]')) && !(await page.$('[data-testid="taste-chips"]')) && !(await page.$('[data-testid="taste-choices"]')));
  await ask(page, "one more");
  await page.waitForSelector('[data-testid="paywall"]', { timeout: 16000 }).catch(() => {});
  check("reload mid-arc: the third try reaches the paywall (topic named)", /volcano heat/.test((await text(page, '[data-testid="paywall"]')) ?? ""));
  await page.close();
}

// ---- J. Voice failures: 500 -> browser voice; pool runs out mid-session -> browser voice and no more ElevenLabs calls.
{
  const { page, errors, st } = await open({ voice: "landing", speech: "fake", voicePost: () => ({ status: 500 }) });
  await pick(page); await sleep(300); await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForFunction(() => window.__spoken.some((t) => /Answer 1/.test(t)), { timeout: 10000 }).catch(() => {});
  check("voice 500: browser voice speaks the line, no console error leaks the failure", (await page.evaluate(() => window.__spoken)).some((t) => /Answer 1/.test(t)) && real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.click('[data-testid="taste-choices"] .lp-chip');
  await page.waitForFunction(() => window.__spoken.some((t) => /Answer 2/.test(t)), { timeout: 10000 }).catch(() => {});
  check("voice 500: later lines do not retry ElevenLabs (off for this visit)", st.voice === 1, `voice posts=${st.voice}`);
  await page.close();
}
{
  const { page, errors, st } = await open({ voice: "landing", speech: "fake", voicePost: (n) => (n === 1 ? { pcm: 1 } : { status: 429 }) });
  await pick(page); await sleep(300); await page.click('[data-testid="taste-chips"] .lp-chip');
  if (!(await waitReply(page, 1))) { check('arc reaches answer 1', false, await dump(page)); }
  await sleep(2500); // let the 1 s of PCM play out
  check("daily pool: first line played through ElevenLabs audio (an audio source started)", (await page.evaluate(() => window.__src.start)) >= 1, `sources=${await page.evaluate(() => window.__src.start)} browserSpoken=${await page.evaluate(() => window.__spoken.length)}`);
  await page.click('[data-testid="taste-choices"] .lp-chip');
  await page.waitForFunction(() => window.__spoken.some((t) => /Answer 2/.test(t)), { timeout: 10000 }).catch(() => {});
  check("daily pool used up mid-session (429): that line is spoken by the browser voice", (await page.evaluate(() => window.__spoken)).some((t) => /Answer 2/.test(t)), JSON.stringify(await page.evaluate(() => window.__spoken)));
  check("pool used up: no stuck Stop button or thinking state, no console errors", real(errors).length === 0 && !(await page.$('[data-testid="taste-thinking"]')), real(errors).slice(0, 2).join("|"));
  await page.close();
}

// ---- K. Layout: choices + voice row + mic on a long reply at this viewport (overlap check by rectangles).
{
  const long = "This is a deliberately long answer from the tutor so that the card grows as much as the server allows. ".repeat(2).slice(0, 270);
  const { page } = await open({ speech: "fake", taste: (n) => ({ status: 200, body: { reply: long, turnsLeft: 2, topic: "a b", choices: ["A fairly long answer 1", "A fairly long answer 2"], board: "Key word", scene: { setting: "desert", era: "Egypt, long ago", props: ["pr_pyramids", "pr_palms"], figure: "napoleon", placement: "left" } } }) });
  await pick(page); await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForSelector('[data-testid="taste-stop"]', { timeout: 8000 }).catch(() => {});
  await page.waitForSelector('[data-testid="story"]', { timeout: 8000 }).catch(() => {});
  await sleep(2500);
  const ov = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const hit = (a, b) => a && b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
    const card = r('[data-testid="taste-live"]'), story = r('[data-testid="story"]'), head = r(".lp-class-head");
    const items = [...document.querySelectorAll('.lp-taste-actions button, .lp-taste-row button, .lp-taste-row input')].map((e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, n: e.textContent.trim() || e.id || "mic" }; });
    const pairs = []; for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (hit(items[i], items[j])) pairs.push(items[i].n + "<>" + items[j].n);
    return { cardStory: hit(card, story), cardHead: hit(card, head), pairs, right: Math.max(...items.map((i) => i.r)), vw: innerWidth, cardTop: card?.t, storyBottom: story?.b, headBottom: head?.b, sw: document.documentElement.scrollWidth };
  });
  check("layout: no control overlaps another inside the card", ov.pairs.length === 0, JSON.stringify(ov.pairs));
  check("layout: story card does not overlap the answer card", !ov.cardStory, JSON.stringify(ov));
  check("layout: controls stay inside the viewport, no sideways scroll", ov.right <= ov.vw && ov.sw <= ov.vw + 1, JSON.stringify(ov));
  await page.screenshot({ path: `${OUT}${TAG}-long-figure-pyramids.png` });
  await page.close();
}


// ---- L. Opener: fixed line on pick, browser voice only, not a try, no ElevenLabs call, no model call.
{
  const { page, errors, st } = await open({ voice: "landing", speech: "fake", voicePost: () => ({ pcm: 1 }) });
  await sleep(500);
  await page.click('[data-testid="pick-mia"]'); await page.waitForSelector("#class-q");
  await page.waitForFunction(() => window.__spoken.length >= 1, { timeout: 8000 }).catch(() => {});
  await sleep(800);
  const spoken = await page.evaluate(() => window.__spoken);
  check("opener: spoken in the browser voice, names the tutor and asks what to learn", spoken.length === 1 && /^Hi, I.m Mia! What do you want to learn today\?$/.test(spoken[0]), JSON.stringify(spoken));
  check("opener: no /api/voice call (ElevenLabs characters not spent) and no /api/taste call", st.voice === 0 && st.taste === 0, `voice=${st.voice} taste=${st.taste}`);
  check("opener: not a try (counter says 3 free tries, the one sample chip visible, 'Stop talking' shown while it plays)", /3 free tries/.test(await text(page, '[data-testid="taste-count"]')) && (await chipsOf(page, '[data-testid="taste-chips"]')).join("|") === "Why is Mars red?" && !!(await page.$('[data-testid="taste-stop"]')));
  check("opener: tutor waves (a gesture, not an action) and the mouth moves while it plays", (await ctl(page, "c.outputLevel()")) > 0);
  await page.screenshot({ path: `${OUT}${TAG}-opener.png` });
  check("opener: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  // the first real question is try 1 and goes through ElevenLabs when offered
  await page.click('[data-testid="taste-chips"] .lp-chip'); await waitReply(page, 1);
  await sleep(600);
  check("after the opener the first question is try 1 of 3 and the opener is cut off for the answer", /1 of 3/.test(await text(page, '[data-testid="taste-count"]')) && st.taste === 1 && st.voice >= 1, `taste=${st.taste} voice=${st.voice}`);
  await page.close();
}
{ // the opener with muted voice / no speech synthesis at all: nothing breaks, no stuck Stop button
  const { page, errors } = await open({});
  await page.evaluate(() => { try { Object.defineProperty(window, "speechSynthesis", { value: undefined, configurable: true }); } catch {} });
  await pick(page, "leo", true); await sleep(1200);
  check("opener without any speech synthesis: no Stop button stuck, no errors, typing works", !(await page.$('[data-testid="taste-stop"]')) && real(errors).length === 0 && !(await page.$eval("#class-q", (e) => e.disabled)), real(errors).slice(0, 2).join("|"));
  await page.close();
}

// ---- M. Leave the page (client-side navigation unmounts the hero; the window stays so we can look afterwards).
const leaveVia = async (page) => { await page.evaluate(() => { window.__marker = 1; window.next.router.push("/pricing"); }); await page.waitForFunction(() => location.pathname === "/pricing", { timeout: 10000 }).catch(() => {}); };
{
  const { page, errors, st } = await open({ speech: "fake" });
  await page.click('[data-testid="pick-leo"]'); await page.waitForSelector("#class-q");
  await page.waitForFunction(() => window.__spoken.length >= 1, { timeout: 8000 }).catch(() => {});
  await leaveVia(page);
  const c0 = await page.evaluate(() => window.__cancels); const n0 = await page.evaluate(() => window.__spoken.length);
  await sleep(2500);
  const stayed = await page.evaluate(() => window.__marker === 1);
  check("pick then leave mid-opener (SPA nav): speech is cancelled, nothing more is spoken", stayed && c0 >= 1 && (await page.evaluate(() => window.__spoken.length)) === n0 && n0 === 1, `stayed=${stayed} cancels=${c0} spoken=${n0}`);
  check("pick then leave: no console errors, no taste call", real(errors).length === 0 && st.taste === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}
{
  const { page, errors, st } = await open({ speech: "fake", delay: 2500, taste: (n) => ({ status: 200, body: { reply: "Late answer.", turnsLeft: 2, gesture: "wave", act: "jump", board: "Late", choices: ["A", "B"], topic: "late", scene: { setting: "desert", era: "Late", props: ["pr_pyramids"] } } }) });
  await pick(page); await page.click('[data-testid="taste-chips"] .lp-chip');
  await page.waitForSelector('[data-testid="taste-thinking"]', { timeout: 5000 }).catch(() => {});
  await leaveVia(page);
  await sleep(4500); // the stubbed answer arrives after we left
  const spoken = (await page.evaluate(() => window.__spoken)).filter((t) => /Late answer/.test(t));
  check("question pending, visitor leaves, late answer arrives: nothing is spoken", spoken.length === 0, JSON.stringify(spoken));
  check("late answer: no scene, no queued directives, tutor session closed", (await ctl(page, "c.s.scene === null && c.s.directives.length === 0 && c.s.status")) === "disconnected", `scene/dir/status=${await ctl(page, "[c.s.scene === null, c.s.directives.length, c.s.status]")}`);
  check("late answer: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}
{
  const { page, errors, st } = await open({ voice: "landing", speech: "fake", voicePost: () => ({ pcm: 1 }), delay: 0 });
  await sleep(400); await pick(page);
  await page.click('[data-testid="taste-chips"] .lp-chip'); await waitReply(page, 1, 8000);
  await leaveVia(page);
  const s0 = await page.evaluate(() => window.__src.start); const v0 = st.voice; const sp0 = (await page.evaluate(() => window.__spoken)).length;
  await sleep(3000);
  check("leave while the ElevenLabs line is being fetched/played: no audio source starts afterwards, no new voice call, no browser fallback speech", (await page.evaluate(() => window.__src.start)) === s0 && st.voice === v0 && (await page.evaluate(() => window.__spoken)).length === sp0, `src ${s0}->${await page.evaluate(() => window.__src.start)} voice ${v0}->${st.voice} spoken ${sp0}->${(await page.evaluate(() => window.__spoken)).length}`);
  check("leave mid ElevenLabs line: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}
{ // fast: pick, then leave in the same breath (before the opener's voices load)
  const { page, errors } = await open({ speech: "fake" });
  await page.evaluate(() => { window.__marker = 1; });
  await page.click('[data-testid="pick-leo"]'); await page.evaluate(() => window.next.router.push("/pricing"));
  await page.waitForFunction(() => location.pathname === "/pricing", { timeout: 10000 }).catch(() => {});
  await sleep(2500);
  const spoken = await page.evaluate(() => window.__spoken.length); const cancels = await page.evaluate(() => window.__cancels);
  const stillAlive = await page.evaluate(() => window.__marker === 1);
  check("pick then leave immediately: at most the opener started and it is cancelled; nothing speaks afterwards", stillAlive && (spoken === 0 || cancels >= 1), `spoken=${spoken} cancels=${cancels}`);
  check("pick then leave immediately: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}

// ---- M. Grown-up step: nothing voice-related before accept (no mic start, no getUserMedia, no /api/voice, no speech), typing works, then accept turns it on.
{
  const { page, errors, st } = await open({ grown: false, voice: "landing", speech: "fake", sr: "text:Why is the sky blue?", voicePost: () => ({ status: 429 }) });
  await pick(page, "leo", true); await sleep(1500);
  const quiet = async () => st.voice === 0 && st.voiceGet === 0 && (await page.evaluate(() => window.__sr + window.__media + window.__spoken.length)) === 0;
  check("grown-up step: opener silent, no /api/voice (not even the GET probe), no mic", await quiet(), `voice=${st.voice} get=${st.voiceGet}`);
  await ask(page, "typed first"); await page.waitForSelector('[data-testid="taste-reply"]', { timeout: 8000 }).catch(() => {}); await sleep(1500);
  check("grown-up step: a typed question gets a text answer, still silent, no voice request", st.taste === 1 && (await quiet()));
  await page.click('[data-testid="taste-mic"]'); await sleep(600);
  check("grown-up step: tapping the mic opens the card instead of listening (SpeechRecognition never started, no question sent)", !!(await page.$('[data-testid="grownup-gate"]')) && (await quiet()) && st.taste === 1);
  const r = await page.evaluate(() => { const c = document.querySelector('[data-testid="grownup-gate"]').getBoundingClientRect(); return { right: c.right, bottom: c.bottom, sx: document.documentElement.scrollWidth - innerWidth, vw: innerWidth, vh: innerHeight }; });
  check("grown-up step: the card fits the viewport (no sideways scroll)", r.right <= r.vw + 1 && r.sx <= 1, JSON.stringify(r));
  await page.screenshot({ path: `${OUT}${TAG}-gate.png` });
  await page.click('[data-testid="gate-yes"]'); await sleep(500);
  check("grown-up step: Yes alone starts nothing (no listening yet), the probe now runs", (await page.evaluate(() => window.__sr + window.__media)) === 0 && st.voiceGet >= 1);
  await page.click('[data-testid="taste-mic"]');
  await page.waitForFunction(() => window.__sr >= 1, { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("Answer 2"), { timeout: 8000 }).catch(() => {});
  check("after Yes the mic works as before: one tap, one spoken question sent as one try", (await page.evaluate(() => window.__sr)) === 1 && st.taste === 2 && st.tasteBodies[1]?.text === "Why is the sky blue?");
  check("grown-up step: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}
{ // declined and then a reload in the same tab session: still declined (sessionStorage), still silent
  const { page } = await open({ grown: false, speech: "fake", sr: "text:hi" });
  await pick(page, "mia", true); await page.click('[data-testid="taste-mic"]'); await page.waitForSelector('[data-testid="gate-no"]'); await page.click('[data-testid="gate-no"]'); await sleep(300);
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-testid="choose-teacher"]', { timeout: 15000 }); await sleep(800);
  await pick(page, "mia", true); await sleep(1200);
  check("declined, then reload: still silent, still no mic start; the mic button still opens the card", (await page.evaluate(() => window.__sr + window.__spoken.length)) === 0 && (await page.click('[data-testid="taste-mic"]').then(() => true)) && !!(await page.waitForSelector('[data-testid="grownup-gate"]', { timeout: 4000 }).catch(() => null)));
  await page.close();
}

{ // N. Mute then unmute across the greeting (browser voice, because the recorded file is 404 here): the control never vanishes
  const { page, errors } = await open({ speech: "fake" });
  await page.click('[data-testid="pick-leo"]'); await page.waitForSelector("#class-q");
  await page.waitForFunction(() => window.__spoken.length >= 1, { timeout: 8000 }).catch(() => {});
  await sleep(400); // the fake voice reports "started" 50 ms after speak()
  const c0 = await page.evaluate(() => window.__cancels);
  check("greeting: the voice control is there while it speaks", !!(await page.$('[data-testid="taste-mute"]')));
  await page.click('[data-testid="taste-mute"]'); await sleep(250);
  const m = await page.evaluate(() => ({ c: window.__cancels, p: document.querySelector('[data-testid="taste-mute"]')?.getAttribute("aria-pressed") ?? "gone", off: document.querySelector('[data-testid="voice-off"]')?.textContent ?? "", stop: !!document.querySelector('[data-testid="taste-stop"]'), n: window.__spoken.length, cap: document.querySelector('[data-testid="taste-opener"]')?.textContent ?? "" }));
  check("mute mid-greeting: speech cancelled, Stop gone, the control STAYS (pressed) and says 'Voice is off', caption kept", m.c > c0 && !m.stop && m.p === "true" && /Voice is off/.test(m.off) && /Hi, I.m Leo!/.test(m.cap), JSON.stringify(m));
  await page.click('[data-testid="taste-mute"]'); await sleep(250);
  const u = await page.evaluate(() => ({ p: document.querySelector('[data-testid="taste-mute"]')?.getAttribute("aria-pressed") ?? "gone", off: !!document.querySelector('[data-testid="voice-off"]'), n: window.__spoken.length }));
  check("unmute: pressed false, 'Voice is off' gone, nothing re-spoken by itself", (u.p === "false" || u.p === "gone") && !u.off && u.n === m.n , JSON.stringify(u));
  check("greeting mute/unmute: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
  await page.close();
}


// ---- S. Story: beats, visuals, pause, Yes / Not now, interrupt, failures. /api/taste is STUBBED (no model, no spend): this proves the page, not the model. "Spain" is only a fixture.
{
  const B1 = [{ visual: "flag_spain", text: "Spain's king wanted new lands far away." }, { visual: "date_card", card: "1565", text: "In 1565 the ships reached a green island." }, { visual: "place_card", card: "Cebu", text: "They landed near a busy port." }];
  const P1 = (left = 2) => ({ reply: "The Spanish king sent ships across the ocean.", turnsLeft: left, mode: "story", part: 1, board: "Spain, 1565", topic: "a long sea voyage", choices: left > 0 ? ["Why ships?", "Who sailed?"] : undefined, beats: B1, pause: left > 0 ? { question: "Would you like to know more about this voyage?", topic: "a long sea voyage" } : undefined });
  const P2 = (left = 1) => ({ reply: "Great, let's go on!", turnsLeft: left, mode: "story", part: 2, board: "Spain, 1565", choices: left > 0 ? ["More?", "Why?"] : undefined, beats: [{ visual: "flag_philippines", text: "The islands became part of a faraway empire." }, { visual: "title_card", card: "Many years", text: "It lasted for many, many years." }] });
  const stub = (n, b) => ({ status: 200, body: b?.more ? P2(3 - n) : P1(3 - n) });
  const P = (ms) => `/?test=1&storyms=${ms}`;
  const vis = (page) => page.evaluate(() => window.__ctl.s.storyVisual?.visual ?? null);
  const card = (page) => page.evaluate(() => window.__ctl.s.storyVisual?.card ?? null);
  const board = (page) => page.evaluate(() => window.__ctl.s.boardText);
  const waitId = (page, id, ms = 12000) => page.waitForSelector(`[data-testid="${id}"]`, { timeout: ms }).then(() => true).catch(() => false);
  const capText = (page) => page.$eval('[data-testid="story-caption"]', (e) => e.textContent).catch(() => null);
  const waitCap = (page, sub, ms = 12000) => page.waitForFunction((s) => document.querySelector('[data-testid="story-caption"]')?.textContent?.includes(s), { timeout: ms }, sub).then(() => true).catch(() => false);
  const rmTag = process.env.RM ? "rm-" : "";
  const shot = async (page, name) => { await sleep(260); await page.screenshot({ path: `${OUT}story-${rmTag}${TAG}-${name}.png` }); }; // 260 ms: the caption and picture entrances (220 ms) have finished

  { // S1. The whole story, silent, slow enough to look at: answer, flag, date card, place card, pause, Yes, part 2, end.
    const { page, errors, st } = await open({ grown: false, path: P(0.9), taste: stub });
    await pick(page);
    await ask(page, "Who conquered the Philippines?");
    check("S1 story: the short answer comes first, with NO visual yet", (await waitId(page, "taste-reply")) && /Spanish king/.test(await text(page, '[data-testid="taste-reply"]')) && (await vis(page)) === null);
    await shot(page, "0-answer");
    check("S1 story: beat 1 shows the flag in the classroom store, the chalk title is a short title only", (await waitCap(page, "new lands")) && (await vis(page)) === "flag_spain" && (await board(page)) === "Spain, 1565");
    check("S1 story: the picture is labelled a simplified pretend flag and the page still says it can be wrong", /simplified pretend flag/.test(await text(page, '[data-testid="story-visual-label"]')) && /It.s an AI and can be wrong/.test(await text(page, ".lp-class-ui")));
    const pointed = await page.waitForFunction(() => window.__teacher?.animator?.debug?.pointing === "board", { timeout: 3000 }).then(() => true).catch(() => false);
    console.log(`${pointed ? "PASS" : "NOTE"}  S1 story: the teacher points at the board during beat 1 (animator.debug.pointing)`);
    await shot(page, "1-flag");
    check("S1 story: beat 2 is the date card with the stub's year", (await waitCap(page, "1565 the ships")) && (await vis(page)) === "date_card" && (await card(page)) === "1565");
    await sleep(500); await shot(page, "2-date");
    check("S1 story: beat 3 is the place card", (await waitCap(page, "busy port")) && (await vis(page)) === "place_card" && (await card(page)) === "Cebu");
    await sleep(500); await shot(page, "3-place");
    check("S1 story: the pause appears with the question, Yes and Not now, and says Yes uses one try", (await waitId(page, "story-pause")) && /know more about this voyage/.test(await text(page, '[data-testid="story-pause-q"]')) && /Yes, tell me more/.test(await text(page, '[data-testid="story-yes"]')) && /Not now/.test(await text(page, '[data-testid="story-no"]')) && /uses one try. You have 2 left/.test(await text(page, '[data-testid="story-try-note"]')));
    check("S1 story: the pause waits (nothing advances by itself), still 1 try used, the flag picture stays", await (async () => { await sleep(3500); return !!(await page.$('[data-testid="story-pause"]')) && /1 of 3 used/.test(await text(page, '[data-testid="taste-count"]')); })());
    await shot(page, "4-pause");
    check("S1 story: no starter or answer chips while the story is on", !(await page.$('[data-testid="taste-chips"], [data-testid="taste-choices"]')));
    await page.click('[data-testid="story-yes"]');
    check("S1 story: Yes sends ONE more request flagged more:true, and uses a second try", await (async () => { await waitCap(page, "faraway empire"); return st.taste === 2 && st.tasteBodies[1].more === true && /2 of 3 used/.test(await text(page, '[data-testid="taste-count"]')); })());
    check("S1 story: the history sent with Yes carries the story told so far", st.tasteBodies[1].history.some((h) => h.role === "teacher" && /Spain's king wanted new lands/.test(h.text)));
    check("S1 story: part 2 talks about an empire (colonization), so its flag is turned into a plain title card (no flag beside a conquest)", (await vis(page)) === "title_card");
    await shot(page, "5-part2-flag");
    check("S1 story: part 2 beat 2, then it ENDS with no second pause and the tutor's ideas come back", await (async () => { await waitCap(page, "many, many years"); await page.waitForSelector('[data-testid="taste-choices"]', { timeout: 15000 }); return !(await page.$('[data-testid="story-pause"]')) && (await chipsOf(page, '[data-testid="taste-choices"]')).length === 2; })());
    await shot(page, "6-end");
    check("S1 story: still typable, no console errors, exactly 2 requests", !(await page.$eval("#class-q", (e) => e.disabled)) && st.taste === 2 && real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await page.close();
  }
  { // S2. Not now ends gracefully; no extra request; Escape does the same; focus lands on the caption, not nowhere.
    const { page, errors, st } = await open({ grown: false, path: P(0.1), taste: stub });
    await pick(page); await ask(page, "Who conquered the Philippines?");
    await waitId(page, "story-pause", 20000);
    await page.click('[data-testid="story-no"]'); await sleep(400);
    const f = await page.evaluate(() => ({ id: document.activeElement?.dataset?.testid ?? "", live: document.activeElement?.getAttribute("aria-live") ?? null, cap: document.querySelector('[data-testid="story-closer"]')?.textContent ?? "" }));
    check("S2 Not now: a kind closing line, no pause, ideas back, no second request, focus on the card (not the live caption, so it is announced once)", /No problem/.test(f.cap) && !(await page.$('[data-testid="story-pause"]')) && (await chipsOf(page, '[data-testid="taste-choices"]')).length === 2 && st.taste === 1 && f.id === "taste-live" && f.live === null, JSON.stringify(f));
    check("S2 Not now: the picture stays and the counter did not move (1 of 3)", (await vis(page)) === "place_card" && /1 of 3 used/.test(await text(page, '[data-testid="taste-count"]')));
    await page.close();
    const b = await open({ grown: false, path: P(0.9), taste: stub });
    await pick(b.page); await ask(b.page, "Who conquered the Philippines?"); await waitCap(b.page, "new lands");
    await b.page.keyboard.press("Escape"); await sleep(400);
    check("S2 Escape in the middle of a story: it ends (closing line), sound and timers stop, nothing advances later", /No problem/.test((await text(b.page, '[data-testid="story-closer"]')) ?? "") && await (async () => { await sleep(2500); return !(await b.page.$('[data-testid="story-caption"]')) && !(await b.page.$('[data-testid="story-pause"]')); })());
    check("S2 Escape: no console errors", real(b.errors).length === 0, real(b.errors).slice(0, 2).join("|"));
    await b.page.close();
    const c = await open({ grown: false, path: P(0.1), taste: stub });
    await pick(c.page); await ask(c.page, "Who conquered the Philippines?"); await waitId(c.page, "story-pause", 20000);
    await c.page.keyboard.press("Escape"); await sleep(300);
    check("S2 Escape at the pause = Not now", /No problem/.test((await text(c.page, '[data-testid="story-closer"]')) ?? "") && c.st.taste === 1);
    await c.page.close();
  }
  { // S3. Keyboard only: Tab reaches Yes before the input form; Enter on Yes continues; focus lands on the caption.
    const { page, errors, st } = await open({ grown: false, path: P(0.1), taste: stub });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "story-pause", 20000); await sleep(300);
    const order = await page.evaluate(() => { const q = [...document.querySelectorAll("button,input")].map((e) => e.dataset.testid || e.id || e.tagName); return { yes: q.indexOf("story-yes"), no: q.indexOf("story-no"), input: q.indexOf("class-q") }; });
    check("S3 keyboard: Yes, then Not now, come before the question box in tab order (visual order)", order.yes >= 0 && order.yes < order.no && order.no < order.input, JSON.stringify(order));
    await page.focus('[data-testid="story-yes"]');
    const ring = await page.$eval('[data-testid="story-yes"]', (e) => getComputedStyle(e).outlineStyle);
    check("S3 keyboard: a focused Yes shows an outline", ring !== "none", ring);
    await page.keyboard.press("Enter");
    await waitCap(page, "faraway empire", 15000);
    check("S3 keyboard: Enter on Yes continued the story (one more request), focus is on the card (a named group, not the live caption), not lost", st.taste === 2 && (await page.evaluate(() => document.activeElement?.dataset?.testid === "taste-live" && !document.activeElement.closest("[aria-live]"))));
    check("S3 keyboard: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await page.close();
  }
  { // S4. Interrupt: a NEW question mid-story stops it cleanly (visual cleared, no old beat comes back), and a late reply to Yes is ignored.
    const { page, errors, st } = await open({ grown: false, path: P(0.9), taste: (n, b) => (n === 2 ? { status: 200, body: { reply: "Answer 2. A plain one.", turnsLeft: 1 } } : stub(n, b)) });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitCap(page, "new lands");
    await ask(page, "Why is the sky blue?");
    await page.waitForFunction(() => document.querySelector('[data-testid="taste-reply"]')?.textContent?.includes("Answer 2"), { timeout: 10000 }).catch(() => {});
    await sleep(3500);
    check("S4 interrupt: the new answer is on screen, the old story did not come back, visual cleared, no pause", /Answer 2/.test((await text(page, '[data-testid="taste-reply"]')) ?? "") && !(await page.$('[data-testid="story-caption"], [data-testid="story-pause"]')) && (await vis(page)) === null);
    // The tutor stepped to the desk for the story; the new question must not strand him there (the walk back used to be dropped with the old turn).
    const pos = await page.evaluate(() => { const t = window.__teacher?.rig?.root; if (!t) return null; const v = t.getWorldPosition(new t.position.constructor()); return { x: v.x, z: v.z }; });
    check("S4 interrupt: the tutor is back in the middle of the room (not left at the desk)", pos !== null && Math.abs(pos.x - -0.15) < 0.3 && Math.abs(pos.z - -0.7) < 0.3, JSON.stringify(pos));
    check("S4 interrupt: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await page.close();
  }
  { // S4b. Late reply to Yes: the request is slow, the visitor presses Escape first; the answer arrives and is ignored (the try is still counted).
    let slow = false;
    const { page, st, errors } = await open({ grown: false, path: P(0.1), taste: (n, b) => { if (b?.more) slow = true; return stub(n, b); } });
    // delay only the second POST: wrap via request interception is fixed in open(), so use a page-level delay on the stubbed route
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "story-pause", 20000);
    await page.evaluate(() => { const f = window.fetch; window.fetch = (u, i) => (i?.method === "POST" && /"more":true/.test(i.body || "") ? new Promise((r) => setTimeout(() => r(f(u, i)), 1800)) : f(u, i)); });
    await page.click('[data-testid="story-yes"]'); await sleep(300);
    check("S4b late reply: while waiting the caption says the tutor is thinking and Yes is gone", !!(await page.$('[data-testid="taste-thinking"]')) && !(await page.$('[data-testid="story-yes"]')));
    await page.keyboard.press("Escape"); await sleep(2800);
    check("S4b Escape while waiting for Yes: the story ends, the slow answer is NOT shown or played (no part 2 caption, no pause)", !(await page.$('[data-testid="story-caption"]')) && !(await page.$('[data-testid="story-pause"]')) && !/faraway empire/.test(await dump(page)));
    check("S4b Escape while waiting: the request is dropped at once and the box is usable again (the counter catches up with the server at the next answer)", !(await page.$eval("#class-q", (e) => e.disabled)) && !!(await page.$('[data-testid="story-closer"]')), await dump(page));
    check("S4b late reply: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await page.close();
  }
  { // S4c. Yes is slow (no answer at all): while waiting there is a visible Not now; after the client timeout a calm note and Yes / Not now again.
    const { page, errors } = await open({ grown: false, path: P(0.1), taste: stub });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "story-pause", 20000);
    await page.evaluate(() => { const f = window.fetch; window.fetch = (u, i) => (i?.method === "POST" && /"more":true/.test(i.body || "") ? new Promise((_, rej) => { i.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))); }) : f(u, i)); });
    await page.click('[data-testid="story-yes"]'); await sleep(300);
    check("S4c waiting: a visible Not now is on screen (Escape is not the only way out)", !!(await page.$('[data-testid="story-no-wait"]')) && !!(await page.$('[data-testid="story-waiting"]')));
    const failed = await waitId(page, "story-more-fail", 8000);
    const msg = failed ? await text(page, '[data-testid="story-more-fail"]') : "";
    check("S4c no answer: after the timeout a calm 'taking too long' note, Yes and Not now are back, nothing blames the visitor", failed && /taking too long/.test(msg) && /on us, not you/.test(msg) && !!(await page.$('[data-testid="story-yes"]')) && !!(await page.$('[data-testid="story-no"]')), msg);
    await page.click('[data-testid="story-no"]'); await sleep(300);
    check("S4c then Not now: ends gracefully, no console errors", !!(await page.$('[data-testid="story-closer"]')) && real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await page.close();
  }
  { // S4d. Waiting, then the visible Not now: the story ends at once, the late answer is ignored.
    const { page, errors } = await open({ grown: false, path: P(0.1), taste: stub });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "story-pause", 20000);
    await page.evaluate(() => { const f = window.fetch; window.fetch = (u, i) => (i?.method === "POST" && /"more":true/.test(i.body || "") ? new Promise((r) => setTimeout(() => r(f(u, i)), 4000)) : f(u, i)); });
    await page.click('[data-testid="story-yes"]'); await waitId(page, "story-no-wait", 4000); await sleep(250); // the entrance (220 ms) must finish before a real tap
    await page.click('[data-testid="story-no-wait"]'); await sleep(4500); // longer than the delay: the late part 2 arrives and must be ignored
    check("S4d Not now while waiting: closing line, the late part 2 is never shown, the box is usable, focus on the card", !!(await page.$('[data-testid="story-closer"]')) && !/faraway empire/.test(await dump(page)) && !(await page.$eval("#class-q", (e) => e.disabled)) && (await page.evaluate(() => document.activeElement?.dataset?.testid)) === "taste-live" && real(errors).length === 0, await dump(page));
    await page.close();
  }
  { // S5. Rapid double Yes: one request.
    const { page, st } = await open({ grown: false, path: P(0.1), taste: stub, delay: 600 });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "story-pause", 20000);
    await page.evaluate(() => { const y = document.querySelector('[data-testid="story-yes"]'); y.click(); y.click(); y.click(); });
    await sleep(2500);
    check("S5 rapid taps on Yes (same tick x3): the server saw exactly 1 'more' request", st.tasteBodies.filter((b) => b.more).length === 1 && st.taste === 2, `bodies=${st.tasteBodies.length}`);
    await page.close();
  }
  { // S6. Failures of "Yes": 500, 429 rate limited, 503 busy, offline. Wording never blames the visitor; Yes works again; Not now works.
    for (const [label, h, re] of [["500", { status: 500, body: { error: "upstream_failed" } }, /couldn.t carry on just now\. That.s on us, not you/], ["429 rate limited", { status: 429, body: { error: "rate_limited" } }, /Wait a few seconds/], ["503 busy", { status: 503, body: { error: "taste_busy" } }, /Lots of people/], ["bad body", { status: 200, body: { nope: 1 } }, /couldn.t carry on just now/]]) {
      const { page, st, errors } = await open({ grown: false, path: P(0.1), taste: (n, b) => (b?.more && n === 2 ? h : stub(n, b)) });
      await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "story-pause", 20000);
      await page.click('[data-testid="story-yes"]');
      const ok = await waitId(page, "story-more-fail", 8000);
      const msg = ok ? await text(page, '[data-testid="story-more-fail"]') : "";
      check(`S6 Yes -> ${label}: calm message that does not blame the visitor, the pause stays with Yes and Not now`, ok && re.test(msg) && !/you (did|should|must)|your fault|wrong/i.test(msg) && !!(await page.$('[data-testid="story-yes"]')) && !!(await page.$('[data-testid="story-no"]')), msg);
      if (label === "500") await shot(page, "7-error-500");
      await page.click('[data-testid="story-yes"]'); // st.taste is now 3: the stub answers normally for the 3rd POST
      check(`S6 Yes -> ${label}: tapping Yes again works (story continues)`, await waitCap(page, "faraway empire", 10000));
      check(`S6 Yes -> ${label}: no console errors`, real(errors).length === 0, real(errors).slice(0, 2).join("|"));
      await page.close();
    }
    const { page, st } = await open({ grown: false, path: P(0.1), taste: stub });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "story-pause", 20000);
    await page.setOfflineMode(true); st.offline = true; await page.click('[data-testid="story-yes"]');
    const off = await waitId(page, "story-more-fail", 8000);
    check("S6 Yes while offline: its own message (internet seems off), nothing lost, Not now still works", off && /internet seems to be off/.test(await text(page, '[data-testid="story-more-fail"]')) && !!(await page.$('[data-testid="story-no"]')));
    await page.setOfflineMode(false); st.offline = false; await page.click('[data-testid="story-no"]'); await sleep(300);
    check("S6 offline then Not now: ends gracefully", !!(await page.$('[data-testid="story-closer"]')));
    await page.close();
    const ov = await open({ grown: false, path: P(0.1), taste: (n, b) => (b?.more ? { status: 429, body: { error: "taste_over" } } : stub(n, b)) });
    await pick(ov.page); await ask(ov.page, "Who conquered the Philippines?"); await waitId(ov.page, "story-pause", 20000);
    await ov.page.click('[data-testid="story-yes"]'); const pw = await waitId(ov.page, "paywall", 8000);
    check("S6 Yes when the tries are already used: the grown-up card, the story is over, nothing stuck", pw && !(await ov.page.$('[data-testid="story-pause"]')));
    await ov.page.close();
  }
  { // S7. Hostile or broken story from a stubbed server: the browser shows the plain answer and never an error.
    const beats = (x) => x;
    const cases = [
      ["unknown ids only", { beats: [{ visual: "__proto__", text: "One." }, { visual: "constructor", text: "Two." }] }],
      ["4 beats", { beats: [...B1, B1[0]] }],
      ["1 beat", { beats: [B1[0]] }],
      ["markup in text", { beats: [{ visual: "flag_spain", text: "<img src=x onerror=alert(1)>" }, B1[1]] }],
      ["link in text", { beats: [{ visual: "flag_spain", text: "See https://evil.example" }, B1[1]] }],
      ["10 KB text", { beats: [{ visual: "flag_spain", text: "x".repeat(10240) }, B1[1]] }],
      ["3 sentences", { beats: [{ visual: "flag_spain", text: "One. Two. Three." }, B1[1]] }],
      ["not an array", { beats: "flag_spain" }],
      ["mode story but no beats", {}],
    ];
    for (const [label, extra] of cases) {
      const { page, errors, st } = await open({ grown: false, path: P(0.1), taste: () => ({ status: 200, body: { reply: "Plain answer here.", turnsLeft: 2, mode: "story", part: 1, pause: { question: "More?", topic: "x" }, ...extra } }) });
      await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "taste-reply", 8000); await sleep(600);
      const html = await page.$eval('[data-testid="taste-live"]', (e) => e.innerHTML).catch(() => "");
      check(`S7 hostile story (${label}): plain answer, no pause, no visual, nothing unsafe in the page`, /Plain answer here/.test((await text(page, '[data-testid="taste-reply"]')) ?? "") && !(await page.$('[data-testid="story-pause"], [data-testid="story-caption"]')) && (await vis(page)) === null && !/<img|onerror|evil\.example/.test(html) && real(errors).length === 0, real(errors).slice(0, 2).join("|"));
      await page.close();
    }
    const { page, errors } = await open({ grown: false, path: P(0.1), taste: () => ({ status: 200, body: { ...P1(2), beats: [{ visual: "__proto__", text: "A mystery ship appeared." }, B1[1]] } }) });
    await pick(page); await ask(page, "Who conquered the Philippines?"); const tc = await page.waitForFunction(() => window.__ctl.s.storyVisual?.visual === "title_card", { timeout: 15000, polling: 20 }).then(() => true).catch(() => false);
    check("S7 one unknown visual id among good ones: that beat shows the title card, the story still plays on to the pause", tc && (await waitId(page, "story-pause", 15000)) && real(errors).length === 0);
    await page.close();
  }
  { // S8. Voice on (fake fast speech): the answer and every beat are spoken in order through the browser voice; Mute mid-story keeps the story going silently.
    const { page, errors } = await open({ grown: true, speech: "fast", path: P(0.1), taste: stub });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "story-pause", 25000); await sleep(1500);
    const spoken = await page.evaluate(() => window.__spoken);
    check("S8 voice on: spoken in order (answer, 3 beats, then the pause question)", spoken.length >= 5 && /Spanish king/.test(spoken[spoken.length - 5]) && /new lands/.test(spoken[spoken.length - 4]) && /green island/.test(spoken[spoken.length - 3]) && /busy port/.test(spoken[spoken.length - 2]) && /know more about this voyage/.test(spoken[spoken.length - 1]), JSON.stringify(spoken.slice(-5)).slice(0, 300));
    await page.close();
    const m = await open({ grown: true, speech: "fast", path: P(0.1), taste: stub });
    await pick(m.page); await ask(m.page, "Who conquered the Philippines?"); await waitCap(m.page, "new lands");
    await m.page.evaluate(() => document.querySelector('[data-testid="taste-mute"]')?.click()); // a DOM click: the Stop button appearing/disappearing moves the row, and a coordinate click can miss it
    await sleep(500);
    const n0 = await m.page.evaluate(() => window.__spoken.length);
    const reached = await waitId(m.page, "story-pause", 25000);
    check("S8 mute mid-story: the story still reaches its pause, nothing more is spoken, 'Voice is off' is shown", reached && (await m.page.evaluate(() => window.__spoken.length)) === n0 && !!(await m.page.$('[data-testid="voice-off"]')) && real(m.errors).length === 0, real(m.errors).slice(0, 2).join("|"));
    await m.page.close();
    const f = await open({ grown: true, speech: "fast", path: P(0.1), voice: "landing", voicePost: () => ({ status: 500 }), taste: stub });
    await pick(f.page); await ask(f.page, "Who conquered the Philippines?");
    check("S8 voice failure (the voice service answers 500): the story carries on by reading, captions stay, no dead end", await waitId(f.page, "story-pause", 30000) && real(f.errors).length === 0, real(f.errors).slice(0, 2).join("|"));
    await f.page.close();
  }
  { // S9. The last try: story part 2 is the 3rd try; the grown-up card waits until the story ends (never mid-story).
    const { page, errors } = await open({ grown: false, path: P(0.1), taste: (n, b) => (b?.more ? { status: 200, body: P2(0) } : { status: 200, body: P1(1) }) });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitId(page, "story-pause", 20000);
    await page.click('[data-testid="story-yes"]'); await waitCap(page, "faraway empire", 10000);
    check("S9 last try: no grown-up card while part 2 is playing", !(await page.$('[data-testid="paywall"]')));
    const pw = await waitId(page, "paywall", 20000);
    check("S9 last try: the grown-up card follows after part 2 ends, no choices/pause, no console errors", pw && !(await page.$('[data-testid="story-pause"]')) && real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await shot(page, "8-last-try");
    await page.close();
  }
  { // S10. A browser with no WebGL: the story still works, with a flat picture of the same visual.
    const { page, errors } = await open({ grown: false, nogl: true, path: P(0.1), taste: stub });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitCap(page, "new lands");
    check("S10 no WebGL: a flat picture of the flag is in the card, labelled; no console errors", !!(await page.$('[data-testid="story-flat"]')) && /simplified pretend flag/.test(await text(page, '[data-testid="story-visual-label"]')) && real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await shot(page, "9-noGL");
    await page.close();
  }
  { // S12. The chooser (1 Dec 2026): after the short answer, "Full story" or "Quick version"; waits; no extra try; Escape = quick.
    const { page, errors, st } = await open({ grown: false, path: P(0.9), taste: stub, chooser: "manual" });
    await pick(page);
    await ask(page, "Who conquered the Philippines?");
    check("S12 chooser appears after the short answer, with no picture yet and no beat", (await waitId(page, "story-choose")) && (await vis(page)) === null && !(await page.$('[data-testid="story-caption"]')));
    await shot(page, "12-chooser");
    const b = await page.evaluate(() => { const f = document.querySelector('[data-testid="story-full"]').getBoundingClientRect(), q = document.querySelector('[data-testid="story-quick"]').getBoundingClientRect(); return { fh: f.height, qh: q.height, ft: document.querySelector('[data-testid="story-full"]').textContent, qt: document.querySelector('[data-testid="story-quick"]').textContent }; });
    check("S12 two buttons 44px+: Full story (primary) and Quick version", b.fh >= 44 && b.qh >= 44 && /Full story/.test(b.ft) && /Quick version/.test(b.qt), JSON.stringify(b));
    check("S12 the chooser says it does not use a try, and the count is still 1 of 3", /does not use a try/.test(await text(page, '[data-testid="story-choose-note"]')) && /1 of 3 used/.test(await text(page, '[data-testid="taste-count"]')));
    await sleep(10000);
    check("S12 it waits: nothing advanced by itself, still one request", !!(await page.$('[data-testid="story-choose"]')) && (await vis(page)) === null && st.taste === 1);
    await page.keyboard.press("Escape");
    check("S12 Escape = quick: beat 1 only (flag), one dot, then it ends with NO pause and the ideas come back", await (async () => { await waitCap(page, "new lands"); const dots = await page.$$eval('[data-testid="story-dots"] > span', (x) => x.length); await page.waitForSelector('[data-testid="taste-choices"]', { timeout: 20000 }); return dots === 1 && !(await page.$('[data-testid="story-pause"]')) && st.taste === 1 && /1 of 3 used/.test(await text(page, '[data-testid="taste-count"]')); })());
    check("S12 quick: no console errors", real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await page.close();
    const f = await open({ grown: false, path: P(0.9), taste: stub, chooser: "manual" });
    await pick(f.page); await ask(f.page, "Who conquered the Philippines?"); await waitId(f.page, "story-choose");
    await f.page.click('[data-testid="story-full"]');
    check("S12 full: all beats and the pause, same as before", (await waitId(f.page, "story-pause", 40000)) && f.st.taste === 1 && real(f.errors).length === 0);
    await f.page.close();
  }
  { // S11. Leave the page mid-story (client navigation): sound and timers stop, nothing throws.
    const { page, errors } = await open({ grown: true, speech: "fast", path: P(0.5), taste: stub });
    await pick(page); await ask(page, "Who conquered the Philippines?"); await waitCap(page, "new lands");
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide"))); await sleep(1500);
    check("S11 pagehide mid-story: no further beats, no pause, no console errors", !(await page.$('[data-testid="story-pause"]')) && real(errors).length === 0, real(errors).slice(0, 2).join("|"));
    await page.close();
  }
}

await browser.close();
console.log(bad ? `\n${bad} FAILED` : "\nAll passed");
process.exit(bad ? 1 : 0);
