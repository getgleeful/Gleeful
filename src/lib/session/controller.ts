import { useSession, emptyUsage, type SessionStore } from "./store";
import { reduce, type ConvEvent } from "@/lib/teacher/stateMachine";
import { boardOk } from "@/lib/taste/boardText";
import { parseToolCall, parseSceneCommand, type SceneCommand } from "@/lib/scene/commands";
import { toResult, type TurnTiming, type TurnResult } from "@/lib/telemetry/latency";
import type { VoiceEvents, VoiceProvider, SessionInfo } from "@/lib/voice/provider";
import { ScriptedProvider } from "@/lib/voice/scriptedProvider";
import type { BrainInput } from "@/lib/brain/types";
import type { TeacherId } from "@/lib/teacher/rig";
import { contextFor, WORLDS, type WorldId } from "@/lib/worlds/registry";
import { kitShareEach, kitShareLeft } from "@/lib/kit/spec";
import { gameHold, gameJoin, gameNext, gamePick, gameStart, gameTotal, type GamePlay, type GameSpec } from "@/lib/game/spec";
import { WEATHER_AUTO_CLEAR_MS, WEATHER_MAX_MS } from "@/lib/weather/spec";
import { safeVisualId } from "@/lib/story/visuals";
import { eraShotFor } from "@/lib/story/eraStage";
import { eraById, isCamId, MAX_PROPS_ON_STAGE, propOf } from "@/lib/story/eras";
import { CHECK_QUESTION_ID, CHECK_SKILL, checkAnswerId, gradeCheck, LEARN_STORY, quickVersion } from "@/lib/learn/story";
import type { StoryStep } from "@/lib/voice/provider";
import { probeState } from "@/lib/brain/reach";
import { breakText, capPolicy, capText, CAP_FINISH_LINE_MS } from "./cap";
import { BESIDE, FOCUS_MAX_MS, focusOnTutorLine, NO_FOCUS } from "@/lib/scene/focus";
import { firstMicUse, MIC_FACT, clearLesson, patchLesson, saveLesson, stageBrainMemory, takeBrainMemory, welcomeBackLine, RESUME_LINES, type SavedLesson } from "./resume";
import { currentChild } from "@/lib/brain/reach";

/**
 * Single owner of conversation flow. Provider events come in here, pass
 * through the pure state machine, and come out as store state that the 3D
 * scene reads. Everything is tagged with a turn id; stale output is dropped.
 * World travel is owned here too: the scene only animates what the store says.
 */
const RESPONSE_TIMEOUT_MS = 12000;
const RESULTS_KEY = "aiteacher.latency.v1";
export const TRANSIT_MS = { space_flight: 9000, space_return: 6000, fade: 1400 } as const;
export const REDUCED_TRANSIT_MS = 900;

export type ProviderFactory = (ev: VoiceEvents, info: SessionInfo) => VoiceProvider;

/** Longer than flushSoon's 1.2 s so a queued line always wins. */
export const STRAND_GUARD_MS = 1600;
/** After the child presses Stop (or the mic hears nothing), how long the tutor stays quiet before one gentle nudge. */
export const STOP_QUIET_MS = 8_000;
/** A mic tap this soon after "done talking" is treated as part of the same tap. */
export const MIC_DONE_GUARD_MS = 1500;
/** How long after the show spot appears the tutor does the first one (time to walk over, and for the child to look). */
export const KIT_DEMO_MS = 1600;

class SessionController {
  private provider?: VoiceProvider;
  private factory: ProviderFactory = (ev, info) => new ScriptedProvider(ev, info);
  private responseTurn = new Map<string, number>();
  private timings = new Map<number, TurnTiming>();
  private timeout?: ReturnType<typeof setTimeout>;
  private sessionCap?: ReturnType<typeof setTimeout>;
  private breakNudge?: ReturnType<typeof setTimeout>;
  private firstTurnDone = false;
  private seq = 0;
  /** The teacher is about to speak on its own (greeting, arrival): accept that reply in idle. */
  private systemReplyPending = false;
  /** World events that arrived while the teacher was talking; delivered when he stops. */
  private queued: BrainInput[] = [];
  private captionFor = "";
  private transitWatchdog?: ReturnType<typeof setTimeout>;
  private flushTimer?: ReturnType<typeof setTimeout>;
  /** Tap-to-talk asked for the mic and it has not started or failed yet. */
  private listenRequested = false;
  /** The last thing the child was asked to answer or tap, per world, until they respond. */
  private lastPrompt?: { world: WorldId; choices: SessionStore["choices"]; choicesTurn: SessionStore["choicesTurn"]; question: SessionStore["question"]; invite: SessionStore["invite"] };
  private strandTimer?: ReturnType<typeof setTimeout>;
  private weatherTimer?: ReturnType<typeof setTimeout>;
  /** What the child switched off, and in which turn: the tutor may not switch the same kind straight back on (a closed storm stays closed). */
  private weatherClosed?: { kind: string; turnId: number };
  /** The turn that asked for part 2 of a story ("Yes, tell me more"), so a failed answer can put the pause card back. */
  private moreTurn = -1;

  get set() { return useSession.setState; }
  get s(): SessionStore { return useSession.getState(); }

  /** Tests inject a fake provider here. */
  setProviderFactory(f: ProviderFactory) { this.factory = f; }

  private dispatch(e: ConvEvent) {
    const before = this.s.conv;
    const conv = reduce(before, e);
    if (conv === before) return;
    const patch: Partial<SessionStore> = { conv };
    if (conv.turnId !== before.turnId) {
      // New turn: anything queued or on screen for the old one is obsolete.
      this.systemReplyPending = false;
      const dropped = this.s.directives.length;
      patch.directives = [];
      patch.choices = [];
      patch.invite = null;
      patch.learn = null; // a story card belongs to the turn that made it
      if (dropped) patch.staleDropped = this.s.staleDropped + dropped;
      this.finalize(before.turnId, conv.interrupted);
    }
    this.set(patch);
    const lq = this.localQueue;
    if (lq && (conv.turnId !== lq.turn || conv.state === "idle")) {
      this.localQueue = undefined;
      if (conv.turnId === lq.turn) this.sayLocal(lq.say, lq.gesture);
    }
    // Queued teacher lines wait for a turn to end NATURALLY. An interrupt is the
    // child taking the floor, so it must never release a queued line.
    const endedNaturally = conv.state === "idle" && before.state !== "idle" && conv.turnId === before.turnId &&
      (e.type === "RESPONSE_AUDIO_STOP" || e.type === "RESPONSE_FAILED" || e.type === "LISTEN_CANCELLED");
    if (endedNaturally) this.flushQueued();
  }

  private finalize(turnId: number, interrupted = false) {
    const t = this.timings.get(turnId);
    if (!t) return;
    this.timings.delete(turnId);
    if (interrupted && t.firstAudio === undefined) t.interrupted = true;
    const r = toResult(t);
    this.set({ results: [...this.s.results, r] });
    try {
      const prev: unknown[] = JSON.parse(localStorage.getItem(RESULTS_KEY) || "[]");
      prev.push({ ...r, at: new Date().toISOString(), model: this.s.model });
      localStorage.setItem(RESULTS_KEY, JSON.stringify(prev.slice(-500)));
    } catch {}
  }

  private armTimeout(turnId: number) {
    if (this.timeout) clearTimeout(this.timeout);
    this.timeout = setTimeout(() => {
      if (this.s.conv.turnId !== turnId || this.s.conv.state !== "thinking") return;
      const t = this.timings.get(turnId);
      if (t) t.failed = true;
      this.finalize(turnId);
      this.provider?.interrupt();
      this.dispatch({ type: "RESPONSE_FAILED", turnId });
      this.set({ banner: { kind: "error", text: "The teacher took too long to answer. Please try again." } });
    }, RESPONSE_TIMEOUT_MS);
  }

  private line(role: "child" | "teacher", text: string, turnId: number, append = false) {
    // A new tutor turn starts to speak: the camera comes back to him unless this turn (or a tap just before it) is about the thing.
    if (role === "teacher" && this.s.focus) { const f = focusOnTutorLine(this.s.focus, turnId); if (f !== this.s.focus) { if (f) this.set({ focus: f }); else this.clearFocus(); } }
    const tr = this.s.transcript;
    const last = tr[tr.length - 1];
    if (append && last && last.role === role && last.turnId === turnId) {
      this.set({ transcript: [...tr.slice(0, -1), { ...last, text: last.text + text }] });
    } else {
      this.set({ transcript: [...tr.slice(-60), { id: ++this.seq, role, text, turnId }] });
    }
    this.saveLinesSoon();
  }

  private currentWorld(): WorldId | "transit" { return this.s.transit ? "transit" : this.s.world; }

  private events: VoiceEvents = {
    onStatus: (status, detail) => {
      this.set({ status });
      if (status === "connected") {
        this.dispatch({ type: "CONNECTED" });
        this.set({ micAvailable: this.provider?.micAvailable ?? false });
        if (!this.provider?.micAvailable)
          this.set({ banner: { kind: "info", text: "Voice input isn't available in this browser. You can tap the answers or type instead." } });
        this.systemReplyPending = true;
        // Carrying on after a refresh: a prepared welcome back (no AI turn), not a second hello.
        const back = this.resuming;
        this.resuming = undefined;
        if (back && this.provider?.speakLocal) {
          // No hello means nobody reports who answered: say so here, or the info panel would claim the tutor "can't connect".
          this.set({ brainKind: "scripted", brainHello: true });
          this.provider.speakLocal([{ say: welcomeBackLine(back.world, currentChild()?.name) }]);
        }
        else this.provider?.greet();
      }
      if (status === "disconnected") {
        if (this.sessionCap) clearTimeout(this.sessionCap);
        if (this.timeout) clearTimeout(this.timeout);
        this.queued = [];
        this.lastPrompt = undefined;
        if (this.strandTimer) clearTimeout(this.strandTimer);
        if (this.transitWatchdog) clearTimeout(this.transitWatchdog);
        this.dispatch({ type: "DISCONNECTED" });
        this.set({ listening: false, interim: "", choices: [], question: null, widget: null, kit: null, game: null, scene: null, weather: null, learn: null, invite: null, inspecting: null, transit: null, world: "classroom" });
        this.stopWeather(); this.weatherClosed = undefined;
        if (detail) this.set({ banner: { kind: "error", text: `${detail} Tap Start to reconnect.` } });
      }
    },
    onUserSpeechStart: () => {
      this.listenRequested = false;
      this.set({ listening: true, interim: "" });
      this.dispatch({ type: "USER_SPEECH_START" });
    },
    onUserInterim: (text) => this.set({ interim: text }),
    onUserSpeechStop: (t, utteranceEnd) => {
      this.set({ listening: false });
      this.micDoneAt = performance.now(); // the words just arrived (the browser ended the recording by itself): a tap now is the same "done"
      if (this.s.conv.state !== "listening") return;
      this.dispatch({ type: "USER_SPEECH_STOP" });
      this.lastPrompt = undefined;
      const turnId = this.s.conv.turnId;
      this.timings.set(turnId, { turnId, mode: this.provider!.mode, input: "voice", cold: !this.firstTurnDone, vadEnd: t, utteranceEnd });
      this.firstTurnDone = true;
      this.armTimeout(turnId);
    },
    onListenFailed: (reason) => {
      this.listenRequested = false;
      this.set({ listening: false, interim: "" });
      this.dispatch({ type: "LISTEN_CANCELLED" });
      if (reason === "denied") this.set({ micAvailable: false, banner: { kind: "info", text: "The microphone is blocked. You can tap the answers or type instead." } });
      else if (reason === "no-speech") this.set({ banner: { kind: "info", text: "I didn't hear anything. Tap the mic and try again." } });
      else if (reason === "error") this.set({ banner: { kind: "info", text: "Voice input had a problem. You can tap the answers or type." } });
      this.guardStranded(true);
    },
    // A spoken question moves on too: put the inspected object back.
    onUserTranscript: (text) => { this.set({ interim: "", inspecting: null, question: null }); this.line("child", text, this.s.conv.turnId); },
    onResponseCreated: (id) => {
      const st = this.s.conv.state;
      if (st === "thinking" || st === "speaking" || this.systemReplyPending) {
        this.systemReplyPending = false;
        this.responseTurn.set(id, this.s.conv.turnId);
        return;
      }
      this.set({ staleDropped: this.s.staleDropped + 1 });
      this.provider?.interrupt();
    },
    onAudioStart: (id, t) => {
      const turnId = this.responseTurn.get(id);
      if (turnId === undefined || turnId !== this.s.conv.turnId) return;
      const timing = this.timings.get(turnId);
      if (timing && timing.firstAudio === undefined) timing.firstAudio = t;
      this.dispatch({ type: "RESPONSE_AUDIO_START", turnId });
    },
    onAudioStop: (id) => {
      const turnId = this.responseTurn.get(id);
      if (turnId === undefined) return;
      this.dispatch({ type: "RESPONSE_AUDIO_STOP", turnId });
      this.finalize(turnId);
      this.moreFailed(turnId);
    },
    onStoryStep: (id, step) => {
      const turnId = this.responseTurn.get(id);
      if (turnId === undefined || turnId !== this.s.conv.turnId) { this.set({ staleDropped: this.s.staleDropped + 1 }); return; }
      this.storyStep(step);
    },
    onBrainKind: (kind, hello) => this.set({ brainKind: kind, brainHello: hello === true }),
    onReplyDropped: (id) => { this.responseTurn.delete(id); this.set({ staleDropped: this.s.staleDropped + 1 }); },
    onResponseFailed: (id, reason) => {
      const turnId = this.responseTurn.get(id);
      if (turnId === undefined || turnId !== this.s.conv.turnId) return;
      const t = this.timings.get(turnId);
      if (t) t.failed = true;
      this.finalize(turnId);
      this.dispatch({ type: "RESPONSE_FAILED", turnId });
      this.set({ banner: { kind: "error", text: `The teacher could not answer (${reason}). Please try again.` } });
      this.moreFailed(turnId);
    },
    onAssistantTranscript: (id, delta, newSegment, again) => {
      const turnId = this.responseTurn.get(id);
      if (turnId === undefined || turnId !== this.s.conv.turnId) return;
      const tr = this.s.transcript.at(-1);
      const sep = tr && tr.role === "teacher" && tr.turnId === turnId && !/\s$/.test(tr.text) && !/^\s/.test(delta) ? " " : "";
      if (!again) this.line("teacher", sep + delta, turnId, true); // a repeated line is already written down
      this.set({ caption: newSegment || this.captionFor !== id ? delta.trim() : this.s.caption + delta });
      this.captionFor = id;
    },
    onToolCall: (id, callId, name, args) => {
      const turnId = this.responseTurn.get(id);
      if (turnId === undefined || turnId !== this.s.conv.turnId) {
        this.set({ staleDropped: this.s.staleDropped + 1 });
        this.provider?.submitToolResult(callId, JSON.stringify({ ok: false, error: "cancelled: the child started a new turn" }));
        return;
      }
      const parsed = parseToolCall(name, args, contextFor(this.currentWorld()));
      if (!parsed.ok) {
        this.set({ rejectedCommands: this.s.rejectedCommands + 1 });
        this.provider?.submitToolResult(callId, JSON.stringify({ ok: false, error: parsed.error }));
        return;
      }
      const c = parsed.command;
      switch (c.name) {
        case "writeOnBoard": this.set({ boardText: c.text }); break;
        case "offerChoices": this.set({ choices: c.choices, choicesTurn: turnId, question: null }); this.rememberPrompt(); break;
        case "askQuestion": this.set({ question: { id: c.questionId, world: this.s.world }, choices: [] }); this.rememberPrompt(); break;
        case "inviteTap": this.set({ invite: c.target }); this.rememberPrompt(); break;
        case "showWidget": this.clearFocus(); this.set({ widget: { id: ++this.seq, spec: c.spec }, kit: null, game: null }); break; // one teaching aid at a time
        // A quick game takes the floor: no other aid, picture or leftover buttons beside it. The app runs it and reports the score.
        case "playGame": this.clearFocus(); { if (turnId <= this.gameClosedTurn + 2) break; /* the child closed a game a moment ago */ const id = ++this.seq; this.set({ game: { id, spec: c.game, play: gameStart(c.game, id), told: false }, widget: null, kit: null, scene: null, choices: [], question: null, invite: null }); break; }
        case "endGame": this.set({ game: null }); break;
        case "hideWidget": this.set({ widget: null }); break;
        // The show table replaces any other teaching aid or leftover buttons: one thing to look at, one thing to do.
        case "showThings": this.clearFocus(); this.set({ kit: { id: ++this.seq, spec: c.kit, counted: 0, dealt: 0, placed: c.kit.move === "sort" ? c.kit.items.map(() => -1) : [], tries: 0, nudge: 0 }, widget: null, game: null, scene: null, choices: [], question: null }); this.kitDemo(turnId); break;
        case "hideThings": this.set({ kit: null }); break;
        case "setWeather": {
          const k = this.weatherClosed;
          if (c.weather !== "clear" && k && k.kind === c.weather && turnId <= k.turnId + 2) break; // the child closed this one a moment ago
          this.setWeather(c.weather === "clear" ? null : c.weather);
          break;
        }
        case "showScene": this.clearFocus(); this.set({ scene: { id: ++this.seq, frame: c.frame }, kit: null, game: null, weather: null }); this.stopWeather(); break;
        case "hideScene": this.set({ scene: null }); break;
        case "openWorld": this.beginTransit(c.world); break;
      }
      // Body/scene actions go to the animator queue (gesture, act, pointAt, moveTeacherTo, inviteTap).
      if (c.name === "writeOnBoard" && this.boardWalk()) {
        // A tutor who writes on the board WALKS to it, reaches up, and comes back (founder, 9 Dec 2026: "they're just standing
        // there... would be nice if they're actually walking to the board and writing"). Same validated commands, queued in order.
        const w = this.boardWalk()!;
        const go = (spot: string): SceneCommand => ({ name: "moveTeacherTo", spot });
        this.set({ directives: [...this.s.directives, ...[go(w.board), c, go(w.home)].map((command) => ({ id: ++this.seq, turnId, command }))] });
      } else if ((c.name === "pointAt" || c.name === "inviteTap") && this.focusable(c.target)) {
        // Showing a thing: walk beside it first (never in front of it), then point; the camera frames it (see lib/scene/focus.ts).
        this.setFocus(c.target, turnId, 0);
        this.set({ directives: [...this.s.directives, ...[{ name: "moveTeacherTo", spot: BESIDE + c.target } as SceneCommand, c].map((command) => ({ id: ++this.seq, turnId, command }))] });
      } else if (c.name === "gesture" || c.name === "act" || c.name === "pointAt" || c.name === "moveTeacherTo" || c.name === "inviteTap" || c.name === "writeOnBoard") {
        if (c.name === "moveTeacherTo") this.clearFocus(); // he is asked to go somewhere else: the camera goes with him
        this.set({ directives: [...this.s.directives, { id: ++this.seq, turnId, command: c }] });
      }
      this.provider?.submitToolResult(callId, JSON.stringify({ ok: true }));
    },
    onUsage: (u) => {
      const p = this.s.usage;
      this.set({ usage: { inputTokens: p.inputTokens + u.inputTokens, outputTokens: p.outputTokens + u.outputTokens, cachedTokens: p.cachedTokens + u.cachedTokens, responses: p.responses + 1 } });
    },
    onError: (message) => this.set({ banner: { kind: "error", text: message } }),
  };

  // ------------------------------------------------------------------ worlds
  /** Pretend weather on, or off (null). It switches itself off after WEATHER_AUTO_CLEAR_MS, and the child can switch it off (closeWeather). */
  private setWeather(kind: NonNullable<SessionStore["weather"]>["kind"] | null) {
    if (this.weatherTimer) clearTimeout(this.weatherTimer);
    this.weatherTimer = undefined;
    if (!kind) { this.set({ weather: null }); return; }
    const id = ++this.seq;
    this.set({ weather: { id, kind } });
    // Off by itself after a while; if the tutor is still talking about it at that moment it stays a little longer, never past the cap.
    const t0 = Date.now();
    const off = (ms: number) => { this.weatherTimer = setTimeout(() => {
      if (this.s.weather?.id !== id) return;
      const st = this.s.conv.state;
      if ((st === "speaking" || st === "thinking") && Date.now() - t0 < WEATHER_MAX_MS - 5_000) { off(5_000); return; }
      this.set({ weather: null });
    }, ms); };
    off(WEATHER_AUTO_CLEAR_MS);
  }
  private stopWeather() { if (this.weatherTimer) clearTimeout(this.weatherTimer); this.weatherTimer = undefined; }
  closeWeather() {
    const k = this.s.weather?.kind;
    if (k) this.weatherClosed = { kind: k, turnId: this.s.conv.turnId };
    this.setWeather(null);
  }

  private beginTransit(to: WorldId) {
    if (this.s.transit) return;
    const from = this.s.world;
    // Out to a planet: the full flight. Back home from a planet: a shorter flight in reverse
    // (lift off, Mars shrinks behind, the classroom closes around us). Anything else: a fade.
    const style = WORLDS[to].transit === "space_flight" && from === "classroom" ? "space_flight"
      : WORLDS[from].transit === "space_flight" && to === "classroom" ? "space_return" : "fade";
    const t0 = performance.now();
    this.clearFocus();
    this.set({ transit: { from, to, t0, style }, inspecting: null, invite: null, question: null, widget: null, kit: null, game: null, scene: null, weather: null, learn: null });
    this.stopWeather();
    // The 3D director normally lands the trip. If it can't (no WebGL, lost
    // context, tab hidden), land it anyway so the lesson can't get stuck.
    if (this.transitWatchdog) clearTimeout(this.transitWatchdog);
    this.transitWatchdog = setTimeout(() => {
      if (this.s.transit?.t0 === t0) this.transitEvent("arrived");
    }, TRANSIT_MS[style] + 1500);
  }

  /** Called by the scene's transit director at the cruise point and on arrival. */
  transitEvent(kind: "cruise" | "arrived") {
    const tr = this.s.transit;
    if (!tr) return;
    if (kind === "arrived") {
      if (this.transitWatchdog) clearTimeout(this.transitWatchdog);
      this.set({ world: tr.to, transit: null });
      patchLesson({ world: tr.to });
      this.deliverSystem({ kind: "world_ready", world: tr.to });
    } else if (tr.style === "space_flight") {
      this.deliverSystem({ kind: "transit_cruise", to: tr.to });
    }
  }

  /** Teacher-initiated speech. Waits politely if the teacher or child is mid-turn. */
  private deliverSystem(input: BrainInput) {
    const st = this.s.conv.state;
    if (st === "speaking" || st === "thinking" || st === "listening") {
      // Only the newest arrival matters; a stale cruise line is dropped.
      this.queued = this.queued.filter((q) => q.kind !== "transit_cruise");
      this.queued.push(input);
      return;
    }
    if (st === "offline" || !this.provider) return;
    this.systemReplyPending = true;
    this.provider.sendEvent(input);
  }

  private flushQueued() {
    // A cruise line is pointless once we have landed; an arrival line is
    // pointless if we are no longer in that world.
    if (!this.s.transit) this.queued = this.queued.filter((q) => q.kind !== "transit_cruise");
    this.queued = this.queued.filter((q) => q.kind !== "world_ready" || q.world === this.s.world);
    const next = this.queued.shift();
    if (next) this.deliverSystem(next);
  }

  /** Called by the 3D teacher the first frame it animates a spoken reply or gesture for a turn. */
  markAnimation(turnId: number) {
    const t = this.timings.get(turnId);
    if (t && t.firstAnimation === undefined) t.firstAnimation = performance.now();
  }

  // -------------------------------------------------------------- lifecycle
  chooseTeacher(teacher: TeacherId) {
    // Switching keeps the learner history: it lives in the learner profile, not the teacher.
    this.set({ teacher });
  }

  /** With `back` (the lesson this tab had before a refresh) the lesson carries on: same place, same recent lines, same clock. */
  async start(back?: SavedLesson) {
    // A saved lesson is only ever carried on for the child it belongs to (or a visitor's for a visitor).
    if (back && back.child !== (currentChild()?.id ?? null)) back = undefined;
    const teacher = back?.teacher ?? this.s.teacher;
    if (this.s.status !== "disconnected" || !teacher) return;
    this.resuming = back;
    this.set({
      banner: null, status: "connecting", teacher, transcript: (back?.lines ?? []).map((l) => ({ id: ++this.seq, role: l.role, text: l.text, turnId: -1 })), usage: { ...emptyUsage }, directives: [],
      boardText: "Ask me a question!", world: back?.world ?? "classroom", transit: null, choices: [], question: null, widget: null, kit: null, game: null, scene: null, weather: null, learn: null,
      invite: null, inspecting: null, listening: false, interim: "",
    });
    this.firstTurnDone = false;
    this.systemReplyPending = false;
    this.queued = [];
    this.responseTurn.clear();
    try {
      stageBrainMemory(back?.brain ?? null);
      this.provider = this.factory(this.events, { teacher, world: () => this.currentWorld() });
      takeBrainMemory(); // a prepared-answers lesson has no use for it; never leave it for the next lesson
      this.set({ mode: this.provider.mode, model: this.provider.mode === "demo" ? "scripted lesson (not AI)" : null });
      await this.provider.connect();
      const startedAt = back?.startedAt ?? Date.now();
      this.set({ sessionStartedAt: startedAt });
      this.armCap(startedAt);
      saveLesson({ child: currentChild()?.id ?? null, teacher, world: this.s.world, startedAt, lines: this.savedLines() });
      // A refresh right after a line: write the latest lines as the page goes away (the timed save may not have run yet).
      if (typeof window !== "undefined" && !this.hideHooked) { this.hideHooked = true; window.addEventListener("pagehide", () => { if (this.s.status === "connected") patchLesson({ lines: this.savedLines() }); }); }
    } catch (err) {
      this.resuming = undefined;
      this.provider?.disconnect();
      this.provider = undefined;
      this.set({ status: "disconnected", banner: { kind: "error", text: `Could not start the lesson. ${err instanceof Error ? err.message : ""}` } });
    }
  }

  /** Families on a plan get a break suggestion and a long cap; the visitor taste keeps the short one (see cap.ts). */
  private focusTimer?: ReturnType<typeof setTimeout>;
  /** Can the lesson look at this thing? A declared target of this world, not the floor or the board, and not while travelling or at the show table. */
  private focusable(target: string): boolean {
    const w = this.currentWorld();
    return w !== "transit" && !NO_FOCUS.has(target) && Object.prototype.hasOwnProperty.call(WORLDS[w].targets, target) && !this.s.kit && !this.s.game;
  }
  private setFocus(target: string, turn: number, holds: number) {
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.set({ focus: { target, turn, holds } });
    this.focusTimer = setTimeout(() => this.clearFocus(), FOCUS_MAX_MS);
  }
  private clearFocus() {
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.focusTimer = undefined;
    if (this.s.focus) this.set({ focus: null });
  }
  private resuming?: SavedLesson;
  private hideHooked = false;
  private saveTimer?: ReturnType<typeof setTimeout>;
  private savedLines() { return this.s.transcript.slice(-RESUME_LINES).map((l) => ({ role: l.role, text: l.text })); }
  /** The chat's last lines, saved a moment after they settle (not on every word). */
  private saveLinesSoon() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => { if (this.s.status === "connected") patchLesson({ lines: this.savedLines() }); }, 600);
  }
  /** The child ends the lesson: nothing is kept for a refresh. */
  end() { clearLesson(); this.stop(); }

  /** `started` is when the lesson began; after a refresh that is the original time, so the limits do not start again. */
  private armCap(started = Date.now()) {
    if (this.sessionCap) clearTimeout(this.sessionCap);
    if (this.breakNudge) clearTimeout(this.breakNudge);
    const left = (min: number) => Math.max(0, started + min * 60_000 - Date.now());
    const st = probeState();
    const pol = capPolicy({ signedIn: st.signedIn, consented: st.consented });
    if (pol.breakMin !== null && left(pol.breakMin) > 0) { // already suggested before a refresh: not again on every reload
      const min = pol.breakMin;
      this.breakNudge = setTimeout(() => {
        if (this.s.status === "connected" && !this.s.banner) this.set({ banner: { kind: "info", text: breakText(min) } });
      }, left(min));
    }
    this.sessionCap = setTimeout(() => {
      // The account check may answer after Start (tester, 12 Dec 2026): a family found by then gets the family limit from the same start.
      const now = probeState();
      const late = capPolicy({ signedIn: now.signedIn, consented: now.consented });
      if (late.family && !pol.family) { this.extendToFamily(late, started); return; }
      this.endAtCap(capText(pol), Date.now() + CAP_FINISH_LINE_MS);
    }, left(pol.capMin));
  }

  private extendToFamily(pol: ReturnType<typeof capPolicy>, started: number) {
    const left = (min: number) => Math.max(0, started + min * 60_000 - Date.now());
    if (pol.breakMin !== null) { const min = pol.breakMin; this.breakNudge = setTimeout(() => { if (this.s.status === "connected" && !this.s.banner) this.set({ banner: { kind: "info", text: breakText(min) } }); }, left(min)); }
    this.sessionCap = setTimeout(() => this.endAtCap(capText(pol), Date.now() + CAP_FINISH_LINE_MS), left(pol.capMin));
  }

  /** Never cut the tutor off mid-sentence: let the line he is saying finish (up to 20 s), then end. */
  private endAtCap(text: string, deadline: number) {
    const busy = this.s.conv.state === "speaking" || this.s.conv.state === "thinking";
    if (busy && Date.now() < deadline) {
      this.sessionCap = setTimeout(() => this.endAtCap(text, deadline), 500);
      return;
    }
    clearLesson(); // the lesson is over: a refresh starts a new one
    this.stop();
    this.set({ banner: { kind: "info", text } });
  }

  stop() {
    this.clearFocus();
    if (this.saveTimer) clearTimeout(this.saveTimer);
    if (this.transitWatchdog) clearTimeout(this.transitWatchdog);
    if (this.flushTimer) clearTimeout(this.flushTimer);
    if (this.strandTimer) clearTimeout(this.strandTimer);
    this.lastPrompt = undefined;
    this.listenRequested = false;
    if (this.sessionCap) clearTimeout(this.sessionCap);
    if (this.breakNudge) clearTimeout(this.breakNudge);
    if (this.timeout) clearTimeout(this.timeout);
    this.provider?.cancelListening?.();
    this.provider?.disconnect();
    this.provider = undefined;
  }

  // ------------------------------------------------------------------ input
  /** Any child input (typed, tapped, chosen, answered) starts a new turn. */
  private userInput(input: BrainInput, label: string, kind: "text" | "voice" = "text") {
    if (!this.provider || this.s.status !== "connected") return;
    this.provider.cancelListening?.();
    this.lastPrompt = undefined;
    // Moving on (a choice, a new question): put the inspected object back.
    if (input.kind === "choice" || input.kind === "text") this.set({ inspecting: null, question: null });
    if (this.s.game?.told && input.kind !== "game") this.set({ game: null }); // a finished game leaves when the child moves on
    this.dispatch({ type: "USER_TEXT" });
    const turnId = this.s.conv.turnId;
    this.line("child", label, turnId);
    this.timings.set(turnId, { turnId, mode: this.provider.mode, input: kind, cold: !this.firstTurnDone, textSubmit: performance.now() });
    this.firstTurnDone = true;
    this.armTimeout(turnId);
    if (input.kind === "text") this.provider.sendText(input.text);
    else this.provider.sendEvent(input);
  }

  sendText(text: string) {
    const clean = text.trim().slice(0, 500);
    if (clean) this.userInput({ kind: "text", text: clean }, clean);
  }

  choose(id: string) {
    const c = this.s.choices.find((x) => x.id === id);
    if (!c) return;
    this.set({ choices: [] });
    this.userInput({ kind: "choice", id: c.id, label: c.label }, c.label);
  }

  answer(optionId: string) {
    const q = this.s.question;
    if (!q) return;
    const opt = WORLDS[q.world].questions[q.id]?.options.find((o) => o.id === optionId);
    if (!opt) return;
    this.set({ question: null });
    this.userInput({ kind: "answer", questionId: q.id, optionId }, opt.label);
  }

  /** The child tapped an object in the 3D world. */
  tap(target: string) {
    if (this.s.transit || !WORLDS[this.s.world].interactive[target]) return;
    this.set({ inspecting: target, invite: null });
    this.userInput({ kind: "tap", target }, `(tapped the ${WORLDS[this.s.world].interactive[target].label.toLowerCase()})`);
    // The child chose this thing: the tutor walks over and the camera looks at it, through the reply about it. Queued AFTER the
    // new turn has begun (a new turn empties the queue: reviewer, 12 Dec 2026), with that turn's id.
    if (this.focusable(target)) {
      const turnId = this.s.conv.turnId;
      this.setFocus(target, turnId, 0);
      this.set({ directives: [...this.s.directives, { id: ++this.seq, turnId, command: { name: "moveTeacherTo", spot: BESIDE + target } }] });
    }
  }

  /** Closing the card must not strand the child: if nothing else is on screen, the strand guard puts the prompt back. */
  closeInspect() { this.set({ inspecting: null }); this.guardStranded(); }

  // ---------------------------------------------------------------- story (/learn)
  /** A story step from the provider, already turn-checked. The story data was validated by the brain in the browser. */
  private storyStep(step: StoryStep) {
    const st = step.story;
    const shotOf = (i: number) => { const e = st.sober ? null : eraShotFor(st, i); return e ? { era: e.era, props: e.props, cam: e.cam, beat: e.beat } : null; }; // serious history never gets a scene
    const base = { key: ++this.seq, part: step.part, failed: false, picked: null, result: null, full: null, sober: !!st.sober, eraShot: null as ReturnType<typeof shotOf>, eraNext: (st.sober ? null : st.era ?? null) as string | null };
    if (step.kind === "choose") {
      this.set({ learn: { ...base, phase: "choose", idx: -1, count: st.beats.length, beat: null, pause: null, check: null, full: st } });
      return;
    }
    if (step.kind === "beat") {
      this.set({ learn: { ...base, eraShot: shotOf(step.idx), phase: "beat", idx: step.idx, count: step.count, beat: step.beat, pause: st.pause ?? null, check: st.check ?? null } });
      return;
    }
    const last = st.beats[st.beats.length - 1] ?? null;
    const view = { ...base, eraShot: shotOf(st.beats.length - 1), idx: st.beats.length - 1, count: st.beats.length, beat: last, pause: st.pause ?? null, check: st.check ?? null };
    if (st.pause && step.part === 1) this.set({ learn: { ...view, phase: "pause" } });
    else if (st.check) this.set({ learn: { ...view, phase: "check" } });
    else this.set({ learn: null });
  }

  /** "Yes, tell me more" came back without the next part (offline, the script answered, no story): put the pause card back, with a note. */
  private moreFailed(turnId: number) {
    const L = this.s.learn;
    if (turnId !== this.moreTurn || !L || L.phase !== "waiting") return;
    this.moreTurn = -1;
    this.set({ learn: { ...L, phase: "pause", failed: true } });
  }

  /**
   * The child chose how much to hear (part 1 only). No model call, so no try is used: the full story is the validated story as
   * it came, the quick version is beat 1 plus the check (if beat 1 holds its answer), trimmed in code. Waits for the teacher
   * to finish speaking; never auto-advances (the chooser waits, Escape = quick).
   */
  storyChoose(mode: "full" | "quick") {
    const L = this.s.learn;
    if (!L || L.phase !== "choose" || !L.full || this.s.status !== "connected" || this.s.conv.state !== "idle" || !this.provider?.playStory) return;
    const story = mode === "quick" ? quickVersion(L.full) : L.full;
    this.systemReplyPending = true;
    this.set({ learn: null });
    this.provider.playStory(story, 1);
  }

  /** Yes at the pause. Counts as one ordinary turn (same limits as any question); a double tap is a no-op. */
  storyMore() {
    const L = this.s.learn;
    if (!L || L.phase !== "pause" || !L.pause || this.s.status !== "connected") return;
    const turn = this.s.conv.turnId;
    this.userInput({ kind: "more", topic: L.pause.topic }, LEARN_STORY.yesLabel);
    if (this.s.conv.turnId === turn) return; // nothing was sent
    this.moreTurn = this.s.conv.turnId;
    this.set({ learn: { ...L, key: ++this.seq, phase: "waiting", failed: false } });
  }

  /** Not now at the pause (or Escape): end the story kindly. Part 1's check, if there is one, still comes: the session ends on a question the child can win. */
  storyNotNow() {
    const L = this.s.learn;
    if (!L || L.phase !== "pause") return;
    if (L.check) {
      this.set({ learn: { ...L, key: ++this.seq, phase: "check", pause: null } });
      this.sayLocal("That's okay! Here is one quick question about what we heard.");
    } else {
      this.set({ learn: null });
      this.sayLocal("That's okay. Ask me anything you like.");
    }
  }

  /** The child tapped an option of the check. Code grades it from the validated story data; a second tap is ignored. */
  storyAnswer(i: number) {
    const L = this.s.learn;
    if (!L || L.phase !== "check" || !L.check || L.picked !== null) return;
    const r = gradeCheck(L.check, i, { sober: L.sober });
    if (!r) return;
    this.set({ learn: { ...L, picked: i, result: r } });
    this.provider?.recordAttempt?.({ skill: CHECK_SKILL, questionId: CHECK_QUESTION_ID, answerId: checkAnswerId(i), correct: r.correct, hintsUsed: 0, context: "taught" });
    this.sayLocal(r.say, L.sober ? undefined : r.correct ? "thumbs_up" : "nod");
  }

  /** Close the story card (the x). Never loses anything the child needs: the words stay in the transcript. */
  storyClose() { this.set({ learn: null }); }

  /** The teacher says a fixed line with no brain call (only when idle, so it never talks over another reply). */
  private sayLocal(say: string, gesture?: "thumbs_up" | "nod") {
    if (!this.provider?.speakLocal || this.s.status !== "connected") return;
    const st = this.s.conv.state;
    // Still speaking (the last beat's sentence): wait for it to end naturally, then speak. Any new turn drops the queued line.
    if (st === "speaking" || st === "thinking") { this.localQueue = { say, gesture, turn: this.s.conv.turnId }; return; }
    if (st !== "idle") return;
    this.systemReplyPending = true;
    this.provider.speakLocal([{ say, ...(gesture ? { actions: [{ name: "gesture", args: { gesture } }] } : {}) }]);
  }
  private localQueue?: { say: string; gesture?: "thumbs_up" | "nod"; turn: number };

  /**
   * "Say it again" (founder, 12 Dec 2026: "every time that I miss what Leo says... it would be nice if there was a repeat button").
   * Only when the tutor is quiet and nothing else is happening; the same turn carries on, so answer buttons stay on screen.
   */
  repeat() {
    if (!this.provider?.repeatLast || this.s.status !== "connected" || this.s.conv.state !== "idle" || this.s.transit || this.listenRequested || this.s.listening) return;
    this.systemReplyPending = true;
    if (!this.provider.repeatLast()) this.systemReplyPending = false;
  }
  canRepeat(): boolean { return this.s.status === "connected" && !this.s.transit && !this.listenRequested && !this.s.listening && !!this.provider?.hasSaid?.(); }

  closeWidget() { this.set({ widget: null }); }
  closeKit() { this.set({ kit: null }); }
  /** Count: the child tapped the next thing. */
  kitTap() {
    const k = this.s.kit;
    if (!k || k.spec.move !== "count" || k.counted >= k.spec.n) return;
    this.set({ kit: { ...k, counted: k.counted + 1 } });
  }
  /** Share: one more thing to each group, while the pile still has enough for a full round. */
  kitDeal() {
    const k = this.s.kit;
    if (!k || k.spec.move !== "share" || k.dealt >= kitShareEach(k.spec)) return;
    this.set({ kit: { ...k, dealt: k.dealt + 1 } });
  }
  /** Sort: the child sends the thing at the front to a group. The app knows the right group; a wrong one bounces back and counts a try. */
  kitPlace(bin: number) {
    const k = this.s.kit;
    if (!k || k.spec.move !== "sort") return;
    const i = k.placed.indexOf(-1);
    if (i < 0) return;
    if (k.spec.items[i].bin !== bin) { this.set({ kit: { ...k, tries: Math.min(99, k.tries + 1), nudge: k.nudge + 1 } }); return; } // 99 = the most the server accepts
    const placed = k.placed.map((p, j) => (j === i ? bin : p));
    this.set({ kit: { ...k, placed } });
    if (!placed.includes(-1)) {
      // All sorted: tell the tutor after the last thing has landed.
      const id = k.id;
      // If the tutor is mid-thought, wait and try again (a few times) so the finished sort is never lost.
      const tell = (left: number) => setTimeout(() => {
        if (this.s.kit?.id !== id || this.kitSortTold === id) return;
        if (this.s.conv.state === "thinking" && left > 0) { tell(left - 1); return; }
        this.kitTell();
      }, 900);
      tell(10);
    }
  }
  /** The child tells the tutor what they found. Code, not the model, works out the right number from the tutor's own spec. */
  private kitSortTold = 0;
  private kitToldSig = "";
  kitTell() {
    const k = this.s.kit;
    // Guarded here, not only by the button's disabled state: fast clicks must never become several turns (tester, 9 Dec).
    if (!k || this.s.conv.state === "thinking") return;
    if (k.spec.move === "sort") { if (k.placed.includes(-1) || this.kitSortTold === k.id) return; this.kitSortTold = k.id; }
    else {
      // The same finding is told once; a new count or one more round dealt may be told again.
      const sig = `${k.id}:${k.spec.move === "count" ? k.counted : k.dealt}`;
      if (this.kitToldSig === sig || this.s.conv.state === "speaking") return;
      this.kitToldSig = sig;
    }
    const s = k.spec;
    if (s.move === "count") this.userInput({ kind: "kit", move: "count", thing: s.item.label, value: k.counted, expect: s.n }, `I counted ${k.counted}`);
    else if (s.move === "share") this.userInput({ kind: "kit", move: "share", thing: s.item.label, value: k.dealt, expect: kitShareEach(s), groups: s.groups, left: kitShareLeft(s) }, `${k.dealt} each`);
    else if (!k.placed.includes(-1)) this.userInput({ kind: "kit", move: "sort", thing: s.items[0].label, value: s.items.length, expect: s.items.length, tries: k.tries, bins: s.bins }, "I sorted them all");
  }
  closeScene() { this.set({ scene: null }); }

  // ---------------------------------------------------------------- quick games (src/lib/game/spec.ts)
  /** How long a right answer stays on screen before the next round. */
  static readonly GAME_NEXT_MS = 1100;
  /** Closing a game must not strand the child: the strand guard puts a prompt back if nothing else is on screen. */
  closeGame() { if (this.s.game && !this.s.game.play.done) this.gameClosedTurn = this.s.conv.turnId; this.set({ game: null }); this.guardStranded(); }
  /** The turn in which the child closed an unfinished game: the tutor may not start another one straight away. */
  private gameClosedTurn = -99;
  private gameStep(f: (spec: GameSpec, p: GamePlay) => GamePlay) {
    const g = this.s.game;
    if (!g || g.play.done) return;
    const play = f(g.spec, g.play);
    if (play === g.play) return;
    this.set({ game: { ...g, play } });
    if (play.done) this.gameTellSoon(g.id);
    else if (play.solved) {
      // A right answer shows for a moment, then the next round comes by itself (a game keeps moving).
      const round = play.round;
      setTimeout(() => { const now = this.s.game; if (now && now.id === g.id && now.play.solved && now.play.round === round) this.gameStep(gameNext); }, SessionController.GAME_NEXT_MS);
    }
  }
  gamePick(i: number) { this.gameStep((s, p) => gamePick(s, p, i)); }
  gameHold(a: number) { this.gameStep((s, p) => gameHold(s, p, a)); }
  gameJoin(b: number) { this.gameStep((s, p) => gameJoin(s, p, b)); }
  /** The game is over: tell the tutor the score, once, as one normal turn. If the tutor is mid-thought or talking, wait (a few times) so it is never lost. */
  private gameTellSoon(id: number) {
    const tell = (left: number) => setTimeout(() => {
      const g = this.s.game;
      if (!g || g.id !== id || g.told || !g.play.done) return;
      const st = this.s.conv.state;
      if ((st === "thinking" || st === "speaking") && left > 0) { tell(left - 1); return; }
      this.gameTell();
    }, 900);
    tell(12);
  }
  /** Also the "Tell <tutor>" button on the result card, for when the automatic report could not go (offline, tutor busy). */
  gameTell() {
    const g = this.s.game;
    if (!g || g.told || !g.play.done || this.s.conv.state === "thinking" || this.s.status !== "connected") return;
    this.set({ game: { ...g, told: true } });
    const total = gameTotal(g.spec);
    this.userInput({ kind: "game", game: g.spec.kind, title: g.spec.title, score: Math.min(g.play.score, total), total, tries: g.play.tries }, `I finished the game: ${g.play.score} of ${total}`);
  }

  // ------------------------------------------------- landing taste (no provider runs on the landing page)
  /** A voice that is not a provider (the landing's browser voice or ElevenLabs line) drives the mouth. Loudness-like envelope, not lip sync. */
  private tasteLevel: (() => number) | null = null;
  setTasteLevel(fn: (() => number) | null) { this.tasteLevel = fn; }
  /** The visitor picked a tutor: the classroom is "connected" so turns, the thinking nod and speaking work as in a lesson. */
  tasteOpen(teacher: TeacherId) {
    this.chooseTeacher(teacher);
    this.set({ status: "connected", world: "classroom", boardText: "Ask me a question!" });
    this.dispatch({ type: "CONNECTED" });
  }
  tasteClose() { this.tasteLevel = null; this.dispatch({ type: "DISCONNECTED" }); this.set({ status: "disconnected", teacher: null, directives: [], storyVisual: null, eraStage: null }); }
  /** The mic is open (true) or closed without a question (false). The tutor stops acting and attends. */
  tasteListening(on: boolean) { this.dispatch({ type: on ? "USER_SPEECH_START" : "LISTEN_CANCELLED" }); }
  /** A question (typed or spoken) went to the server: a new turn, so anything from the last answer is dropped. */
  tasteAsked() { this.dispatch({ type: "USER_TEXT" }); }
  /** The answer's voice started (true) or ended (false). Without a voice, call with false: back to idle. */
  tasteSpeaking(on: boolean) {
    const turnId = this.s.conv.turnId;
    if (on) this.dispatch({ type: "RESPONSE_AUDIO_START", turnId });
    else if (this.s.conv.state === "thinking") this.dispatch({ type: "RESPONSE_FAILED", turnId });
    else this.dispatch({ type: "RESPONSE_AUDIO_STOP", turnId });
  }
  /** Stop pressed: a new turn, so queued gestures and actions are dropped too. */
  tasteStop() { this.dispatch({ type: "INTERRUPT" }); }

  /** The landing tutor's optional gesture, action and chalkboard phrase. Same validator as any model command; bad input is ignored. */
  tasteActs(a: { gesture?: unknown; act?: unknown; board?: unknown }) {
    const turnId = this.s.conv.turnId;
    const ctx = contextFor(this.currentWorld());
    let board = "Ask me a question!"; // no valid new phrase = back to the default, so an old answer never lingers
    if (boardOk(a.board)) {
      const r = parseSceneCommand("writeOnBoard", { text: a.board }, ctx);
      if (r.ok && r.command.name === "writeOnBoard") board = r.command.text;
    }
    this.set({ boardText: board });
    if (typeof a.gesture === "string") {
      const r = parseSceneCommand("gesture", { gesture: a.gesture }, ctx);
      if (r.ok) this.set({ directives: [...this.s.directives, { id: ++this.seq, turnId, command: r.command }] });
    }
    if (typeof a.act === "string") {
      const r = parseSceneCommand("act", { action: a.act }, ctx); // only actions this world allows (no swim in the classroom)
      if (r.ok) this.set({ directives: [...this.s.directives, { id: ++this.seq, turnId, command: r.command }] });
      else this.set({ rejectedCommands: this.s.rejectedCommands + 1 });
    }
  }

  /**
   * The landing story's visual for the current beat. The id is looked up in the fixed table (an unknown id becomes the title
   * card); the card text is plain text drawn on a canvas, never HTML. null clears it.
   */
  tasteVisual(v: { visual: unknown; card?: string | null } | null) {
    if (!v) { if (this.s.storyVisual) this.set({ storyVisual: null }); return; }
    this.set({ storyVisual: { key: ++this.seq, visual: safeVisualId(v.visual), card: v.card && boardOk(v.card) ? v.card : null } });
  }
  /**
   * The landing story's time-travel scene for the current beat: an era id, the props shown so far and a camera preset, ALL looked up in
   * the fixed table (src/lib/story/eras.ts) again here. Unknown era or sober row = null (cards). Unknown or repeated props and an
   * unknown camera are dropped, at most 5 props. null clears it (the stage warps back to the classroom).
   */
  tasteEra(v: { era: unknown; props?: unknown; cam?: unknown; beat?: number; quick?: boolean } | null) {
    if (!v) { if (this.s.eraStage) this.set({ eraStage: null }); return; }
    const era = eraById(v.era);
    if (!era || era.sober) { if (this.s.eraStage) this.set({ eraStage: null }); return; }
    const props: string[] = [];
    if (Array.isArray(v.props)) for (const id of v.props.slice(0, 16)) if (props.length < MAX_PROPS_ON_STAGE && typeof id === "string" && propOf(era, id) && !props.includes(id)) props.push(id);
    const cam = isCamId(v.cam) ? v.cam : "medium";
    const beat = typeof v.beat === "number" && Number.isInteger(v.beat) && v.beat >= 0 && v.beat < 8 ? v.beat : 0;
    this.set({ eraStage: { key: ++this.seq, era: era.id, props, cam, beat, quick: v.quick === true } });
  }
  /** One validated motion for a story beat: point at the board (where the visual hangs) or one of the fixed gestures. Anything else is ignored. */
  tasteMotion(m: { pointAt: "board" } | { gesture: string } | { spot: "desk_side" | "center" }) {
    const turnId = this.s.conv.turnId;
    const ctx = contextFor(this.currentWorld());
    const r = "pointAt" in m ? parseSceneCommand("pointAt", { target: m.pointAt }, ctx) : "spot" in m ? parseSceneCommand("moveTeacherTo", { spot: m.spot }, ctx) : parseSceneCommand("gesture", { gesture: m.gesture }, ctx);
    if (r.ok) this.set({ directives: [...this.s.directives, { id: ++this.seq, turnId, command: r.command }] });
    else this.set({ rejectedCommands: this.s.rejectedCommands + 1 });
  }

  /** The child set the widget and told the teacher. The target the teacher asked for travels with it; code, not the model, compares them. */
  widgetAnswer(widget: "number_line" | "fraction_bars", value: string, target: string | undefined, label: string) {
    this.userInput({ kind: "widget", widget, value, ...(target !== undefined ? { target } : {}) }, label);
  }

  private micDoneAt = -1e9;
  /** Tap-to-talk. Tapping while the teacher talks interrupts him first. */
  talk() {
    if (!this.provider?.listenOnce || this.s.status !== "connected") return;
    const nowMs = performance.now();
    if (this.s.listening) {
      // Tapping the mic again means "I'm done": hand over what was heard instead of throwing it away.
      if (this.provider.stopListening) { this.micDoneAt = nowMs; this.provider.stopListening(); return; }
      this.provider.cancelListening?.();
      this.listenRequested = false;
      this.set({ listening: false, interim: "" });
      this.dispatch({ type: "LISTEN_CANCELLED" });
      return;
    }
    // A second tap right after "done talking" (a double tap, or a tap while the words are still on their way) must not start a new
    // recording and cut off the answer that is coming (practice, 10 Dec 2026: the mic felt clunky).
    if (nowMs - this.micDoneAt < MIC_DONE_GUARD_MS) return;
    // What the mic does is said at the moment it is first used (it is also in the info panel and the Privacy Notice).
    if (!this.s.banner && firstMicUse()) this.set({ banner: { kind: "info", text: MIC_FACT } });
    // Always silence the teacher, including a line that is about to start
    // (greeting / arrival) while the state still says idle.
    this.systemReplyPending = false;
    if (this.s.conv.state === "speaking" || this.s.conv.state === "thinking") this.interrupt();
    else this.provider.interrupt();
    this.set({ banner: null });
    this.listenRequested = true;
    this.provider.listenOnce();
  }

  interrupt() {
    this.provider?.interrupt();
    this.dispatch({ type: "INTERRUPT" });
    this.flushSoon();
    this.guardStranded(true);
  }

  /**
   * "I do, you do" (founder, 9 Dec 2026: "Do both"): the tutor walks to the world's show spot and does the FIRST one (the
   * first tap, the first round dealt, the first thing sorted), then the child does the rest. Skipped when the child has
   * already started, and never repeated for the same table. The app does the move, not the model, so it is always right.
   */
  private kitDemo(turnId: number) {
    const k = this.s.kit;
    const w = this.currentWorld();
    if (!k || w === "transit") return;
    // Never do the whole task for the child: a count of 1 or a share with one round leaves nothing for them (reviewer, 9 Dec).
    const one = (k.spec.move === "count" && k.spec.n <= 1) || (k.spec.move === "share" && kitShareEach(k.spec) <= 1);
    if ("show_spot" in WORLDS[w].spots) this.set({ directives: [...this.s.directives, { id: ++this.seq, turnId, command: { name: "moveTeacherTo", spot: "show_spot" } }] });
    setTimeout(() => {
      const now = this.s.kit;
      if (one || !now || now.id !== k.id || now.demo) return;
      if (now.counted || now.dealt || now.tries || now.placed.some((p) => p >= 0)) return; // the child got there first
      const s = now.spec;
      if (s.move === "count") this.set({ kit: { ...now, counted: 1, demo: true } });
      else if (s.move === "share") this.set({ kit: { ...now, dealt: 1, demo: true } });
      else this.set({ kit: { ...now, placed: now.placed.map((p, i) => (i === 0 ? s.items[0].bin : p)), demo: true } });
    }, KIT_DEMO_MS);
  }

  /** The walk for writing on the board: only in a world that has a board to point at and a "board_side" spot to stand on. */
  private boardWalk(): { board: string; home: string } | null {
    const w = this.currentWorld();
    if (w === "transit") return null;
    const def = WORLDS[w];
    return "board" in def.targets && "board_side" in def.spots ? { board: "board_side", home: def.arrivalSpot } : null;
  }

  private rememberPrompt() {
    const { choices, choicesTurn, question, invite, world } = this.s;
    this.lastPrompt = { world, choices, choicesTurn, question, invite };
  }

  /**
   * Never leave the child idle with nothing to answer or tap. After Stop or a
   * failed mic tap, wait for any queued line (flushSoon, 1.2 s); if the screen
   * is still empty, put back the unanswered prompt silently, or ask the brain
   * for a short nudge when there is none for this world.
   */
  private guardStranded(quiet = false, delay: number = STRAND_GUARD_MS) {
    if (this.strandTimer) clearTimeout(this.strandTimer);
    const turn = this.s.conv.turnId;
    this.strandTimer = setTimeout(() => {
      const s = this.s;
      if (s.status !== "connected" || s.conv.state !== "idle" || s.conv.turnId !== turn) return;
      if (s.listening || this.listenRequested || s.transit || this.queued.length || this.systemReplyPending) return;
      if (s.choices.length || s.question || s.invite || s.inspecting || s.learn || (s.game && !s.game.play.done)) return; // a game in play is the next step // a story card (pause, check) is already asking
      const p = this.lastPrompt;
      if (p && p.world === s.world) this.set({ choices: p.choices, choicesTurn: p.choicesTurn, question: p.question, invite: p.invite });
      // Stop means quiet (practice, 10 Dec 2026: "I had to press the stop button a few times": the tutor started talking again 1.6 s
      // after every Stop). After the child pressed Stop or a mic try heard nothing, the spoken nudge waits much longer.
      else if (quiet) this.guardStranded(false, STOP_QUIET_MS - STRAND_GUARD_MS);
      else this.deliverSystem({ kind: "resume" });
    }, delay);
  }

  /**
   * After an interrupt, a queued line (e.g. "We made it to Mars!") must not be
   * lost, or the child lands in silence with nothing to tap. Deliver it after a
   * short pause, unless the child has started talking or typing by then.
   */
  private flushSoon() {
    // The mid-flight remark is optional: Stop means quiet. Arrival lines are kept.
    this.queued = this.queued.filter((q) => q.kind !== "transit_cruise");
    if (!this.queued.length) return;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    const turn = this.s.conv.turnId;
    this.flushTimer = setTimeout(() => {
      if (this.s.conv.state === "idle" && this.s.conv.turnId === turn && !this.s.listening && !this.listenRequested) this.flushQueued();
    }, 1200);
  }

  outputLevel() { return this.provider ? this.provider.getOutputLevel() : (this.tasteLevel?.() ?? 0); }
  inputLevel() { return this.provider?.getInputLevel() ?? 0; }

  storedResults(): (TurnResult & { at: string })[] {
    try { return JSON.parse(localStorage.getItem(RESULTS_KEY) || "[]"); } catch { return []; }
  }
  clearStoredResults() { try { localStorage.removeItem(RESULTS_KEY); } catch {} this.set({ results: [] }); }
}

export const session = new SessionController();

// Test builds only (NEXT_PUBLIC_TEST_HOOKS is never set in the deployment build): lets scripts/scene-smoke.mjs drive the real tool-call path.
if (typeof window !== "undefined" && process.env.NEXT_PUBLIC_TEST_HOOKS === "1" && /[?&]test=1(&|$)/.test(window.location.search)) {
  (window as unknown as { __ctl?: unknown }).__ctl = session;
}
