import { afterEach, describe, expect, it, vi } from "vitest";
import type { VoiceEvents } from "@/lib/voice/provider";
import type { Brain } from "@/lib/brain/types";

/**
 * Simulation (Kiko, 10 Dec 2026: "run a simulation and make sure no voice switches"). A fake tutor voice that succeeds, fails
 * (refusal or network) or stalls on chosen lines; a spy on the computer's voice. Over long lessons, every line must be shown, and the
 * voice the child hears must never change within one visit.
 */
type Outcome = "ok" | "fail" | "stall" | "partial";
let plan: Outcome[] = [];
let calls = 0;
let hardOff = false;
const heard: string[] = []; // "tutor" or "computer", one entry per line that made sound

async function setup() {
  vi.resetModules();
  plan = []; calls = 0; hardOff = false; heard.length = 0;
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  class Utt { onstart?: () => void; onend?: () => void; onerror?: () => void; onboundary?: () => void; constructor(public text: string) {} }
  vi.stubGlobal("SpeechSynthesisUtterance", Utt);
  vi.stubGlobal("window", { speechSynthesis: { speak: (u: Utt) => { heard.push("computer"); setTimeout(() => u.onstart?.(), 50); setTimeout(() => u.onend?.(), 400); }, cancel() {}, getVoices: () => [] }, addEventListener() {} });
  vi.doMock("@/lib/voice/speech", () => ({
    listenOnce: () => () => {}, recognitionAvailable: () => false, ttsAvailable: () => true,
    voiceFor: () => ({ voice: null, pitch: 1, rate: 1 }), loadVoices: async () => {},
  }));
  vi.doMock("@/lib/voice/elevenSpeak", () => ({
    elevenAvailable: () => (hardOff ? null : "code"),
    elevenHardOff: () => hardOff,
    speakElevenLine: (text: string, _t: string, _c: string, cb: { onFirstSound: () => void; onEnd: () => void; onFail: (s: boolean, r: string) => void }) => {
      const o = plan[calls++] ?? "ok";
      let stopped = false;
      if (o === "ok") setTimeout(() => { if (stopped) return; heard.push("tutor"); cb.onFirstSound(); setTimeout(() => !stopped && cb.onEnd(), 300); }, 200);
      if (o === "fail") setTimeout(() => !stopped && cb.onFail(false, text), 300);
      if (o === "partial") setTimeout(() => { if (stopped) return; heard.push("tutor"); cb.onFirstSound(); setTimeout(() => !stopped && cb.onFail(true, "the rest of the line."), 300); }, 200);
      // "stall": never answers
      return { stop: () => { stopped = true; } };
    },
  }));
  const { ScriptedProvider } = await import("@/lib/voice/scriptedProvider");
  const said: string[] = [];
  const ev: VoiceEvents = {
    onStatus() {}, onUserSpeechStart() {}, onUserSpeechStop() {}, onUserTranscript() {}, onResponseCreated() {},
    onAudioStart() {}, onAudioStop() {}, onResponseFailed() {}, onAssistantTranscript: (_i, d) => said.push(d), onToolCall() {}, onUsage() {}, onError() {},
  };
  let n = 0;
  const brain: Brain = { kind: "model", respond: () => ({ segments: [{ say: `Line ${++n} one.` }, { say: `Line ${n} two.` }] }) };
  const store = { startSession: async () => ({ version: 1, learnerId: "x", teacher: null, sessions: 1, attempts: [] }), recordAttempt: async () => {} } as never;
  const p = new ScriptedProvider(ev, { teacher: "leo", world: () => "classroom" }, brain, store);
  return { p, said };
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock("@/lib/voice/speech"); vi.doUnmock("@/lib/voice/elevenSpeak"); });

async function lesson(turns: number, outcomes: Outcome[]) {
  vi.useFakeTimers();
  const { p, said } = await setup();
  plan = outcomes;
  for (let t = 0; t < turns; t++) { p.sendText(`question ${t}`); await vi.advanceTimersByTimeAsync(60_000); }
  return { said };
}
const voices = () => [...new Set(heard)];

describe("one voice per visit", () => {
  for (const seed0 of [7, 11, 42, 99, 123, 2026]) it(`random failures, stalls and half-spoken lines after the tutor's voice worked (seed ${seed0}): never the computer voice, every line shown`, async () => {
    let seed = seed0;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const outcomes: Outcome[] = ["ok", ...Array.from({ length: 400 }, () => { const r = rnd(); return r < 0.15 ? "fail" : r < 0.22 ? "stall" : r < 0.27 ? "partial" : "ok"; })];
    const { said } = await lesson(40, outcomes);
    expect(said.length).toBe(80); // 40 turns x 2 lines, all shown
    expect(voices()).toEqual(["tutor"]);
  });
  it("every line failing after a good start: words on screen, still no other voice", async () => {
    const { said } = await lesson(10, ["ok", ...Array(200).fill("fail")]);
    expect(said.length).toBe(20);
    expect(voices()).toEqual(["tutor"]);
  });
  it("the tutor's voice switched off for the visit after a good start: words only, no computer voice", async () => {
    vi.useFakeTimers();
    const { p, said } = await setup();
    plan = ["ok", "ok"];
    p.sendText("q1"); await vi.advanceTimersByTimeAsync(60_000);
    hardOff = true;
    for (let t = 0; t < 5; t++) { p.sendText(`q${t}`); await vi.advanceTimersByTimeAsync(60_000); }
    expect(said.length).toBe(12);
    expect(voices()).toEqual(["tutor"]);
  });
  it("the tutor's voice never works: every line shown as words, and no computer voice at all", async () => {
    const { said } = await lesson(10, Array(200).fill("fail"));
    expect(said.length).toBe(20);
    expect(heard).toEqual([]);
  });
  it("a first line that fails once then works: the tutor's voice only", async () => {
    const { said } = await lesson(10, ["fail", "ok"]);
    expect(said.length).toBe(20);
    expect(voices()).toEqual(["tutor"]);
  });
});

describe("no computer voice anywhere a child or parent goes", () => {
  it("only the internal voice lab may call the browser's built-in voice", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const hits: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f) && /speechSynthesis\.speak\(|new SpeechSynthesisUtterance/.test(readFileSync(p, "utf8"))) hits.push(p); } };
    walk("src");
    expect(hits).toEqual([join("src", "app", "voice-lab", "page.tsx")]);
  });
});
