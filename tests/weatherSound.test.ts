import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A tiny fake Web Audio: counts the sources that were started and stopped, so we can see what is playing. */
class Src { buffer: unknown; loop = false; onended: (() => void) | null = null; started = false; stopped = false; connect() {} start() { this.started = true; } stop() { this.stopped = true; } }
const gainNode = () => ({ gain: { value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} });
let sources: Src[] = [];
class Ctx {
  currentTime = 0; state = "running"; destination = {};
  resume() { return Promise.resolve(); }
  createBufferSource() { const s = new Src(); sources.push(s); return s; }
  createGain() { return gainNode(); }
  decodeAudioData() { return Promise.resolve({ duration: 1 }); }
}
const live = () => sources.filter((s) => s.started && !s.stopped).length;
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); };

let fetchOk = true;
let fetches = 0;
beforeEach(() => {
  sources = []; fetchOk = true; fetches = 0;
  vi.resetModules();
  (globalThis as unknown as { window: unknown }).window = { AudioContext: Ctx };
  (globalThis as unknown as { fetch: unknown }).fetch = vi.fn(async () => { fetches++; return fetchOk ? { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) } : { ok: false, status: 404 }; });
});
afterEach(() => { delete (globalThis as { window?: unknown }).window; });

describe("weather sound engine", () => {
  it("keeps one bed when the kind changes fast (rain, storm, rain) and none after clear", async () => {
    const { setWeatherSound } = await import("@/lib/weather/sound");
    setWeatherSound("rain"); setWeatherSound("storm"); setWeatherSound("rain");
    await flush();
    expect(live()).toBe(1);
    setWeatherSound(null);
    await flush();
    expect(live()).toBe(0);
  });
  it("storm and rain share one bed, so rain to storm does not restart it", async () => {
    const { setWeatherSound } = await import("@/lib/weather/sound");
    setWeatherSound("rain"); await flush();
    const first = sources.length;
    setWeatherSound("storm"); await flush();
    expect(sources.length).toBe(first);
    expect(live()).toBe(1);
  });
  it("plays no thunder when the weather is not a storm, and stops queued thunder when it ends", async () => {
    const { setWeatherSound, playThunder } = await import("@/lib/weather/sound");
    playThunder(0.5); await flush();
    expect(sources.length).toBe(0); // no weather at all
    setWeatherSound("rain"); await flush();
    playThunder(0.5); await flush();
    expect(live()).toBe(1); // only the bed
    setWeatherSound("storm"); await flush();
    playThunder(0.5); await flush();
    expect(live()).toBe(2); // bed + one clap
    setWeatherSound(null); await flush();
    expect(live()).toBe(0); // the clap is stopped too
  });
  it("a failed file load is not cached for the session", async () => {
    const { setWeatherSound } = await import("@/lib/weather/sound");
    fetchOk = false;
    setWeatherSound("rain"); await flush();
    expect(live()).toBe(0);
    fetchOk = true;
    setWeatherSound(null); setWeatherSound("rain"); await flush();
    expect(live()).toBe(1);
    expect(fetches).toBeGreaterThanOrEqual(2);
  });
  it("is silent, not broken, when there is no audio at all", async () => {
    delete (globalThis as { window?: unknown }).window;
    (globalThis as unknown as { window: unknown }).window = {};
    const { setWeatherSound, playThunder } = await import("@/lib/weather/sound");
    expect(() => { setWeatherSound("storm"); playThunder(0.2); setWeatherSound(null); }).not.toThrow();
  });
});
