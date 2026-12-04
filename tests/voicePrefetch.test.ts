import { afterEach, describe, expect, it, vi } from "vitest";
import { StoryPlayer, type PlayerDeps } from "@/lib/story/sequencer";
import { parseStory } from "@/lib/story/validate";
import { enableVoicePerf, perfMark, perfMarks, resetPerfMarks } from "@/lib/telemetry/perfOverlay";

// Founder's phone test (1 Dec 2026): lag on Leo's voice. The next story beat's audio is fetched while the current one plays, and ?perf=1 shows timing marks.
// All of this is mechanics proven with fakes; no latency number is claimed here.

const STORY = parseStory([
  { visual: "title_card", card: "A", text: "Beat one is here." },
  { visual: "date_card", card: "1", text: "Beat two is here." },
  { visual: "place_card", card: "B", text: "Beat three is here." },
], { question: "Want more?", topic: "the story" }, { allowPause: true })!;

function rig(voice: boolean) {
  let now = 0, id = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const spoken: string[] = [], prefetched: string[] = [], dones: ((s: boolean) => void)[] = [];
  const deps: PlayerDeps = {
    speak: (t, done) => { if (!voice) return null; spoken.push(t); dones.push(done); return { stop() {} }; },
    prefetch: (t) => { prefetched.push(t); },
    onBeat() {}, onIntro() {}, onState() {},
    set: (fn, ms) => { const k = ++id; timers.set(k, { at: now + ms, fn }); return k; },
    clear: (h) => { timers.delete(h as number); },
  };
  const advance = (ms: number) => { const end = now + ms; for (;;) { const n = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!n) break; now = n[1].at; timers.delete(n[0]); n[1].fn(); } now = end; };
  return { p: new StoryPlayer(deps), advance, spoken, prefetched, dones };
}

describe("the next beat is prefetched while the current one is spoken", () => {
  it("full story: beat 2 during beat 1, beat 3 during beat 2, nothing during the last beat", () => {
    const r = rig(true);
    r.p.start(STORY, "Short answer.", 1);              // intro: beat 1 is fetched while the answer plays
    expect(r.prefetched).toEqual(["Beat one is here."]);
    r.dones[0](true); r.advance(700);                  // beat 1 speaks
    expect(r.spoken[1]).toBe("Beat one is here.");
    expect(r.prefetched).toEqual(["Beat one is here.", "Beat two is here."]);
    r.dones[1](true); r.advance(700);
    expect(r.prefetched).toEqual(["Beat one is here.", "Beat two is here.", "Beat three is here."]);
    r.dones[2](true); r.advance(700);                  // last beat: nothing after it to fetch
    expect(r.spoken[3]).toBe("Beat three is here.");
    expect(r.prefetched).toHaveLength(3);
  });
  it("the chooser: nothing is fetched for a beat the visitor has not chosen yet (characters are a daily pool)", () => {
    const r = rig(true);
    r.p.start(STORY, "Short answer.", 1, { choose: true });
    expect(r.prefetched).toEqual([]);
    r.p.pick(true);                                    // quick: one beat, so nothing to prefetch behind it
    expect(r.prefetched).toEqual([]);
  });
  it("no voice means no prefetch (muted, no grown-up step, browser voice only)", () => {
    const r = rig(false);
    r.p.start(STORY, "Short answer.", 1);
    r.advance(60_000);
    expect(r.prefetched).toEqual([]);
  });
});

describe("?perf=1 voice marks", () => {
  afterEach(() => { enableVoicePerf(false); resetPerfMarks(); });
  it("records nothing unless switched on; counts and ms only", () => {
    perfMark("reply to audio start", 120);
    expect(perfMarks()).toEqual([]);
    enableVoicePerf(true);
    perfMark("reply to audio start", 120.4);
    perfMark("bad", Number.NaN); perfMark("neg", -5);
    expect(perfMarks()).toEqual([["reply to audio start", 120]]);
  });
});

describe("prefetchEleven: fetched ahead, played on start()", () => {
  it("one request is made at prefetch time, none more at start; audio plays from the held bytes", async () => {
    const starts: number[] = [];
    class Ctx { state = "running"; currentTime = 0; destination = {}; resume() { return Promise.resolve(); } createBuffer(_c: number, n: number, r: number) { return { duration: n / r, copyToChannel() {} }; } createBufferSource() { const s: { onended: (() => void) | null; start: (t: number) => void; stop: () => void; connect: () => void; buffer: unknown } = { onended: null, start: (t) => { starts.push(t); setTimeout(() => s.onended?.(), 1); }, stop() {}, connect() {}, buffer: null }; return s; } }
    vi.stubGlobal("window", { AudioContext: Ctx });
    const f = vi.fn(async () => new Response(new Uint8Array([1, 0, 2, 0, 3, 0]), { status: 200, headers: { "x-sample-rate": "24000" } }));
    vi.stubGlobal("fetch", f);
    vi.resetModules();
    const { prefetchEleven } = await import("@/lib/voice/elevenPlayer");
    const pre = prefetchEleven("Beat two is here.", "leo", "landing");
    await new Promise((r) => setTimeout(r, 5));
    expect(f).toHaveBeenCalledTimes(1);
    let firstMs: number | null = null;
    const pb = pre.start((ms) => { firstMs = ms; });
    const res = await pb.done;
    expect(res.result).toBe("ended");
    expect(f).toHaveBeenCalledTimes(1);
    expect(starts).toHaveLength(1);
    expect(firstMs).not.toBeNull();
    vi.unstubAllGlobals();
  });
  it("a refusal is reported as refused, cancel() aborts, stop() before the audio settles", async () => {
    class Ctx { state = "running"; currentTime = 0; destination = {}; resume() { return Promise.resolve(); } createBuffer() { return { duration: 1, copyToChannel() {} }; } createBufferSource() { return { onended: null, start() {}, stop() {}, connect() {}, buffer: null }; } }
    vi.stubGlobal("window", { AudioContext: Ctx });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
    vi.resetModules();
    const { prefetchEleven } = await import("@/lib/voice/elevenPlayer");
    const res = await prefetchEleven("x", "mia", "landing").start().done;
    expect(res.result).toBe("refused");
    expect(res.status).toBe(429);
    const held = prefetchEleven("y", "mia", "landing");
    held.cancel();
    const stopped = held.start();
    stopped.stop();
    expect((await stopped.done).result).not.toBe("ended");
    vi.unstubAllGlobals();
  });
});

import { readFileSync } from "node:fs";
describe("prefetch is released on every way a story ends", () => {
  const src = readFileSync("src/components/landing/ClassroomHero.tsx", "utf8");
  it("hush() and endStory() (Not now / Escape) both cancel the held prefetch", () => {
    const body = (name: string) => src.slice(src.indexOf(`function ${name}(`), src.indexOf(`function ${name}(`) + 700);
    expect(body("endStory")).toContain("cancelPrefetch()");
    expect(src).toMatch(/cancelPrefetch\(\); \/\/ a held next beat/);
  });
});
