import { describe, expect, it } from "vitest";
import { SoundEngine, type ContextLike, type Deps } from "@/lib/sound/engine";
import { BEAT_MIX, DUCK_LEVEL, FINAL_BEAT, FINAL_BEAT_MAX_GAIN, MUSIC_VOLUME, SFX_VOLUME, STORAGE_KEY } from "@/lib/sound/config";

/** A fake AudioContext: records what the engine builds and does, so the state machine is tested with no browser. */
class FakeParam { value = 0; ramps: [number, number][] = []; cancelScheduledValues() {} setValueAtTime(v: number) { this.value = v; } linearRampToValueAtTime(v: number, t: number) { this.ramps.push([v, t]); this.value = v; } }
class FakeGain { gain = new FakeParam(); connected: unknown = null; connect(n: unknown) { this.connected = n; } disconnect() { this.connected = null; } }
class FakeSource { buffer: unknown = null; loop = false; started = 0; stopped = 0; onended: (() => void) | null = null; connect() {} start() { this.started++; } stop() { this.stopped++; } disconnect() {} }
class FakeCtx implements ContextLike {
  currentTime = 0; state = "suspended"; destination = {}; gains: FakeGain[] = []; sources: FakeSource[] = []; resumes = 0; suspends = 0;
  createGain() { const g = new FakeGain(); this.gains.push(g); return g as never; }
  createBufferSource() { const s = new FakeSource(); this.sources.push(s); return s as never; }
  decodeAudioData(d: ArrayBuffer) { return Promise.resolve({ decoded: d.byteLength }); }
  async resume() { this.resumes++; this.state = "running"; }
  async suspend() { this.suspends++; this.state = "suspended"; }
}
function make(opts: { stored?: string; saveData?: boolean; rm?: boolean; ogg?: boolean; ctx?: FakeCtx | null; fail?: (u: string) => boolean } = {}) {
  const ctx = opts.ctx === null ? null : opts.ctx ?? new FakeCtx();
  const store = new Map<string, string>(); if (opts.stored) store.set(STORAGE_KEY, opts.stored);
  const fetched: string[] = []; const timers: { fn: () => void; ms: number }[] = []; let now = 1000;
  const deps: Deps = {
    createContext: () => ctx,
    fetchBuffer: async (u) => { fetched.push(u); if (opts.fail?.(u)) throw new Error("404"); return new ArrayBuffer(8); },
    storage: { get: (k) => store.get(k) ?? null, set: (k, v) => { store.set(k, v); } },
    canPlayOgg: () => opts.ogg ?? true, reducedMotion: () => !!opts.rm, saveData: () => !!opts.saveData,
    schedule: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, now: () => now,
  };
  const eng = new SoundEngine(deps);
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  const run = async () => { while (timers.length) timers.shift()!.fn(); await flush(); };
  return { eng, ctx, store, fetched, timers, run, flush, tick: (ms: number) => { now += ms; } };
}

describe("sound engine: default and arming", () => {
  it("is ON by default, and does nothing (no context, no fetch) until a gesture", async () => {
    const t = make();
    t.eng.setBeat(1);
    await t.flush();
    const s = t.eng.getSnapshot();
    expect(s.enabled).toBe(true); expect(s.started).toBe(false); expect(s.ctxState).toBe("none");
    expect(t.fetched).toEqual([]); expect(s.requested).toEqual([]);
    expect(t.ctx!.gains).toHaveLength(0);
  });
  it("the first gesture starts it, fades in quietly, and fetches only the first beat's bed (ogg when it can play ogg)", async () => {
    const t = make();
    t.eng.setBeat(1);
    t.eng.gesture();
    await t.flush();
    const s = t.eng.getSnapshot();
    expect(s.started).toBe(true);
    expect(t.ctx!.resumes).toBeGreaterThan(0);
    expect(t.fetched).toEqual(["/assets/audio/landing/music-classroom.ogg"]);
    expect(s.targets["music-classroom"]).toBeCloseTo(MUSIC_VOLUME, 5);
    const master = t.ctx!.gains[0].gain;
    expect(master.ramps[0][0]).toBe(1); expect(master.ramps[0][1]).toBeGreaterThanOrEqual(0.5); // a ramp up over at least half a second, not a jump
    expect(t.ctx!.sources.filter((x) => x.loop && x.started)).toHaveLength(1); // a gapless buffer loop
    await t.run();
    expect(t.fetched.length).toBe(6); // the bed plus the five small effects, fetched after the start
  });
  it("uses mp3 when ogg is not playable (Safari)", async () => {
    const t = make({ ogg: false }); t.eng.setBeat(1); t.eng.gesture(); await t.flush();
    expect(t.fetched[0]).toBe("/assets/audio/landing/music-classroom.mp3");
  });
  it("a gesture on the sound button itself does not start audio (the button decides)", async () => {
    const t = make(); t.eng.setBeat(1); t.eng.gesture(true); await t.flush();
    expect(t.eng.getSnapshot().started).toBe(false);
  });
  it("a browser with no Web Audio is handled: no throw, flagged unsupported", () => {
    const t = make({ ctx: null }); t.eng.gesture();
    expect(t.eng.getSnapshot().unsupported).toBe(true); expect(() => t.eng.play("sfx-pop")).not.toThrow();
  });
  it("Save-Data starts it off (a stated exception); a saved choice wins over both defaults", () => {
    expect(make({ saveData: true }).eng.getSnapshot().enabled).toBe(false);
    expect(make({ saveData: true, stored: "on" }).eng.getSnapshot().enabled).toBe(true);
    expect(make({ stored: "off" }).eng.getSnapshot().enabled).toBe(false);
  });
});

function listeners(t: ReturnType<typeof make>) {
  const L = new Map<string, Set<(e: Event) => void>>();
  const mk = () => ({ addEventListener: (n: string, f: (e: Event) => void) => { (L.get(n) ?? L.set(n, new Set()).get(n)!).add(f); }, removeEventListener: (n: string, f: (e: Event) => void) => { L.get(n)?.delete(f); } });
  const doc = Object.assign(mk(), { visibilityState: "visible" as DocumentVisibilityState });
  t.eng.attach(Object.assign(mk(), { document: doc }) as never);
  return { L, fire: (n: string, e: unknown) => L.get(n)?.forEach((f) => f(e as Event)) };
}

describe("sound engine: arming rules and retry", () => {
  it("a resume that is refused once is retried by the next gesture (started is not final)", async () => {
    class RejectOnce extends FakeCtx { async resume() { this.resumes++; if (this.resumes === 1) throw new Error("not allowed"); this.state = "running"; } }
    const ctx = new RejectOnce(); const t = make({ ctx }); t.eng.setBeat(1);
    t.eng.gesture(); await t.flush();
    expect(t.eng.getSnapshot().started).toBe(true); expect(ctx.state).toBe("suspended");
    t.eng.gesture(); await t.flush();
    expect(ctx.resumes).toBe(2); expect(ctx.state).toBe("running"); expect(t.eng.getSnapshot().ctxState).toBe("running");
    t.eng.gesture(); await t.flush();
    expect(ctx.resumes).toBe(2); // running: a gesture does not resume again
  });
  it("Tab and other keys never arm it; Enter, Space, click and pointerup do; touchend is not listened to", async () => {
    const t = make(); t.eng.setBeat(1);
    const { L, fire } = listeners(t);
    expect(L.has("touchend")).toBe(false);
    for (const key of ["Tab", "a", "ArrowDown", "Escape", "Shift"]) { fire("keydown", { type: "keydown", key, target: null }); await t.flush(); }
    expect(t.eng.getSnapshot().started).toBe(false); expect(t.fetched).toEqual([]);
    fire("keydown", { type: "keydown", key: "Enter", ctrlKey: true, target: null }); await t.flush();
    expect(t.eng.getSnapshot().started).toBe(false); // a shortcut is not an activation
    fire("keydown", { type: "keydown", key: " ", target: null }); await t.flush();
    expect(t.eng.getSnapshot().started).toBe(true);
    const t2 = make(); t2.eng.setBeat(1); const l2 = listeners(t2);
    l2.fire("keydown", { type: "keydown", key: "Enter", target: null }); await t2.flush();
    expect(t2.eng.getSnapshot().started).toBe(true);
  });
  it("no fetch while disabled: off after start stops bed fetches on a beat change; on again re-applies", async () => {
    const t = make(); t.eng.setBeat(1); t.eng.gesture(); await t.run();
    t.eng.setEnabled(false); await t.run();
    const before = t.fetched.length;
    t.eng.setBeat(2); await t.run();
    expect(t.fetched.length).toBe(before);
    expect(t.fetched.some((u) => /egypt|desert/.test(u))).toBe(false);
    t.eng.setEnabled(true); await t.run();
    expect(t.fetched.some((u) => /egypt/.test(u))).toBe(true);
  });
  it("no fetch while disabled: Save-Data (off) never fetches, even after a gesture and beat changes", async () => {
    const t = make({ saveData: true }); t.eng.setBeat(1); t.eng.gesture(); t.eng.setBeat(2); await t.run();
    expect(t.fetched).toEqual([]); expect(t.eng.getSnapshot().started).toBe(false);
  });
  it("decoded beds far from the current beat are released (the current and neighbouring beats keep theirs)", async () => {
    const t = make(); t.eng.setBeat(1); t.eng.gesture(); await t.run();
    for (const b of [2, 3, 4, 5]) { t.eng.setBeat(b); await t.run(); }
    t.eng.setBeat(1); await t.run();
    expect(t.fetched.filter((u) => /music-classroom/.test(u)).length).toBeGreaterThan(1); // it had been released, so it came again
  });
});

describe("sound engine: the button, the beats, ducking, hidden tabs", () => {
  it("toggle persists the choice, silences, and a later on restarts; blocked storage does not break it", async () => {
    const t = make(); t.eng.setBeat(1); t.eng.gesture(); await t.flush();
    t.eng.toggle();
    expect(t.store.get(STORAGE_KEY)).toBe("off"); expect(t.eng.getSnapshot().enabled).toBe(false); expect(t.eng.getSnapshot().master).toBe(0);
    await t.run(); expect(t.ctx!.suspends).toBeGreaterThan(0);
    t.eng.toggle();
    expect(t.store.get(STORAGE_KEY)).toBe("on"); expect(t.eng.getSnapshot().master).toBe(1);
    const blocked = new SoundEngine({ ...({} as Deps), createContext: () => new FakeCtx(), fetchBuffer: async () => new ArrayBuffer(8), storage: { get: () => { throw new Error("blocked"); }, set: () => { throw new Error("blocked"); } }, canPlayOgg: () => true, reducedMotion: () => false, saveData: () => false, schedule: () => 0, now: () => 0 });
    expect(blocked.getSnapshot().enabled).toBe(true);
    expect(() => blocked.setEnabled(false)).not.toThrow(); expect(blocked.getSnapshot().enabled).toBe(false);
  });
  it("turning sound on from the button is itself a gesture: it starts a never-started engine", async () => {
    const t = make({ stored: "off" }); t.eng.setBeat(2);
    t.eng.toggle(); await t.flush();
    expect(t.eng.getSnapshot().started).toBe(true);
    expect(t.fetched).toEqual(expect.arrayContaining(["/assets/audio/landing/music-egypt.ogg", "/assets/audio/landing/amb-desert-wind-a.ogg"]));
  });
  it("each beat has its own bed, fetched lazily (a beat never visited is never fetched); the final beat's target gain is the quiet value", async () => {
    const t = make(); t.eng.setBeat(1); t.eng.gesture(); await t.flush(); await t.run();
    expect(t.fetched.some((u) => /music-egypt|music-night|nile/.test(u))).toBe(false);
    for (let b = 2; b <= FINAL_BEAT; b++) {
      t.eng.setBeat(b); await t.flush();
      const s = t.eng.getSnapshot();
      for (const [id, share] of Object.entries(BEAT_MIX[b])) expect(s.targets[id as keyof typeof s.targets]).toBeCloseTo(MUSIC_VOLUME * (share as number), 2);
    }
    const s = t.eng.getSnapshot();
    expect(s.beat).toBe(FINAL_BEAT);
    expect(s.targets["amb-nile-night"]).toBeGreaterThan(0);
    expect(s.targets["amb-nile-night"]).toBeLessThanOrEqual(FINAL_BEAT_MAX_GAIN);
    for (const id of ["music-classroom", "music-egypt", "music-night", "amb-desert-wind"] as const) expect(s.targets[id]).toBe(0); // everything else died down
  });
  it("a scene change plays a whoosh then a chime (rate limited); the first beat does not", async () => {
    const t = make(); t.eng.setBeat(1); t.eng.gesture(); await t.flush(); await t.run();
    const before = t.ctx!.sources.length;
    t.eng.setBeat(2); await t.flush();
    expect(t.ctx!.sources.length).toBeGreaterThan(before); // the whoosh (the buffer was fetched after the start)
    t.eng.setBeat(3); // inside the rate limit window: no second whoosh
    const n = t.ctx!.sources.filter((x) => !x.loop).length;
    t.eng.setBeat(4);
    expect(t.ctx!.sources.filter((x) => !x.loop).length).toBe(n);
  });
  it("ducks to 20% while the tutor speaks and restores after", async () => {
    const t = make(); t.eng.setBeat(1); t.eng.gesture(); await t.flush();
    expect(t.eng.getSnapshot().master).toBe(1);
    t.eng.setDucked(true); expect(t.eng.getSnapshot().master).toBe(DUCK_LEVEL); expect(DUCK_LEVEL).toBeCloseTo(0.2, 5);
    t.eng.setDucked(false); expect(t.eng.getSnapshot().master).toBe(1);
    t.eng.toggle(); t.eng.setDucked(true); expect(t.eng.getSnapshot().master).toBe(0); // muted stays muted
  });
  it("a hidden tab suspends the context; coming back resumes it (unless the visitor turned sound off)", async () => {
    const t = make(); t.eng.setBeat(1); t.eng.gesture(); await t.flush();
    const r = t.ctx!.resumes;
    t.eng.setHidden(true); await t.flush();
    expect(t.ctx!.suspends).toBe(1); expect(t.ctx!.state).toBe("suspended"); expect(t.eng.getSnapshot().hidden).toBe(true);
    t.eng.setHidden(false); await t.flush();
    expect(t.ctx!.resumes).toBe(r + 1); expect(t.ctx!.state).toBe("running");
    t.eng.toggle(); t.eng.setHidden(true); t.eng.setHidden(false); await t.run();
    expect(t.ctx!.state).toBe("suspended");
  });
  it("attach(): a click starts it, scrolling does not, a modifier key does not, a hidden page suspends, and detach removes every listener", async () => {
    const t = make(); t.eng.setBeat(1);
    const L = new Map<string, Set<(e: Event) => void>>();
    const mk = () => ({ addEventListener: (n: string, f: (e: Event) => void) => { (L.get(n) ?? L.set(n, new Set()).get(n)!).add(f); }, removeEventListener: (n: string, f: (e: Event) => void) => { L.get(n)?.delete(f); } });
    const doc = Object.assign(mk(), { visibilityState: "visible" as DocumentVisibilityState });
    const win = Object.assign(mk(), { document: doc }) as never;
    const detach = t.eng.attach(win);
    const fire = (n: string, e: unknown) => L.get(n)?.forEach((f) => f(e as Event));
    expect(L.has("scroll") || L.has("wheel")).toBe(false); // scrolling is never a trigger
    fire("keydown", { type: "keydown", key: "Shift", target: null }); await t.flush();
    expect(t.eng.getSnapshot().started).toBe(false);
    fire("pointerup", { type: "pointerup", target: { closest: (s: string) => (s === "[data-sound-toggle]" ? {} : null) } }); await t.flush();
    expect(t.eng.getSnapshot().started).toBe(false);
    fire("click", { type: "click", target: { closest: () => null } }); await t.flush();
    expect(t.eng.getSnapshot().started).toBe(true);
    doc.visibilityState = "hidden"; fire("visibilitychange", {}); await t.flush();
    expect(t.eng.getSnapshot().hidden).toBe(true);
    detach();
    expect([...L.values()].every((s) => s.size === 0)).toBe(true);
  });
  it("reduced motion: sound stays on but the whoosh and the cursor sparkle stay silent; pop and tap still play", async () => {
    const t = make({ rm: true }); t.eng.setBeat(1); t.eng.gesture(); await t.flush(); await t.run();
    const n = () => t.ctx!.sources.filter((x) => !x.loop).length;
    expect(t.eng.getSnapshot().enabled).toBe(true);
    t.eng.play("sfx-whoosh"); t.eng.play("sfx-sparkle"); expect(n()).toBe(0);
    t.eng.play("sfx-pop"); expect(n()).toBe(1);
    t.tick(1000); t.eng.play("sfx-tap"); expect(n()).toBe(2);
  });
  it("effects are rate limited per id and no-ops before the engine runs or while muted", async () => {
    const t = make(); t.eng.play("sfx-pop"); expect(t.fetched).toEqual([]);
    t.eng.setBeat(1); t.eng.gesture(); await t.flush(); await t.run();
    const n = () => t.ctx!.sources.filter((x) => !x.loop).length;
    t.eng.play("sfx-pop"); t.eng.play("sfx-pop"); expect(n()).toBe(1);
    t.tick(200); t.eng.play("sfx-pop"); expect(n()).toBe(2);
    t.eng.toggle(); t.tick(5000); t.eng.play("sfx-tap"); expect(n()).toBe(2);
  });
  it("a slow file that arrives after the visitor moved on does not start (stale guard)", async () => {
    const t = make();
    t.eng.setBeat(2); t.eng.gesture();
    t.eng.setBeat(5); // before any decode finished
    await t.flush(); await t.run();
    const s = t.eng.getSnapshot();
    expect(s.targets["music-egypt"]).toBe(0);
    const started = t.ctx!.sources.filter((x) => x.loop && x.started);
    expect(started).toHaveLength(1); // only the Nile at night
    expect(SFX_VOLUME).toBeGreaterThan(MUSIC_VOLUME);
  });
});

describe("warm-up: the files are downloaded before the first tap, nothing plays before it (founder, 5 Dec 2026)", () => {
  it("warm fetches bytes without making an audio context; the first gesture then decodes them without a second download", async () => {
    const t = make();
    t.eng.warm(["music-classroom", "sfx-pop"]);
    expect(t.fetched).toHaveLength(2); expect(t.fetched[0]).toBe("/assets/audio/landing/music-classroom.ogg"); expect(t.fetched[1]).toMatch(/sfx-pop/);
    expect(t.eng.getSnapshot().started).toBe(false); expect(t.eng.getSnapshot().ctxState).toBe("none"); // no context, no sound
    t.eng.warm(["music-classroom"]); expect(t.fetched.length).toBe(2); // asked once
    t.eng.setBeat(1); t.eng.gesture(); await t.flush();
    expect(t.fetched.filter((u) => /music-classroom/.test(u))).toHaveLength(1); // the warm bytes were used
    expect(t.eng.getSnapshot().started).toBe(true);
  });
  it("no warm-up with Save-Data or with sound switched off", () => {
    const a = make({ saveData: true }); a.eng.warm(["music-classroom"]); expect(a.fetched).toEqual([]);
    const b = make({ stored: "off" }); b.eng.warm(["music-classroom"]); expect(b.fetched).toEqual([]);
  });
});

describe("sound engine: recorded tutor lines", () => {
  const started = async (o: Parameters<typeof make>[0] = {}) => { const t = make(o); t.eng.setBeat(1); t.eng.gesture(); await t.flush(); await t.run(); t.fetched.length = 0; return t; };
  it("does nothing before the first tap, with sound off, or while the tab is hidden", async () => {
    const a = make(); a.eng.speak("leo-egypt-line"); await a.run();
    expect(a.fetched).toEqual([]); expect(a.eng.getSnapshot().voice).toBeNull();
    const b = await started({ stored: "off" }); b.eng.speak("leo-egypt-line"); await b.run();
    expect(b.fetched).toEqual([]);
    const c = await started(); c.eng.setHidden(true); c.eng.speak("leo-egypt-line"); await c.run();
    expect(c.fetched).toEqual([]);
  });
  it("a line the page wanted before the first tap is spoken by that tap, unless the scene changed first", async () => {
    const a = make(); a.eng.setBeat(2); a.eng.speak("leo-egypt-line"); a.eng.gesture(); await a.flush(); await a.run();
    expect(a.eng.getSnapshot().voice).toBe("leo-egypt-line");
    const b = make(); b.eng.setBeat(2); b.eng.speak("leo-egypt-line"); b.eng.setBeat(3); b.eng.gesture(); await b.flush(); await b.run();
    expect(b.eng.getSnapshot().voice).toBeNull();
    const c = make({ stored: "off" }); c.eng.setBeat(2); c.eng.speak("leo-egypt-line"); await c.run();
    expect(c.fetched).toEqual([]); // sound off: nothing, even though a line is waiting
  });
  it("waits a moment, fetches the clip once, plays it straight to the output (not through the master) and ducks the music while it speaks", async () => {
    const t = await started();
    const gainsBefore = t.ctx!.gains.length;
    t.eng.speak("leo-egypt-line");
    expect(t.fetched).toEqual([]); // settling: nothing yet
    await t.run();
    expect(t.fetched).toEqual(["/assets/audio/landing/voice/leo-egypt-line.ogg"]);
    const s = t.eng.getSnapshot();
    expect(s.voice).toBe("leo-egypt-line");
    expect(s.master).toBeCloseTo(DUCK_LEVEL, 5);
    const g = t.ctx!.gains[gainsBefore];
    expect(g.connected).toBe(t.ctx!.destination);
    expect(g.gain.value).toBeCloseTo(0.9, 5);
    const src = t.ctx!.sources.at(-1)!; expect(src.started).toBe(1); expect(src.loop).toBe(false);
    src.onended!(); await t.flush();
    expect(t.eng.getSnapshot().voice).toBeNull();
    expect(t.eng.getSnapshot().master).toBe(1); // the music comes back
  });
  it("uses mp3 when ogg cannot play, and the live tutor's ducking is separate (it stays ducked after a clip ends)", async () => {
    const t = await started({ ogg: false });
    t.eng.setDucked(true);
    t.eng.speak("mia-market-line"); await t.run();
    expect(t.fetched).toEqual(["/assets/audio/landing/voice/mia-market-line.mp3"]);
    t.ctx!.sources.at(-1)!.onended!(); await t.flush();
    expect(t.eng.getSnapshot().master).toBeCloseTo(DUCK_LEVEL, 5);
  });
  it("one voice at a time: a new line cuts the old one off, and a line replaced while settling never plays", async () => {
    const t = await started();
    t.eng.speak("leo-phase-full-moon"); t.eng.speak("leo-phase-new-moon"); await t.run();
    expect(t.fetched).toEqual(["/assets/audio/landing/voice/leo-phase-new-moon.ogg"]);
    const first = t.ctx!.sources.at(-1)!;
    t.eng.speak("leo-phase-last-quarter"); await t.run();
    expect(t.eng.getSnapshot().voice).toBe("leo-phase-last-quarter");
    await t.run(); expect(first.stopped).toBeGreaterThan(0);
  });
  it("a deliberate tap (opening a note) speaks again even right after the last time (review, 6 Dec 2026)", async () => {
    const t = await started();
    t.eng.speak("leo-egypt-note", true); await t.run(); t.eng.stopVoice(); await t.flush();
    const n = t.ctx!.sources.length;
    t.tick(1500); t.eng.speak("leo-egypt-note", true); await t.run();
    expect(t.ctx!.sources.length).toBe(n + 1);
    expect(t.eng.getSnapshot().voice).toBe("leo-egypt-note");
  });
  it("a stopped or switched-off line never plays later on the first tap (pending line is forgotten)", async () => {
    const a = make(); a.eng.setBeat(2); a.eng.speak("leo-egypt-note", true); a.eng.stopVoice(); a.eng.gesture(); await a.flush(); await a.run();
    expect(a.eng.getSnapshot().voice).toBeNull();
    const b = make({ stored: "off" }); b.eng.setBeat(2); b.eng.speak("leo-egypt-note", true); b.eng.setEnabled(true); await b.flush(); await b.run();
    expect(b.eng.getSnapshot().voice).toBeNull();
  });
  it("the same line twice within seconds stays quiet (a scroll hovering on a boundary), and plays again later", async () => {
    const t = await started();
    t.eng.speak("leo-egypt-say2"); await t.run(); t.ctx!.sources.at(-1)!.onended!(); await t.flush();
    const n = t.ctx!.sources.length;
    t.tick(2000); t.eng.speak("leo-egypt-say2"); await t.run();
    expect(t.ctx!.sources.length).toBe(n);
    t.tick(9000); t.eng.speak("leo-egypt-say2"); await t.run();
    expect(t.ctx!.sources.length).toBe(n + 1);
  });
  it("turning sound off, or hiding the tab, stops the line and brings the music back up", async () => {
    const t = await started();
    t.eng.speak("leo-space-line"); await t.run();
    const src = t.ctx!.sources.at(-1)!;
    t.eng.setEnabled(false); await t.run();
    expect(t.eng.getSnapshot().voice).toBeNull(); expect(src.stopped).toBeGreaterThan(0);
    const u = await started();
    u.eng.speak("leo-space-line"); await u.run();
    u.eng.setHidden(true); await u.run();
    expect(u.eng.getSnapshot().voice).toBeNull();
  });
  it("a clip that fails to load is silence, not an error, and the next line still works", async () => {
    const t = await started({ fail: (u) => u.includes("leo-egypt-line") });
    t.eng.speak("leo-egypt-line"); await t.run();
    expect(t.eng.getSnapshot().voice).toBeNull(); expect(t.eng.getSnapshot().master).toBe(1);
    t.eng.speak("leo-egypt-say2"); await t.run();
    expect(t.eng.getSnapshot().voice).toBe("leo-egypt-say2");
  });
  it("warmVoice fetches the bytes without a context and never plays; Save-Data and sound-off skip it", async () => {
    const t = make(); t.eng.warmVoice(["leo-egypt-line", "mia-story-say"]); await t.flush();
    expect(t.fetched).toEqual(["/assets/audio/landing/voice/leo-egypt-line.ogg", "/assets/audio/landing/voice/mia-story-say.ogg"]);
    expect(t.ctx!.gains).toHaveLength(0);
    const sd = make({ saveData: true }); sd.eng.warmVoice(["leo-egypt-line"]); await sd.flush(); expect(sd.fetched).toEqual([]);
    const off = make({ stored: "off" }); off.eng.warmVoice(["leo-egypt-line"]); await off.flush(); expect(off.fetched).toEqual([]);
  });
  it("begin(): the sound button pressed before anything played starts the engine and keeps sound on", () => {
    const t = make();
    expect(t.eng.getSnapshot().started).toBe(false);
    t.eng.begin();
    const s = t.eng.getSnapshot();
    expect(s.started).toBe(true); expect(s.enabled).toBe(true);
  });
});
