import {
  AUDIO_BASE, BEAT_MIX, CROSSFADE_S, DUCK_LEVEL, DUCK_S, FADE_IN_S, LOOP_IDS, MUSIC_VOLUME, RM_SILENT, SFX_GAP_MS, SFX_IDS, SFX_VOLUME,
  SOUNDS, STORAGE_KEY, VOICE_BASE, VOICE_CUT_S, VOICE_REPEAT_MS, VOICE_SETTLE_MS, VOICE_VOLUME, type SoundId,
} from "./config";

/**
 * The landing's sound engine (Web Audio API, no library). A small state machine, written so the tests can drive it with a fake AudioContext:
 *   - ON by default (the visitor's saved choice wins; Save-Data starts off). Browsers only allow audio after a click, tap or Enter/Space press
 *     (scrolling does not count), so the engine ARMS itself and starts at the first click / tap / key anywhere. Nothing is fetched before that.
 *   - Per beat: a bed (music, ambience) crossfades in, beds are fetched lazily the first time their beat comes; the last beat dies down to
 *     a very quiet river-at-night only. Effects are fetched after the engine has started and are rate limited.
 *   - The live tutor's voice ducks the master to DUCK_LEVEL and it comes back after. A hidden tab or a page hide suspends the context.
 *   - The field trip's recorded lines (`speak`, voice.ts): fixed clips of the speech-bubble words, played after the first tap through their own gain
 *     (so the music ducking never mutes them), one at a time (a new line cuts the old one off), settled for a moment so a flick through a scene is quiet,
 *     and silent whenever sound is off, the tab is hidden or the context is not running.
 *   - The choice is remembered (localStorage, in try/catch; in memory when storage is blocked).
 * Honesty: music, effects and fixed recordings. Nothing here is a live voice and nothing here listens.
 */
export interface ParamLike { value: number; cancelScheduledValues(t: number): unknown; setValueAtTime(v: number, t: number): unknown; linearRampToValueAtTime(v: number, t: number): unknown }
export interface GainLike { gain: ParamLike; connect(n: unknown): unknown; disconnect(): unknown }
export interface SourceLike { buffer: unknown; loop: boolean; connect(n: unknown): unknown; start(when?: number): unknown; stop(when?: number): unknown; disconnect(): unknown; onended: (() => void) | null }
export interface ContextLike {
  readonly currentTime: number; readonly state: string; readonly destination: unknown;
  createGain(): GainLike; createBufferSource(): SourceLike;
  decodeAudioData(data: ArrayBuffer, ok?: (b: unknown) => void, bad?: (e: unknown) => void): Promise<unknown> | void;
  resume(): Promise<void>; suspend(): Promise<void>;
}
export interface Deps {
  createContext: () => ContextLike | null;
  fetchBuffer: (url: string) => Promise<ArrayBuffer>;
  storage: { get(key: string): string | null; set(key: string, value: string): void };
  canPlayOgg: () => boolean;
  reducedMotion: () => boolean;
  saveData: () => boolean;
  schedule: (fn: () => void, ms: number) => unknown;
  now: () => number;
}

export interface Snapshot {
  enabled: boolean; started: boolean; hidden: boolean; ducked: boolean; unsupported: boolean;
  /** The stem of the recorded line that is playing right now (null: none). */
  voice: string | null;
  beat: number | null; master: number; ctxState: string;
  /** Target gain of every sound id right now (beds: music volume x the beat's share; effects: 0 until played). */
  targets: Record<SoundId, number>;
  /** Every URL this engine asked for, in order (the browser smoke compares it with the network log). */
  requested: string[];
}

type Layer = { gain: GainLike | null; src: SourceLike | null; target: number; token: number };
const blank = (): Record<SoundId, number> => Object.fromEntries([...LOOP_IDS, ...SFX_IDS].map((i) => [i, 0])) as Record<SoundId, number>;

export class SoundEngine {
  private enabled: boolean;
  private started = false;
  private unsupported = false;
  private hidden = false;
  private ducked = false;
  private beat: number | null = null;
  private ctx: ContextLike | null = null;
  private master: GainLike | null = null;
  private layers = new Map<SoundId, Layer>();
  private buffers = new Map<string, unknown>();
  private pending = new Map<string, Promise<unknown>>();
  private failed = new Set<string>();
  private lastPlay = new Map<SoundId, number>();
  private requested: string[] = [];
  private raw = new Map<string, Promise<ArrayBuffer>>();
  private listeners = new Set<() => void>();
  private snap: Snapshot;
  private suspendToken = 0;
  private voiceToken = 0;
  private voiceLast = new Map<string, number>();
  /** The line the page wanted spoken before the first tap (the newest one; a scene change forgets it): the tap that starts the engine speaks it. */
  private pendingStem: string | null = null;
  private voiceStem: string | null = null;
  private voiceSrc: SourceLike | null = null;
  private voiceGain: GainLike | null = null;

  constructor(private d: Deps) {
    let saved: string | null = null;
    try { saved = d.storage.get(STORAGE_KEY); } catch { /* storage blocked: stay in memory */ }
    this.enabled = saved === "on" ? true : saved === "off" ? false : !d.saveData();
    this.snap = this.build();
  }

  /* ---------- reading state ---------- */
  getSnapshot = (): Snapshot => this.snap;
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private build(): Snapshot {
    const targets = blank();
    for (const [id, l] of this.layers) targets[id] = l.target;
    return { enabled: this.enabled, started: this.started, hidden: this.hidden, ducked: this.ducked, unsupported: this.unsupported, voice: this.voiceStem, beat: this.beat,
      master: this.masterTarget(), ctxState: this.ctx?.state ?? "none", targets, requested: [...this.requested] };
  }
  private emit() { this.snap = this.build(); this.listeners.forEach((f) => f()); }
  private masterTarget() { return this.enabled ? (this.ducked || this.voiceStem !== null ? DUCK_LEVEL : 1) : 0; }

  /* ---------- the visitor's choices ---------- */
  /** An activation happened anywhere (click, tap, Enter or Space: the browser now allows audio). `onToggle`: it was the sound button itself, which decides on its own.
   *  Once started, every later activation retries a context that is still not running (a blocked first resume must not be final). */
  gesture(onToggle = false) {
    if (this.unsupported || onToggle || !this.enabled) return;
    if (!this.started) { this.start(); return; }
    if (!this.hidden && this.ctx && this.ctx.state !== "running") void this.resumeCtx();
  }
  setEnabled(on: boolean) {
    if (on === this.enabled) return;
    this.enabled = on;
    try { this.d.storage.set(STORAGE_KEY, on ? "on" : "off"); } catch { /* remembered in memory only */ }
    if (on) {
      if (!this.started) this.start(); // the toggle click is itself a gesture
      else { this.suspendToken++; void this.resumeCtx(); this.rampMaster(); this.applyMix(); }
    } else if (this.started) {
      this.stopVoice();
      this.rampMaster();
      const t = ++this.suspendToken;
      this.d.schedule(() => { if (t === this.suspendToken && !this.enabled) this.suspendCtx(); }, 400);
    }
    this.emit();
  }
  toggle() { this.setEnabled(!this.enabled); }
  /** The sound button pressed before anything has played: that press is the gesture, so start (sound stays on). */
  begin() { if (this.enabled && !this.started) { this.start(); } }

  /* ---------- what the page tells us ---------- */
  setBeat(n: number) {
    if (n === this.beat) return;
    const first = this.beat === null;
    this.beat = n;
    this.pendingStem = null; // a new scene: whatever was waiting belonged to the old one
    if (!first) {
      this.play("sfx-whoosh"); // the scene changed: a whoosh, then a soft chime a moment after
      this.d.schedule(() => this.play("sfx-chime"), 220);
    }
    this.applyMix();
    this.emit();
  }
  /** The tutor starts or stops speaking: the master ducks to DUCK_LEVEL, then comes back. */
  setDucked(on: boolean) {
    if (on === this.ducked) return;
    this.ducked = on;
    this.rampMaster(DUCK_S);
    this.emit();
  }
  /** The tab was hidden or shown (or the page was hidden). Audio pauses while hidden. */
  setHidden(h: boolean) {
    if (h === this.hidden) return;
    this.hidden = h;
    if (this.started) {
      if (h) { this.stopVoice(); this.suspendToken++; this.suspendCtx(); }
      else if (this.enabled) void this.resumeCtx();
    }
    this.emit();
  }

  /** An effect (pop, sparkle, tap, whoosh, chime). No-op until the engine runs; rate limited per id; some stay silent for reduced motion. */
  play(id: SoundId) {
    if (!this.started || !this.enabled || this.hidden || !this.ctx || !this.master || !SFX_IDS.includes(id)) return;
    if (this.d.reducedMotion() && RM_SILENT.includes(id)) return;
    const now = this.d.now();
    const last = this.lastPlay.get(id);
    if (last !== undefined && now - last < SFX_GAP_MS[id]) return;
    this.lastPlay.set(id, now);
    const url = this.url(id), buf = this.buffers.get(url);
    if (!buf) { void this.load(url).catch(() => {}); return; } // not decoded yet: the next one will play
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; g.gain.value = SFX_VOLUME;
    src.connect(g); g.connect(this.master);
    src.onended = () => { try { src.disconnect(); g.disconnect(); } catch { /* gone */ } };
    src.start();
  }

  /**
   * A tutor says one of the recorded lines (stem from voice.ts). No-op until the engine runs, and while sound is off or the tab is hidden.
   * It waits VOICE_SETTLE_MS (a newer line replaces it, so flicking through the phases stays quiet), then fetches (once) and plays.
   */
  speak(stem: string, deliberate = false) {
    if (!this.enabled) { this.pendingStem = null; return; } // sound off: nothing waits to be spoken later
    if (!this.started && !this.unsupported) { this.pendingStem = stem; return; }
    if (!this.started || !this.enabled || this.hidden || !this.ctx || !this.master) return;
    if (this.voiceStem === stem && this.voiceSrc) return; // this very line is already playing
    const last = this.voiceLast.get(stem);
    if (!deliberate && last !== undefined && this.d.now() - last < VOICE_REPEAT_MS) return; // the same line again within seconds (a hovering scroll) stays quiet; a tap that opens a note is deliberate and always speaks
    const token = ++this.voiceToken;
    this.d.schedule(() => { if (token === this.voiceToken) void this.playVoice(stem, token); }, VOICE_SETTLE_MS);
  }
  /** Stops the recorded line now (a short fade) and forgets any line that was waiting. */
  stopVoice() {
    this.voiceToken++;
    this.pendingStem = null; // a stopped line never plays later on the first tap
    const src = this.voiceSrc, g = this.voiceGain;
    if (!src) return;
    this.voiceSrc = null; this.voiceGain = null;
    const had = this.voiceStem !== null;
    this.voiceStem = null;
    try {
      if (this.ctx && g) { this.ramp(g.gain, 0, VOICE_CUT_S); this.d.schedule(() => { try { src.stop(); src.disconnect(); g.disconnect(); } catch { /* ended */ } }, VOICE_CUT_S * 1000 + 40); }
      else { src.stop(); src.disconnect(); }
    } catch { /* ended */ }
    if (had) { this.rampMaster(DUCK_S); this.emit(); }
  }
  private voiceUrl(stem: string) { return `${VOICE_BASE}${stem}.${this.d.canPlayOgg() ? "ogg" : "mp3"}`; }
  private async playVoice(stem: string, token: number) {
    const ctx = this.ctx;
    if (!ctx || !this.started || !this.enabled || this.hidden) return;
    let buf: unknown;
    try { buf = await this.load(this.voiceUrl(stem)); } catch { return; } // a missing file is silence, never an error on the page
    if (token !== this.voiceToken || this.ctx !== ctx || !this.started || !this.enabled || this.hidden || ctx.state !== "running") return;
    this.stopVoice(); // one voice at a time
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; g.gain.value = VOICE_VOLUME;
    src.connect(g); g.connect(ctx.destination); // straight to the output: the master is what ducks while this speaks
    this.voiceSrc = src; this.voiceGain = g; this.voiceStem = stem; this.voiceLast.set(stem, this.d.now());
    src.onended = () => {
      try { src.disconnect(); g.disconnect(); } catch { /* gone */ }
      if (this.voiceSrc === src) { this.voiceSrc = null; this.voiceGain = null; this.voiceStem = null; this.rampMaster(0.4); this.emit(); }
    };
    src.start();
    this.rampMaster(DUCK_S);
    this.emit();
  }

  /* ---------- inside ---------- */
  private url(id: SoundId) {
    return `${AUDIO_BASE}${SOUNDS[id]}.${this.d.canPlayOgg() ? "ogg" : "mp3"}`;
  }
  private start() {
    if (this.started || this.unsupported) return;
    let ctx: ContextLike | null = null;
    try { ctx = this.d.createContext(); } catch { ctx = null; }
    if (!ctx) { this.unsupported = true; this.emit(); return; }
    this.ctx = ctx; this.started = true;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    void this.resumeCtx();
    this.rampMaster(FADE_IN_S); // fades in quietly
    this.applyMix();
    const waiting = this.pendingStem; this.pendingStem = null;
    if (waiting) this.speak(waiting); // the page was already on a line when the visitor first tapped
    // The few small effects come after the bed has begun (about 45 KB in all).
    this.d.schedule(() => { for (const id of SFX_IDS) { if (this.started) void this.load(this.url(id)).catch(() => {}); } }, this.raw.size ? 0 : 300);
    this.emit();
  }
  private async resumeCtx() { try { if (this.ctx && this.ctx.state !== "running") await this.ctx.resume(); } catch { /* blocked: the next gesture retries */ } this.emit(); }
  private suspendCtx() { void this.ctx?.suspend().then(() => this.emit(), () => {}); }
  private rampMaster(secs = 0.25) {
    if (!this.ctx || !this.master) return;
    this.ramp(this.master.gain, this.masterTarget(), secs);
  }
  private ramp(p: ParamLike, to: number, secs: number) {
    const t = this.ctx!.currentTime;
    p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(to, t + secs);
  }
  /** Sets the target of every bed for the current beat, fetching and starting the ones that are newly wanted. */
  private applyMix() {
    if (!this.started || !this.enabled || !this.ctx || this.beat === null) return; // muted or off: nothing is fetched or started
    const mix = BEAT_MIX[this.beat] ?? {};
    for (const id of LOOP_IDS) {
      const target = Math.round(MUSIC_VOLUME * (mix[id] ?? 0) * 1000) / 1000;
      let l = this.layers.get(id);
      if (!l) { if (target === 0) continue; l = { gain: null, src: null, target: 0, token: 0 }; this.layers.set(id, l); }
      l.target = target;
      if (target > 0) void this.ensureLoop(id, l);
      else this.fadeOut(l);
    }
    this.freeFarBuffers();
  }
  /** Decoded loops are large: keep the ones this beat and its neighbours use (or that are playing), let the rest go. A later visit fetches again (the browser cache usually answers). */
  private freeFarBuffers() {
    if (this.beat === null) return;
    const keep = new Set<string>();
    for (const b of [this.beat - 1, this.beat, this.beat + 1]) for (const id of LOOP_IDS) if ((BEAT_MIX[b]?.[id] ?? 0) > 0) keep.add(this.url(id));
    for (const id of LOOP_IDS) {
      const url = this.url(id);
      if (!keep.has(url) && !this.layers.get(id)?.src) this.buffers.delete(url);
    }
  }
  private async ensureLoop(id: SoundId, l: Layer) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!l.gain) { l.gain = ctx.createGain(); l.gain.gain.value = 0; l.gain.connect(this.master); }
    l.token++;
    if (l.src) { this.ramp(l.gain.gain, l.target, CROSSFADE_S); return; } // already playing: just change level
    let buf: unknown;
    try { buf = await this.load(this.url(id)); } catch { return; }
    if (!this.started || this.ctx !== ctx || l.src || l.target === 0 || !l.gain) return; // moved on while the file was coming (or another call already started it)
    const s = ctx.createBufferSource();
    s.buffer = buf; s.loop = true; // gapless: an AudioBufferSourceNode loop, not an <audio> element
    s.connect(l.gain);
    s.start();
    l.src = s;
    this.ramp(l.gain.gain, l.target, CROSSFADE_S);
  }
  private fadeOut(l: Layer) {
    if (!l.gain || !this.ctx) return;
    l.token++;
    const mine = l.token, src = l.src;
    this.ramp(l.gain.gain, 0, CROSSFADE_S);
    if (src) this.d.schedule(() => { if (l.token === mine && l.target === 0 && l.src === src) { try { src.stop(); src.disconnect(); } catch { /* ended */ } l.src = null; } }, CROSSFADE_S * 1000 + 100);
  }
  /**
   * Fetch the sound files' bytes ahead of the first click (founder, 5 Dec 2026: the music took seconds to start after the first tap, because
   * nothing was downloaded until then). No audio context is made and nothing plays: the browser still needs a click, tap or Enter/Space for that.
   * The first tap then only has to decode what is already here. Not with Save-Data, and not while sound is switched off.
   */
  warm(ids: readonly SoundId[]) { this.warmUrls(ids.map((id) => this.url(id))); }
  /** Same for the recorded lines (a few small files, about 450 KB in all): fetched ahead of the first tap, never played until a line is spoken. */
  warmVoice(stems: readonly string[]) { this.warmUrls(stems.map((s) => this.voiceUrl(s))); }
  private warmUrls(urls: readonly string[]) {
    if (this.unsupported || !this.enabled || this.d.saveData()) return;
    for (const url of urls) {
      if (this.raw.has(url) || this.buffers.has(url) || this.pending.has(url)) continue;
      const p = this.d.fetchBuffer(url);
      p.catch(() => { this.raw.delete(url); }); // a failed warm-up is forgotten: the normal load tries again
      this.raw.set(url, p);
    }
  }
  private load(url: string): Promise<unknown> {
    const have = this.buffers.get(url);
    if (have) return Promise.resolve(have);
    if (this.failed.has(url)) return Promise.reject(new Error("failed"));
    const p0 = this.pending.get(url);
    if (p0) return p0;
    const ctx = this.ctx;
    if (!ctx) return Promise.reject(new Error("no context"));
    this.requested.push(url);
    const p = (async () => {
      const warmed = this.raw.get(url); this.raw.delete(url); // decoding empties the bytes, so they are used once
      const data = await (warmed ? warmed.catch(() => this.d.fetchBuffer(url)) : this.d.fetchBuffer(url));
      const buf = await new Promise<unknown>((ok, bad) => { const r = ctx.decodeAudioData(data, ok, bad); if (r && typeof (r as Promise<unknown>).then === "function") (r as Promise<unknown>).then(ok, bad); });
      this.buffers.set(url, buf);
      return buf;
    })().catch((e) => { this.failed.add(url); throw e; }).finally(() => { this.pending.delete(url); });
    this.pending.set(url, p);
    this.emit();
    return p;
  }

  /* ---------- browser wiring (attach to the window) ---------- */
  attach(win: Pick<Window, "addEventListener" | "removeEventListener"> & { document?: Pick<Document, "addEventListener" | "removeEventListener" | "visibilityState"> }): () => void {
    const doc = win.document;
    const onGesture = (e: Event) => {
      if (e.type === "keydown" && ((e as KeyboardEvent).ctrlKey || (e as KeyboardEvent).metaKey || (e as KeyboardEvent).altKey)) return;
      // Only activation keys count: Tab and the rest must reach the Sound button before any music starts (WCAG 1.4.2).
      if (e.type === "keydown" && !/^(Enter| |Spacebar)$/.test((e as KeyboardEvent).key)) return;
      const t = e.target as Element | null;
      this.gesture(!!t?.closest?.("[data-sound-toggle]"));
    };
    const onVis = () => this.setHidden(doc?.visibilityState === "hidden");
    const onHide = () => this.setHidden(true);
    const onShow = () => this.setHidden(doc?.visibilityState === "hidden");
    // Capture, passive: never blocks a click. pointerup, click and Enter/Space keydown are the events that count as a user gesture (no touchend: the click that follows covers it).
    const opts = { capture: true, passive: true } as const;
    for (const ev of ["pointerup", "click", "keydown"]) win.addEventListener(ev, onGesture, opts);
    doc?.addEventListener("visibilitychange", onVis);
    win.addEventListener("pagehide", onHide);
    win.addEventListener("pageshow", onShow);
    if (doc?.visibilityState === "hidden") this.setHidden(true);
    return () => {
      for (const ev of ["pointerup", "click", "keydown"]) win.removeEventListener(ev, onGesture, opts);
      doc?.removeEventListener("visibilitychange", onVis);
      win.removeEventListener("pagehide", onHide);
      win.removeEventListener("pageshow", onShow);
    };
  }
}
