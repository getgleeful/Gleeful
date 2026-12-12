import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";

/** Founder, 12 Dec 2026: a "repeat it again" button that replays what the tutor said, and a mouth that follows the real voice. */
function fakeAudio(opts: { analyser?: boolean; wave?: number } = {}) {
  const sources: { onended: (() => void) | null; start: () => void; stop: () => void; connect: (n: unknown) => void; buffer: unknown; to?: unknown }[] = [];
  const analyser = { fftSize: 0, smoothingTimeConstant: 0, connect() {}, getByteTimeDomainData(a: Uint8Array) { for (let i = 0; i < a.length; i++) a[i] = 128 + Math.round((opts.wave ?? 0) * 127 * (i % 2 ? 1 : -1)); } };
  class Ctx {
    state = "running"; currentTime = 0; destination = { name: "speaker" };
    resume() { return Promise.resolve(); }
    createBuffer(_c: number, n: number, r: number) { return { duration: n / r, copyToChannel() {} }; }
    createBufferSource() { const s = { onended: null as (() => void) | null, start() {}, stop() {}, connect(n: unknown) { s.to = n; }, buffer: null as unknown, to: undefined as unknown }; sources.push(s); return s; }
    createAnalyser = opts.analyser === false ? undefined : () => analyser;
  }
  return { Ctx, sources, analyser };
}
const pcm = () => new Response(new Uint8Array([1, 0, 2, 0, 3, 0, 4, 0]), { status: 200, headers: { "x-sample-rate": "24000" } });
async function finish(sources: { onended: (() => void) | null }[], n: number) { await vi.waitFor(() => expect(sources.length).toBe(n)); await new Promise((r) => setTimeout(r, 5)); sources[n - 1].onended?.(); }

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("say it again: the same audio, no new request", () => {
  it("a line heard once is replayed from memory; a different line or tutor is fetched", async () => {
    const a = fakeAudio();
    const fetchMock = vi.fn(async () => pcm());
    vi.stubGlobal("window", { AudioContext: a.Ctx });
    vi.stubGlobal("fetch", fetchMock);
    const { speakEleven, wasHeard } = await import("@/lib/voice/elevenPlayer");
    const first = speakEleven("Snow starts in a cloud.", "leo", "code");
    await finish(a.sources, 1);
    expect((await first.done).result).toBe("ended");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(wasHeard("Snow starts in a cloud.", "leo")).toBe(true);

    let firstSound: number | null = null;
    const again = speakEleven("Snow starts in a cloud.", "leo", "code", (ms) => { firstSound = ms; });
    await finish(a.sources, 2);
    expect((await again.done).result).toBe("ended");
    expect(fetchMock).toHaveBeenCalledTimes(1); // nothing new was asked for or spent
    expect(firstSound).not.toBeNull();

    const other = speakEleven("Snow starts in a cloud.", "mia", "code");
    await finish(a.sources, 3);
    await other.done;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("a refused or failed line is never kept; a replay can be stopped", async () => {
    const a = fakeAudio();
    vi.stubGlobal("window", { AudioContext: a.Ctx });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 429 })));
    const { speakEleven, wasHeard } = await import("@/lib/voice/elevenPlayer");
    expect((await speakEleven("Hello there.", "leo", "code").done).result).toBe("refused");
    expect(wasHeard("Hello there.", "leo")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => pcm()));
    const p = speakEleven("Hello there.", "leo", "code"); await finish(a.sources, 1); await p.done;
    const again = speakEleven("Hello there.", "leo", "code");
    await vi.waitFor(() => expect(a.sources.length).toBe(2));
    again.stop();
    expect((await again.done).result).toBe("stopped");
  });
  it("only a few lines are kept", async () => {
    const a = fakeAudio();
    vi.stubGlobal("window", { AudioContext: a.Ctx });
    vi.stubGlobal("fetch", vi.fn(async () => pcm()));
    const { speakEleven, wasHeard } = await import("@/lib/voice/elevenPlayer");
    for (let i = 0; i < 12; i++) { const p = speakEleven(`Line ${i}.`, "leo", "code"); await finish(a.sources, i + 1); await p.done; }
    expect(wasHeard("Line 0.", "leo")).toBe(false);
    expect(wasHeard("Line 11.", "leo")).toBe(true);
  });
});

describe("the mouth follows the real voice (loudness, not lip shapes)", () => {
  it("sound goes through one analyser; the level is its loudness; silence reads as zero", async () => {
    const a = fakeAudio({ wave: 0.5 });
    vi.stubGlobal("window", { AudioContext: a.Ctx });
    vi.stubGlobal("fetch", vi.fn(async () => pcm()));
    const { speakEleven, voiceLevel } = await import("@/lib/voice/elevenPlayer");
    expect(voiceLevel()).toBeNull(); // nothing played yet: unknown, not zero
    const p = speakEleven("Hi.", "leo", "code");
    await vi.waitFor(() => expect(a.sources.length).toBe(1));
    expect(a.sources[0].to).toBe(a.analyser);
    expect(voiceLevel()!).toBeGreaterThan(0.4);
    p.stop();
  });
  it("a browser with no analyser still plays, and reports no level", async () => {
    const a = fakeAudio({ analyser: false });
    vi.stubGlobal("window", { AudioContext: a.Ctx });
    vi.stubGlobal("fetch", vi.fn(async () => pcm()));
    const { speakEleven, voiceLevel } = await import("@/lib/voice/elevenPlayer");
    const p = speakEleven("Hi.", "leo", "code");
    await vi.waitFor(() => expect(a.sources.length).toBe(1));
    expect((a.sources[0].to as { name?: string }).name).toBe("speaker");
    expect(voiceLevel()).toBeNull();
    p.stop();
  });
  it("it is still not called lip sync anywhere a parent or child can read", () => {
    const hud = fs.readFileSync("src/components/Hud.tsx", "utf8");
    expect(hud).not.toMatch(/lip.?sync/i);
    expect(fs.readFileSync("src/lib/teacher/glbAnimator.ts", "utf8")).toMatch(/never claim lip sync/);
  });
});

describe("the Again button", () => {
  it("is in the dock, only when the tutor is quiet and has said something", () => {
    const hud = fs.readFileSync("src/components/Hud.tsx", "utf8");
    expect(hud).toMatch(/!busy && conv\.state === "idle" && session\.canRepeat\(\)/);
    expect(hud).toMatch(/data-testid="repeat"/);
    const ctl = fs.readFileSync("src/lib/session/controller.ts", "utf8");
    expect(ctl).toMatch(/repeat\(\) \{\s+if \(!this\.provider\?\.repeatLast \|\| this\.s\.status !== "connected" \|\| this\.s\.conv\.state !== "idle" \|\| this\.s\.transit/);
  });
});

describe("Again never talks over, throws away or doubles anything (review, 12 Dec 2026)", () => {
  it("the provider refuses while a reply is on its way, and a repeat is caption-only", () => {
    const prov = fs.readFileSync("src/lib/voice/scriptedProvider.ts", "utf8");
    expect(prov).toMatch(/repeatLast\(\): boolean \{[^}]*if \(this\.run\) return false;/);
    expect(prov).toMatch(/onAssistantTranscript\(run\.id, seg\.say, true, run\.again\)/);
    expect(prov).toMatch(/forgetHeard\(\);/);
    const ctl = fs.readFileSync("src/lib/session/controller.ts", "utf8");
    expect(ctl).toMatch(/if \(!again\) this\.line\("teacher"/);
    expect(ctl).toMatch(/this\.listenRequested \|\| this\.s\.listening\) return;/);
  });
});
