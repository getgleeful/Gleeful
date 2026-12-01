/**
 * The story sequencer for the landing taste: a small PURE state machine (`reduce`) plus a thin `StoryPlayer` that owns
 * the timers and calls out to the page. Kept out of React so every path can be unit-tested with fake timers.
 *
 *   idle --start--> intro --end--> beat 0 --end--> ... --end--> pause (part 1 with a pause) --yes--> waiting --loaded--> intro (part 2)
 *                                                    \--end--> done (no pause, or part 2)           \--failed--> pause (with a note)
 *   pause --notNow--> done        any state --interrupt--> idle
 *
 * Rules (docs/UX_STATES.md): every step has its own `gen`; a late voice-end or timer from an older step never matches
 * and is ignored. `yes` only works in `pause` (a double tap is a no-op). `interrupt` (a new question, Escape, leaving)
 * stops sound and timers at once. Sound is optional: with no voice a step lasts as long as the text takes to read.
 */
import type { Story, StoryBeat } from "./validate";

export type Phase = "idle" | "intro" | "choose" | "beat" | "pause" | "waiting" | "done";

export interface PlayState {
  phase: Phase;
  /** -1 = the short spoken answer before the first beat. */
  idx: number;
  part: 1 | 2;
  /** Changes on every step, so a stale callback never matches. */
  gen: number;
  count: number;
  hasPause: boolean;
  /** Part 1 with a chooser: after the spoken answer the sequencer WAITS in `choose` (never auto-advances) until pick(). */
  choose: boolean;
  /** The last "Yes" could not be answered: the pause card says so and offers it again. */
  failed: boolean;
  /** The story ended because the visitor said "Not now" (or pressed Escape), not because it ran out. */
  stopped: boolean;
}

export const IDLE: PlayState = { phase: "idle", idx: -1, part: 1, gen: 0, count: 0, hasPause: false, choose: false, failed: false, stopped: false };

export type PlayEvent =
  | { t: "start"; count: number; hasPause: boolean; part: 1 | 2; choose?: boolean }
  /** The chooser: the full story, or the quick version (beat 1 only, no pause). */
  | { t: "pick"; quick: boolean }
  | { t: "stepEnd"; gen: number }
  | { t: "next" }
  | { t: "yes" }
  | { t: "loaded"; count: number }
  | { t: "failed" }
  | { t: "notNow" }
  | { t: "interrupt" };

export function reduce(s: PlayState, e: PlayEvent): PlayState {
  const g = s.gen + 1;
  const advance = (): PlayState => {
    if (s.phase === "intro") return s.count === 0 ? { ...s, phase: "done", gen: g } : s.choose ? { ...s, phase: "choose", idx: -1, gen: g } : { ...s, phase: "beat", idx: 0, gen: g };
    if (s.phase === "beat") {
      if (s.idx < s.count - 1) return { ...s, idx: s.idx + 1, gen: g };
      return s.hasPause && s.part === 1 ? { ...s, phase: "pause", idx: s.count - 1, gen: g } : { ...s, phase: "done", gen: g };
    }
    return s;
  };
  switch (e.t) {
    case "start":
      return { phase: "intro", idx: -1, part: e.part, gen: g, count: e.count, hasPause: e.hasPause, choose: !!e.choose && e.part === 1, failed: false, stopped: false };
    case "pick":
      return s.phase === "choose" ? { ...s, phase: "beat", idx: 0, count: e.quick ? 1 : s.count, hasPause: e.quick ? false : s.hasPause, choose: false, gen: g } : s;
    case "stepEnd":
      return e.gen === s.gen && (s.phase === "intro" || s.phase === "beat") ? advance() : s;
    case "next":
      return s.phase === "intro" || s.phase === "beat" ? advance() : s;
    case "yes":
      return s.phase === "pause" ? { ...s, phase: "waiting", failed: false, gen: g } : s;
    case "loaded":
      return s.phase === "waiting" ? { phase: "intro", idx: -1, part: 2, gen: g, count: e.count, hasPause: false, choose: false, failed: false, stopped: false } : s;
    case "failed":
      return s.phase === "waiting" ? { ...s, phase: "pause", failed: true, gen: g } : s;
    case "notNow":
      return isActive(s) ? { ...s, phase: "done", stopped: true, gen: g } : s;
    case "interrupt":
      return s.phase === "idle" ? s : { ...IDLE, gen: g };
  }
}

/** True while the sequencer owns the screen (so a paywall or choices must wait). */
export const isActive = (s: PlayState) => s.phase === "intro" || s.phase === "choose" || s.phase === "beat" || s.phase === "pause" || s.phase === "waiting";

/** Time a step lasts when nothing is spoken (or sound failed): long enough to read, never longer than 12 s. */
export const readMs = (text: string, scale = timeScale) => Math.round(Math.min(12_000, Math.max(3_000, 1_800 + text.length * 55)) * scale);
/** Pause between a spoken step and the next one. */
export const GAP_MS = 600;
/** Tests shorten every wait; production is always 1. */
export let timeScale = 1;
export function setTimeScale(n: number) { timeScale = Number.isFinite(n) && n > 0 && n <= 1 ? n : 1; }

export interface PlayerDeps {
  /** Show the step and speak it. Return a handle that silences the voice, or null when nothing will be spoken (muted, no grown-up step, no voice). `done(spoke)` fires when the line ends or fails. */
  speak(text: string, done: (spoke: boolean) => void): { stop(): void } | null;
  /** A beat is on screen: change the visual, point or gesture. */
  onBeat(beat: StoryBeat, idx: number, part: 1 | 2): void;
  /** The spoken answer before the beats. */
  onIntro(text: string, part: 1 | 2): void;
  onState(s: PlayState): void;
  /** Optional: the text of the NEXT step (the next beat), so its voice can be fetched while this one plays. Never called for the chooser or the pause. */
  prefetch?(text: string): void;
  set(fn: () => void, ms: number): unknown;
  clear(h: unknown): void;
}

export class StoryPlayer {
  state: PlayState = IDLE;
  story: Story | null = null;
  private introText = "";
  private timer: unknown = null;
  private voice: { stop(): void } | null = null;
  constructor(private d: PlayerDeps) {}

  private text(): string { return this.state.phase === "intro" ? this.introText : this.story?.beats[this.state.idx]?.text ?? ""; }
  private quiet() { if (this.timer !== null) { this.d.clear(this.timer); this.timer = null; } const v = this.voice; this.voice = null; v?.stop(); }

  private apply(e: PlayEvent) {
    const prev = this.state;
    this.state = reduce(prev, e);
    if (this.state === prev) return;
    this.quiet();
    this.d.onState(this.state);
    const s = this.state;
    if (s.phase === "intro" || s.phase === "beat") this.runStep();
  }

  private runStep() {
    const s = this.state, gen = s.gen, text = this.text();
    if (s.phase === "intro") this.d.onIntro(text, s.part);
    else if (this.story?.beats[s.idx]) this.d.onBeat(this.story.beats[s.idx], s.idx, s.part);
    const later = (ms: number) => { this.timer = this.d.set(() => { this.timer = null; this.apply({ t: "stepEnd", gen }); }, ms); };
    const h = this.d.speak(text, (spoke) => { if (this.state.gen !== gen) return; this.voice = null; later(spoke ? GAP_MS : readMs(text)); });
    if (h) this.voice = h; else later(readMs(text));
    // The next beat (after the intro or a beat), fetched now so the gap between beats is not the voice server's start-up time. Only while a voice is really playing.
    if (h && this.d.prefetch && !(s.phase === "intro" && s.choose)) {
      const nextIdx = s.phase === "intro" ? 0 : s.idx + 1;
      const nxt = nextIdx >= s.count ? undefined : this.story?.beats[nextIdx]?.text;
      if (nxt) this.d.prefetch(nxt);
    }
  }

  /** Begin part 1 (or any part): `intro` is the short spoken answer, then the beats of `story`. */
  start(story: Story, intro: string, part: 1 | 2 = 1, o: { choose?: boolean } = {}) {
    this.quiet();
    this.story = story; this.introText = intro;
    this.state = reduce(this.state, { t: "interrupt" }); // always from a clean state
    this.apply({ t: "start", count: story.beats.length, hasPause: !!story.pause, part, choose: o.choose });
  }
  /** The chooser's answer. Quick trims the story to beat 1 with no pause (landing: no check exists there). Returns false when not choosing. */
  pick(quick: boolean): boolean {
    if (this.state.phase !== "choose" || !this.story) return false;
    if (quick) this.story = { beats: this.story.beats.slice(0, 1) };
    this.apply({ t: "pick", quick });
    return true;
  }
  next() { this.apply({ t: "next" }); }
  /** True if the tap was accepted (the caller then asks the server for part 2). A second tap returns false. */
  yes(): boolean { const was = this.state.phase; this.apply({ t: "yes" }); return was === "pause" && this.state.phase === "waiting"; }
  notNow() { this.apply({ t: "notNow" }); }
  /** Part 2 arrived. False when the visitor moved on meanwhile (the late reply is ignored). */
  loaded(story: Story, intro: string): boolean {
    if (this.state.phase !== "waiting") return false;
    this.story = story; this.introText = intro;
    this.apply({ t: "loaded", count: story.beats.length });
    return true;
  }
  failed() { this.apply({ t: "failed" }); }
  interrupt() { this.apply({ t: "interrupt" }); }
  /** The page silenced the voice (Stop, Mute): the step carries on by reading time instead. */
  voiceStopped() {
    const s = this.state;
    if ((s.phase === "intro" || s.phase === "beat") && this.timer === null) {
      const gen = s.gen;
      this.voice = null;
      this.timer = this.d.set(() => { this.timer = null; this.apply({ t: "stepEnd", gen }); }, readMs(this.text()));
    }
  }
  get active() { return isActive(this.state); }
}
