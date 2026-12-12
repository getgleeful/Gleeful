"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import StoryPanel from "@/components/StoryPanel";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { parseFrame } from "@/lib/scene/frame";
import { elevenLandingAvailable, probeVoice } from "@/lib/voice/elevenSpeak";
import { primeAudio } from "@/lib/voice/elevenPlayer";
import { listenOnce, loadVoices, recognitionAvailable, type Listening } from "@/lib/voice/speech";
import { cancelPrefetch, playRecorded, prefetchTaste, speakTaste, tasteLevel, type TasteVoice, type TasteVoiceEvents } from "@/lib/voice/tasteSpeak";
import { enableVoicePerf, onPerfMark, perfEnabled, perfMark, perfMarks } from "@/lib/telemetry/perfOverlay";
import { GREETING_AUDIO, PLACEHOLDERS } from "@/lib/voice/greeting";
import { TASTE_ENDPOINT, TASTE_MAX_INPUT, TASTE_MAX_TURNS, type TasteRequest } from "@/lib/taste/protocol";
import { choicesOk, topicOk } from "@/lib/taste/boardText";
import { decide, readGate, voiceAllowed, writeGate, type Gate } from "@/lib/taste/grownUp";
import { askTaste } from "@/lib/taste/client";
import { openerLine, paywallCopy, STARTERS, tapChips } from "./tasteCopy";
import { parseStory, quickOf, cardCaption, type Story } from "@/lib/story/validate";
import { visualById } from "@/lib/story/visuals";
import { soberTopic } from "@/lib/safety/sensitive";
import { IDLE, isActive, setTimeScale, StoryPlayer, timeScale, type PlayState } from "@/lib/story/sequencer";
import { CHOOSE_ASK, CHOOSE_ASK_SOBER, CHOOSE_NOTE, MORE_ASK, moreFailCopy, SOUND_NOTE, STORY_CLOSER, tryNote, WAITING_NOTE, type MoreFail } from "./storyCopy";
import StoryFlat from "./StoryFlat";
import { eraShotFor } from "@/lib/story/eraStage";
import { eraAllowed, eraReady, prepareEraFiles } from "@/lib/story/eraClient";
import EraTag from "@/components/EraTag";
import { fx } from "@/components/scene/shared";
import { storyDigest } from "./storyHistory";
import { Icon } from "./icons";
import BounceText from "./BounceText";
import { BEAT_EVENT, emitSpeaking } from "@/lib/sound/events";
import { CHOOSE_LINE, HERO_H1, TRIAL_LINE } from "./scenes";
import { FINALE_COPY, HERO_COPY } from "./trip/copy";
import { useSignedIn } from "./AccountLinks";

const Stage = dynamic(() => import("@/components/Stage"), { ssr: false });

type Teacher = "leo" | "mia";
/** `hist`: what the next request sends as this line (a story's answer plus its beats), so a follow-up and "Yes" know what was told. */
type Line = { role: "visitor" | "teacher"; text: string; hist?: string };
type Phase = "checking" | "live" | "unavailable";
/** none: this browser has no speech recognition (Firefox), so no mic button. denied: the visitor blocked the mic. */
type Mic = "unknown" | "ok" | "none" | "denied";
const IDEAS: readonly string[] = STARTERS.map((s) => s.ask);
const randomId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : Math.random().toString(36).slice(2).padEnd(12, "x"));

function hasWebgl() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}

/**
 * The landing IS the classroom: the visitor picks Leo or Mia, then gets TASTE_MAX_TURNS live-feeling tries (voice when the
 * server offers it, a pretend picture on the chalkboard), then the paywall. Honesty: the page says when the live AI is
 * off; nothing is faked. The per-person count lives in a signed cookie on the server (a refresh does not reset it).
 */
/** What the next request sends as history: a story's teacher line carries its beats too (capped by the server). */
const historyOf = (lines: Line[]) => lines.slice(-4).map((l) => ({ role: l.role, text: (l.hist ?? l.text).slice(0, 280) }));
/** Every beat fits inside the server's per-line cap (storyHistory.ts), so part 2 knows what was already told. */
const digest = (reply: string, st: Story) => storyDigest(reply, st.beats.map((b) => b.text));
/** A "Yes" that has not been answered after this long gets the calm "taking too long" note and Yes / Not now again (scaled down only in test builds). */
const MORE_TIMEOUT_MS = 20_000;
/** The fixed motions of a story beat, by beat number: point at the board where the picture hangs, open hands, point again. Validated again by tasteMotion. */
const BEAT_MOTION = [{ pointAt: "board" }, { gesture: "open_hands" }, { pointAt: "board" }] as const;
/** In a time-travel scene there is no board to point at: the tutor waves on arrival (after the warp), then open hands, then a nod. */
const ERA_MOTION = [{ gesture: "wave" }, { gesture: "open_hands" }, { gesture: "nod" }] as const;
/** The tutor stays in the scene this long after the story ends, then the warp brings the classroom back. */
const ERA_LEAVE_MS = 1800;

/** Moves focus to the grown-up card only when it is the whole page state (a returning visitor). After a live answer the
 *  card is added below it and focus stays where the visitor is: a timer must not move focus (WCAG 3.2.1 / 2.2.1). */
function focusOnce(el: HTMLElement | null) { if (el && !el.dataset.focused) { el.dataset.focused = "1"; el.focus({ preventScroll: true }); } }

export default function ClassroomHero() {
  const [phase, setPhase] = useState<Phase>("checking");
  /** "Meet your tutor" (the hero button, or Try free in the top bar) swaps the two opening actions for the tutor picker, in place. */
  const [meet, setMeet] = useState(false);
  const chooseCard = useRef<HTMLDivElement>(null);
  /** The end of the field trip: back in the classroom, the headline asks "What would you ask?" and the tutor picker is in reach. */
  const [finale, setFinale] = useState(false);
  useEffect(() => {
    const on = (e: Event) => { const f = !!(e as CustomEvent<{ on: boolean }>).detail?.on; setFinale(f); if (f) setMeet(true); };
    window.addEventListener("gleeful:finale", on);
    return () => window.removeEventListener("gleeful:finale", on);
  }, []);
  /** A scene's "Ask Leo this, live" button: the question waits here until a tutor is picked, then it is sent to the live tutor (one free try). */
  const pendingAsk = useRef<{ q: string; who: Teacher } | null>(null);
  const [askTick, setAskTick] = useState(0);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ q?: string; who?: string }>).detail;
      setMeet(true);
      if (d?.q) { if (pendingAsk.current || busyRef.current) return; pendingAsk.current = { q: d.q, who: d.who === "mia" ? "mia" : "leo" }; setAskTick((n) => n + 1); } // a second tap while one is waiting or being answered is ignored: one question, one try
      else requestAnimationFrame(() => chooseCard.current?.focus({ preventScroll: true }));
    };
    window.addEventListener("gleeful:meet", on);
    return () => window.removeEventListener("gleeful:meet", on);
  }, []);
  // The tutors' heads follow the cursor or the last touch, and a tap gets one small reaction (TeacherActor reads fx.pointer / fx.nudge).
  useEffect(() => {
    const move = (e: PointerEvent) => { fx.pointer.x = (e.clientX / window.innerWidth) * 2 - 1; fx.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1); fx.pointer.at = performance.now(); };
    const down = (e: PointerEvent) => { move(e); fx.nudge++; };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerdown", down); };
  }, []);
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [used, setUsed] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const [webgl, setWebgl] = useState(false);
  const [glChecked, setGlChecked] = useState(false); // false until the browser has been asked about WebGL
  const [stageUp, setStageUp] = useState(false); // true once the 3D room has both tutors on screen
  useEffect(() => {
    const w = window as unknown as { __gleefulStageReady?: boolean };
    if (w.__gleefulStageReady) { setStageUp(true); return; }
    const up = () => setStageUp(true);
    window.addEventListener("gleeful:stage-ready", up);
    const t = setTimeout(up, 9000); // never leave the still up for good (the GLB fallback itself gives up at 8 s)
    return () => { window.removeEventListener("gleeful:stage-ready", up); clearTimeout(t); };
  }, []);
  const signedIn = useSignedIn();
  const [over, setOver] = useState(false);
  const id = useRef(randomId());
  const voice = useRef<TasteVoice | null>(null);
  const listen = useRef<Listening | null>(null);
  const [mic, setMic] = useState<Mic>("unknown");
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  /** The grown-up step: voice (mic, spoken replies, /api/voice) is off until a grown-up taps Yes. Typing never waits for it. */
  const [gate, setGate] = useState<Gate>("closed");
  const gateRef = useRef<Gate>("closed");
  const [asking, setAsking] = useState(false);
  const gateYes = useRef<HTMLButtonElement>(null);
  const micBtn = useRef<HTMLButtonElement>(null);
  /** The tutor's 2 tap answers from the last reply (validated again here), and what the visitor explored. */
  const [choices, setChoices] = useState<string[]>([]);
  const [topic, setTopic] = useState<string | null>(null);
  const lastTurn = useRef(false);
  /** The page is mounted. Checked after every await so nothing speaks, acts or sets a timer for a visitor who has left. */
  const alive = useRef(true);
  /** Set synchronously, so a mic result and a chip tap in the same tick cannot send two questions. */
  const busyRef = useRef(false);
  const pickedRef = useRef(false);
  const postCtl = useRef<AbortController | null>(null);
  const flash = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The paywall never waits longer than this for the tutor's last line to finish. */
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [busyNote, setBusyNote] = useState(false);
  /** A recorded file is playing right now (labelled as recorded, not live voice). */
  const [recorded, setRecorded] = useState(false);
  /** Which example shows in the empty box. Rotates while the box is empty (a bounded loop, never with reduced motion). */
  const [phIdx, setPhIdx] = useState(0);
  /** The story sequencer (src/lib/story/sequencer.ts). Its callbacks always call the LATEST functions below (api.current), so no stale closure. */
  const player = useRef<StoryPlayer | null>(null);
  const [play, setPlay] = useState<PlayState>(IDLE);
  const storyRef = useRef<{ story: Story; intro: string; topic: string | null } | null>(null);
  const [moreFail, setMoreFail] = useState<MoreFail | null>(null);
  const [soundNote, setSoundNote] = useState(false);
  const teacherRef = useRef<Teacher | null>(null);
  const api = useRef<{ prefetch: (t: string) => void; speak: (t: string, done: (spoke: boolean) => void) => { stop(): void } | null; beat: (i: number, part: 1 | 2) => void; intro: (part: 1 | 2) => void; state: (s: PlayState) => void }>({ prefetch: () => {}, speak: () => null, beat: () => {}, intro: () => {}, state: () => {} });
  /** The tutor stepped aside (to the desk) so the picture on the board is not hidden; walk back when the story ends. */
  const stepped = useRef(false);
  /** When the story last sent the tutor back to the middle. A new turn (a question, Stop, the mic) clears every queued motion, so for a few seconds after that the walk back is sent again in the new turn (a no-op if already there). */
  const homeAt = useRef(0);
  /** Phones and narrow windows: the story picture is a framed panel in the page (the 3D board is small there). */
  const [narrow, setNarrow] = useState(false);
  /** Time-travel scenes (docs/TIME_TRAVEL.md): allowed on this device (no WebGL / Save-Data / low-end / kill switch = cards). The era files module loads on first use. */
  const eraLeave = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quickRef = useRef(false);
  /** The visitor's last real question: part 2 ("Yes") is re-checked against it, since its own text is a fixed phrase. */
  const askedRef = useRef("");
  const waveT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eraOn = useSession((s) => !!s.eraStage);
  /** A 3D scene was used by the story that just played: after the warp back the card stays compact and the leftover picture card is gone (it would sit over the blackboard and Leo). */
  const [eraUsed, setEraUsed] = useState(false);
  const endStoryRef = useRef<() => void>(() => {});
  /** ?perf=1 only: when the last reply arrived / the last line ended, for the voice timing readout. */
  const replyAt = useRef(0);
  const lineEndAt = useRef(0);
  const [perfOn, setPerfOn] = useState(false);
  const [, setPerfTick] = useState(0);
  // Scene 6 (server-rendered) says "3 free tries when the live tutor is on"; when it is off, CSS swaps in the resting line.
  // "live" only while a question can really be asked (the tutor answers and a free try is left): the scenes' Ask buttons show only then.
  useEffect(() => { document.querySelector(".lp")?.setAttribute("data-taste", phase === "live" && (over || used >= TASTE_MAX_TURNS) ? "used" : phase); }, [phase, over, used]);
  useEffect(() => { fx.startFrame = "landing"; return () => { fx.startFrame = "learn"; }; }, []);
  // The sound engine ducks the music while the tutor speaks (event only; the speech players themselves are untouched).
  useEffect(() => { emitSpeaking(speaking); }, [speaking]);
  useEffect(() => () => emitSpeaking(false), []);
  useEffect(() => {
    const on = (e: Event) => { if (Number((e as CustomEvent<{ beat: number }>).detail?.beat) > 1) leaveBeatRef.current(); };
    window.addEventListener(BEAT_EVENT, on);
    return () => window.removeEventListener(BEAT_EVENT, on);
  }, []);
  useEffect(() => { const on = perfEnabled(window.location.search); enableVoicePerf(on); setPerfOn(on); return onPerfMark(() => setPerfTick((n) => n + 1)); }, []);
  const chooseRef = useRef<(quick: boolean) => void>(() => {});
  const sv = useSession((s) => s.storyVisual);
  /** While a 3D era scene is up, tell the camera how much of the canvas the card covers, so Leo is framed large in the free part above it (his face never under the card). */
  useEffect(() => {
    if (!eraOn) { fx.eraInset = 0; fx.eraTop = 0; return; }
    const upd = () => {
      const card = cardRef.current, cv = document.querySelector(".lp-class-stage canvas");
      if (!card || !cv) { fx.eraInset = 0; fx.eraTop = 0; return; }
      const tg = document.querySelector('[data-testid="era-label"]')?.getBoundingClientRect();
      const c = card.getBoundingClientRect(), v = cv.getBoundingClientRect();
      fx.eraInset = v.height > 0 ? Math.min(0.6, Math.max(0, (v.bottom - c.top + 14) / v.height)) : 0;
      fx.eraTop = v.height > 0 && tg ? Math.min(0.3, Math.max(0, (tg.bottom + 8 - v.top) / v.height)) : 0.08;
    };
    upd();
    const t = setInterval(upd, 250);
    window.addEventListener("resize", upd);
    return () => { clearInterval(t); window.removeEventListener("resize", upd); fx.eraInset = 0; fx.eraTop = 0; };
  }, [eraOn]);

  useEffect(() => {
    alive.current = true;
    player.current = new StoryPlayer({
      speak: (t, done) => api.current.speak(t, done),
      onBeat: (_b, i, part) => api.current.beat(i, part),
      onIntro: (_t, part) => api.current.intro(part),
      onState: (st) => api.current.state(st),
      prefetch: (t) => api.current.prefetch(t),
      set: (fn, ms) => setTimeout(fn, ms),
      clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    });
    // Test builds only: shorten the reading time of silent story steps so a browser run does not take minutes.
    if (process.env.NEXT_PUBLIC_TEST_HOOKS === "1" && /[?&]test=1(&|$)/.test(window.location.search)) {
      const q = /[?&]storyms=(0?\.\d+)/.exec(window.location.search);
      if (q) setTimeScale(Number(q[1]));
    }
    setWebgl(hasWebgl()); setGlChecked(true);
    const mq = window.matchMedia?.("(max-width: 899px)");
    const onMq = () => setNarrow(!!mq?.matches);
    onMq(); mq?.addEventListener?.("change", onMq);
    setMic(recognitionAvailable() ? "ok" : "none");
    const earlier = readGate(); // this browser session only; a hostile or missing value is "closed"
    gateRef.current = earlier; setGate(earlier);
    if (voiceAllowed(earlier)) { void probeVoice(); void loadVoices(); } // warm the voice list so the first spoken line is not late // no /api/voice request of any kind before a grown-up said yes
    const ctl = new AbortController();
    (async () => {
      try {
        const r = await fetch(TASTE_ENDPOINT, { cache: "no-store", credentials: "same-origin", signal: ctl.signal });
        const j = (await r.json()) as { available?: unknown; used?: unknown };
        const u = typeof j.used === "number" ? Math.max(0, Math.min(TASTE_MAX_TURNS, j.used)) : 0;
        setUsed(u);
        if (u >= TASTE_MAX_TURNS) setOver(true);
        setPhase(j.available === true || u >= TASTE_MAX_TURNS ? "live" : "unavailable");
      } catch { setPhase("unavailable"); }
    })();
    // Leaving the page (close, back/forward cache, a link away): stop speech and drop the pending question.
    const leave = () => { postCtl.current?.abort(); voice.current?.stop(); player.current?.interrupt(); };
    window.addEventListener("pagehide", leave);
    // Escape ends a story that is playing (or waiting for "Yes"): the picture stays, the sound stops, the tutor's ideas return. The grown-up card keeps its own Escape.
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && player.current?.active && !document.querySelector('[data-testid="grownup-gate"]')) { e.preventDefault(); if (player.current.state.phase === "choose") chooseRef.current(true); else endStoryRef.current(); } };
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      mq?.removeEventListener?.("change", onMq);
      alive.current = false;
      player.current?.interrupt(); player.current = null;
      window.removeEventListener("pagehide", leave);
      if (timer.current) clearTimeout(timer.current);
      if (maxTimer.current) clearTimeout(maxTimer.current);
      if (eraLeave.current) clearTimeout(eraLeave.current);
      if (waveT.current) clearTimeout(waveT.current);
      ctl.abort(); postCtl.current?.abort();
      voice.current?.stop(); voice.current = null; listen.current?.();
      session.closeScene(); session.tasteClose();
    };
  }, []);

  useEffect(() => {
    if (!teacher || text || busy || listening || lines.length > 0) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return; // static example, nothing moves
    let n = 0;
    const t = setInterval(() => { n++; setPhIdx((i) => (i + 1) % PLACEHOLDERS.length); if (n >= PLACEHOLDERS.length) clearInterval(t); }, 4200); // one full loop, then it rests on the first example
    return () => clearInterval(t);
  }, [teacher, text, busy, listening, lines.length]);

  /** Only the chosen tutor stays on stage. Status is set on the store directly: no lesson provider runs on the landing. */
  function pick(t: Teacher) {
    if (pickedRef.current) return; // a second tap in the same tick must not start a second greeting
    pickedRef.current = true;
    setTeacher(t);
    setTimeout(() => document.getElementById("class-q")?.focus({ preventScroll: true }), 50);
    session.setTasteLevel(tasteLevel); session.tasteOpen(t);
    // The tutor leads from the first second: a fixed greeting (caption always), a wave unless the visitor asked for less motion.
    // Sound only because of this tap (autoplay rules): a RECORDED file if we ship one (free, no gate), else the free browser voice
    // once a grown-up has switched voice on. A fixed line never spends ElevenLabs characters. No model call, not a try.
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) session.tasteActs({ gesture: "wave" });
    greet(t);
  }

  function greet(t: Teacher) {
    const src = GREETING_AUDIO[t];
    if (src && !mutedRef.current && alive.current) {
      // The file could not play (missing, blocked, no sound in 4 s): the caption stays and the browser voice takes over, once. A stopped or
      // replaced line never reaches onEnd (stop() is silent), so a mute or a new question cannot trigger the fallback or a double voice.
      let v: TasteVoice | null = null;
      v = startLine((ev) => playRecorded(src, {
        onStart: () => { setRecorded(true); ev.onStart(); },
        onEnd: (spoke) => { const mine = voice.current === v; setRecorded(false); ev.onEnd(spoke); if (!spoke && mine && alive.current) say(openerLine(t === "mia" ? "Mia" : "Leo"), t, true); },
      }));
      return;
    }
    say(openerLine(t === "mia" ? "Mia" : "Leo"), t, true);
  }

  /** Add the grown-up card BELOW the tutor's last answer. Nothing is removed or silenced by a timer (WCAG 2.2.1): the answer stays
   *  readable, and Stop / Mute stay while any sound still plays. */
  function showPaywall() {
    if (!alive.current) return;
    if (timer.current) clearTimeout(timer.current);
    if (maxTimer.current) clearTimeout(maxTimer.current);
    timer.current = maxTimer.current = null;
    setOver(true);
  }
  /** After the last answer: a short beat once the tutor has finished (or been stopped), so the tease is heard first. */
  function paywallSoon(ms: number) {
    if (!lastTurn.current || !alive.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(showPaywall, ms);
  }

  /** Call right AFTER anything that starts a new turn (tasteAsked, tasteStop): the new turn dropped every queued or running
   *  motion, so a story's walk to the desk, or the walk back to the middle just after a story, is sent again in the new turn. */
  function keepPlace() {
    if (stepped.current && player.current?.active) session.tasteMotion({ spot: "desk_side" });
    else if (Date.now() - homeAt.current < 6000) session.tasteMotion({ spot: "center" });
  }

  /** Silence the tutor (Stop button, mute, a new question, the mic). */
  function hush(interrupt: boolean) {
    cancelPrefetch(); // a held next beat is not wanted after Stop, mute or a new question
    const was = voice.current;
    voice.current = null;
    was?.stop();
    setSpeaking(false); setRecorded(false);
    if (interrupt) { session.tasteStop(); keepPlace(); }
    if (was && player.current?.active) player.current.voiceStopped(); // a story goes on by reading time, silently
    else if (was) paywallSoon(1500); // Stop pressed on the last answer: the visitor has heard enough
  }

  function say(reply: string, t: Teacher, browserOnly = false) {
    if (!alive.current) return;
    if (!voiceAllowed(gateRef.current) || mutedRef.current) { session.tasteSpeaking(false); return; } // silent until a grown-up says yes
    startLine((ev) => speakTaste(reply, t, ev, { browserOnly }));
  }

  /** Starts one spoken line (browser voice, ElevenLabs or a recorded file) and wires the shared callbacks. Only the latest line may change state. */
  function startLine(make: (ev: TasteVoiceEvents) => TasteVoice, after?: (spoke: boolean) => void): TasteVoice {
    const v: TasteVoice = make({
      onStart: () => {
        if (voice.current !== v) return;
        const now = performance.now();
        if (replyAt.current) { perfMark("reply to audio start", now - replyAt.current); replyAt.current = 0; } else if (lineEndAt.current) perfMark("gap between lines (audio end to next audio start)", now - lineEndAt.current);
        setSpeaking(true); session.tasteSpeaking(true);
      },
      onEnd: (spoke) => {
        if (voice.current !== v) return;
        lineEndAt.current = spoke ? performance.now() : 0;
        voice.current = null; setSpeaking(false); session.tasteSpeaking(false);
        if (after) after(spoke);
        if (!player.current?.active) paywallSoon(1500); // the tease has been heard (a story that is still going decides for itself, when it ends)
      },
    });
    voice.current = v;
    return v;
  }

  function toggleMute() {
    const m = !mutedRef.current;
    mutedRef.current = m;
    setMuted(m);
    if (m && voice.current) hush(true);
  }

  /** A grown-up's answer to the card. Yes switches voice on (today's behaviour); no keeps everything silent for the session. */
  function answerGate(accepted: boolean) {
    const g = decide(accepted);
    gateRef.current = g; setGate(g); setAsking(false);
    writeGate(g);
    if (accepted) { void probeVoice(); void loadVoices(); setMicNote(mic === "ok" ? "Voice is on. Tap the mic to talk, or keep typing." : "Voice is on. Replies will be spoken."); }
    else { hush(false); setMicNote("Voice stays off. You can type, or tap the mic if a grown-up wants to switch it on."); }
    setTimeout(() => { if (alive.current) (micBtn.current ?? document.getElementById("class-q"))?.focus({ preventScroll: true }); }, 30);
  }
  /** Opens the card (from the mic button or the voice button). Focus goes to the card because the visitor just asked for it. */
  function askGate() {
    setAsking(true); setMicNote(null);
    setTimeout(() => { if (alive.current) gateYes.current?.focus({ preventScroll: true }); }, 30);
  }

  /** Tap to talk: the browser's own speech-to-text (the same one the lesson uses). Tap again to finish. */
  function talk() {
    if (busyRef.current || busy || !teacher || used >= TASTE_MAX_TURNS || mic !== "ok") return;
    if (!voiceAllowed(gateRef.current)) { askGate(); return; } // no mic call before a grown-up says yes
    if (listening) { listen.current?.stop(); return; }
    player.current?.interrupt(); session.tasteVisual(null); leaveEra();
    if (voice.current) hush(true);
    setMicNote(null); setTrouble(false);
    setListening(true);
    session.tasteListening(true);
    keepPlace();
    listen.current = listenOnce({
      onStart: () => {},
      onInterim: (t) => setText(t.slice(0, TASTE_MAX_INPUT)),
      onFinal: (t) => {
        listen.current = null; setListening(false); session.tasteListening(false);
        const q = t.slice(0, TASTE_MAX_INPUT).trim();
        if (busyRef.current) return; // a chip was tapped in the same moment: that question is already on its way
        if (q) { setText(q); void send(q); } else setMicNote(`${name} didn't hear anything. Tap the mic and try again, or type.`);
      },
      onNothing: (reason) => {
        listen.current = null; setListening(false); session.tasteListening(false);
        if (reason === "denied") { setMic("denied"); setMicNote("The mic is blocked in this browser. You can type your question instead."); }
        else if (reason === "no-speech") setMicNote(`${name} didn't hear anything. Tap the mic and try again, or type.`);
        else if (reason === "error") setMicNote("The mic didn't work here. You can type your question instead.");
      },
    });
  }

  /** Brings the classroom back (the warp out). Always safe: with no scene on screen it does nothing. */
  function leaveEra() {
    if (waveT.current) { clearTimeout(waveT.current); waveT.current = null; }
    if (eraLeave.current) { clearTimeout(eraLeave.current); eraLeave.current = null; }
    session.tasteEra(null);
  }
  /** Starts loading this story's era files while the chooser is on screen. Never awaited: if they are not ready when the first beat comes, the story plays as cards. */
  function prepareEra(st: Story) {
    if (st.era && eraAllowed()) void prepareEraFiles(st.era);
  }

  async function send(raw: string) {
    const q = raw.trim();
    if (!q || busyRef.current || busy || !teacher || used >= TASTE_MAX_TURNS || !alive.current) return;
    busyRef.current = true;
    askedRef.current = q; player.current?.interrupt(); storyRef.current = null; session.tasteVisual(null); leaveEra(); setEraUsed(false); setMoreFail(null); setSoundNote(false); // a new question ends any story cleanly
    setBusy(true); setTrouble(false); setBusyNote(false); setMicNote(null); hush(false);
    if (listen.current) { listen.current(); listen.current = null; setListening(false); session.tasteListening(false); }
    if (voiceAllowed(gateRef.current) && elevenLandingAvailable()) primeAudio();
    session.tasteAsked(); // a new turn: the tutor nods and thinks; anything left from the last answer is dropped
    keepPlace(); // a story was interrupted: the walk back to the middle was dropped with the old turn, so it is sent again here
    const body: TasteRequest = { v: 1, tasteId: id.current, text: q, teacher, history: historyOf(lines) };
    const ctl = (postCtl.current = new AbortController());
    const askedAt = performance.now();
    try {
      const r = await askTaste(body, { signal: ctl.signal, alive: () => alive.current });
      if (!alive.current || r.kind === "aborted") return; // the visitor left: no speech, acts, board or timer
      if (r.kind === "reply") {
        replyAt.current = performance.now(); lineEndAt.current = 0; perfMark("ask to reply (network + server + model)", replyAt.current - askedAt);
        const { reply, left } = r.reply;
        // A story (beats + pause) is checked again here; anything wrong is simply the plain answer, never an error.
        const st = r.reply.mode === "story" ? parseStory(r.reply.beats, r.reply.pause, { allowPause: left > 0, era: r.reply.era, narrow: true, question: q }) : null;
        const tp = topicOk(r.reply.topic) ? r.reply.topic : st?.pause?.topic ?? null;
        setLines((l) => [...l, { role: "visitor", text: q }, { role: "teacher", text: reply, ...(st ? { hist: digest(reply, st) } : {}) }]);
        setUsed(TASTE_MAX_TURNS - left);
        setText(""); setBusyNote(false);
        setChoices(left > 0 && choicesOk(r.reply.choices) ? r.reply.choices : []); // the last try ends with a tease: no tap answers (ignored here even if sent)
        if (topicOk(r.reply.topic)) setTopic(r.reply.topic);
        const f = !st && r.reply.scene ? parseFrame(r.reply.scene) : null; // the browser re-checks: our own ids only (a story replaces the chalkboard picture)
        if (f?.ok) useSession.setState({ scene: { id: Date.now(), frame: f.frame } }); else session.closeScene();
        session.tasteActs({ gesture: r.reply.gesture, act: r.reply.act, board: r.reply.board }); // validated again here: own ids, this world's actions only
        lastTurn.current = left <= 0;
        if (st) { storyRef.current = { story: st, intro: reply, topic: tp }; prepareEra(st); player.current?.start(st, reply, 1, { choose: true }); } else say(reply, teacher);
        if (left <= 0) {
          const capMs = st ? 90_000 : 25_000; maxTimer.current = setTimeout(showPaywall, capMs); // the card is added at most this late, however slow the voice (the voice itself is never cut)
          if (!voice.current && !st) paywallSoon(5000); // voice off: time to read the tease (a story decides when it ends)
        }
      } else {
        session.tasteSpeaking(false);
        if (r.kind === "over") { setUsed(TASTE_MAX_TURNS); setOver(true); }
        else if (r.kind === "busy") setBusyNote(true);
        else setTrouble(true); // rate_limited or trouble
      }
    } finally {
      busyRef.current = false;
      if (postCtl.current === ctl) postCtl.current = null;
      if (alive.current) { setBusy(false); setTimeout(() => { if (alive.current) document.getElementById("class-q")?.focus({ preventScroll: true }); }, 60); }
    }
  }

  /** "Yes" at the pause: ask for the next part. It is a real question for the server, so it uses one try. Same guards as send(). */
  async function more() {
    if (busyRef.current || busy || !teacher || used >= TASTE_MAX_TURNS || !alive.current) return;
    if (!player.current?.yes()) return; // a second tap, or no pause on screen: nothing happens
    busyRef.current = true;
    setBusy(true); setMoreFail(null); setTrouble(false); setBusyNote(false); hush(false);
    session.tasteAsked();
    keepPlace();
    const body: TasteRequest = { v: 1, tasteId: id.current, text: MORE_ASK, teacher, history: historyOf(lines), more: true };
    const ctl = (postCtl.current = new AbortController());
    let slow = false;
    const guard = setTimeout(() => { slow = true; ctl.abort(); }, MORE_TIMEOUT_MS * timeScale);
    try {
      const r = await askTaste(body, { signal: ctl.signal, alive: () => alive.current });
      clearTimeout(guard);
      if (slow && alive.current && player.current?.state.phase === "waiting") { session.tasteSpeaking(false); setMoreFail("slow"); player.current.failed(); return; } // taking too long: calm note, Yes / Not now again (the server may still count it)
      if (!alive.current || r.kind === "aborted") return;
      if (r.kind === "reply") {
        const { reply, left } = r.reply;
        setUsed(TASTE_MAX_TURNS - left);
        const st = r.reply.mode === "story" ? parseStory(r.reply.beats, undefined, { allowPause: false, era: r.reply.era, narrow: true, ...(askedRef.current ? { question: askedRef.current } : {}) }) : null;
        const part2: Story = st ?? { beats: [] }; // an invalid story is just the plain answer
        const tp = storyRef.current?.topic ?? null;
        const ok = player.current?.loaded(part2, reply) ?? false; // false: the visitor moved on meanwhile; the late answer is not shown or spoken
        if (!ok) return;
        if (eraLeave.current) { clearTimeout(eraLeave.current); eraLeave.current = null; }
        if (part2.era && part2.era !== useSession.getState().eraStage?.era) { session.tasteEra(null); prepareEra(part2); } // another era: the warp out, then the warp into the new one at the first beat
        storyRef.current = { story: part2, intro: reply, topic: tp };
        setLines((l) => [...l, { role: "visitor", text: MORE_ASK }, { role: "teacher", text: reply, ...(st ? { hist: digest(reply, st) } : {}) }]);
        setChoices(left > 0 && choicesOk(r.reply.choices) ? r.reply.choices : []);
        session.tasteActs({ gesture: r.reply.gesture, act: r.reply.act, board: r.reply.board });
        lastTurn.current = left <= 0;
        if (left <= 0) maxTimer.current = setTimeout(showPaywall, 90_000);
      } else {
        session.tasteSpeaking(false);
        if (r.kind === "over") { setUsed(TASTE_MAX_TURNS); setOver(true); player.current?.notNow(); }
        else { setMoreFail(r.kind === "busy" ? "busy" : r.kind === "rate_limited" ? "rate" : typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "trouble"); player.current?.failed(); }
      }
    } finally {
      clearTimeout(guard);
      busyRef.current = false;
      if (postCtl.current === ctl) postCtl.current = null;
      if (alive.current) { setBusy(false); setTimeout(focusCard, 60); }
    }
  }
  /** After the visitor's own Yes / Not now: focus goes to the card (a named group, NOT the live caption, so the caption is announced once, by the live region). */
  function focusCard() { if (alive.current) cardRef.current?.focus({ preventScroll: true }); }
  /** "Not now", or Escape anywhere in the story: stop the sound and end it gracefully. The picture stays; the tutor's ideas come back. */
  function endStory() {
    if (!player.current?.active) return;
    postCtl.current?.abort(); // a pending "Yes" is dropped; a late answer is ignored
    cancelPrefetch(); // Not now / Escape: do not spend voice characters on a beat nobody will hear
    player.current.notNow();
    setTimeout(focusCard, 30);
  }

  /** The chooser's answer: full story or quick version (beat 1 only). Not a model call: no try is used. Never automatic. */
  function choose(quick: boolean) {
    quickRef.current = quick;
    const cur = storyRef.current;
    if (!cur || !player.current?.pick(quick)) return;
    if (quick) storyRef.current = { ...cur, story: quickOf(cur.story) };
    setTimeout(focusCard, 30);
  }
  chooseRef.current = choose;
  teacherRef.current = teacher;
  endStoryRef.current = endStory;
  /** Leaving the first beat (stage E, reviewer item): any speech stops and a story in progress ends, so nothing talks to a visitor who has scrolled away. Sound ducking and the 3D pause hang off the same event. */
  const leaveBeatRef = useRef<() => void>(() => {});
  leaveBeatRef.current = () => { if (voice.current) hush(true); player.current?.interrupt(); };
  api.current = {
    prefetch: (text) => {
      const t = teacherRef.current;
      if (!alive.current || !t || !voiceAllowed(gateRef.current) || mutedRef.current) return;
      prefetchTaste(text, t);
    },
    speak: (text, done) => {
      const t = teacherRef.current;
      if (!alive.current || !t) return null;
      if (!voiceAllowed(gateRef.current) || mutedRef.current) { session.tasteSpeaking(false); return null; }
      return startLine((ev) => speakTaste(text, t, ev), (spoke) => { if (!spoke) setSoundNote(true); done(spoke); });
    },
    intro: (part) => { if (part === 2) session.tasteMotion({ gesture: "nod" }); },
    beat: (i) => {
      const cur = storyRef.current, b = cur?.story.beats[i];
      if (!cur || !b) return;
      session.tasteVisual({ visual: b.visual, card: cardCaption(b, cur.topic) }); // always kept: if the 3D scene is not available (or drops out), these cards are what shows
      if (eraLeave.current) { clearTimeout(eraLeave.current); eraLeave.current = null; }
      // A 3D era scene only when the device allows it, the files are READY now (never wait) and nothing blocked it this session.
      const shot = cur.story.era && eraReady(cur.story.era) ? eraShotFor(cur.story, i) : null;
      if (shot) {
        session.tasteEra({ ...shot, quick: quickRef.current }); setEraUsed(true);
        if (i === 0) { if (waveT.current) clearTimeout(waveT.current); waveT.current = setTimeout(() => { waveT.current = null; if (alive.current && useSession.getState().eraStage) session.tasteMotion(ERA_MOTION[0]); }, quickRef.current ? 900 : 1700); } // the wave comes after the warp, not inside it
        else session.tasteMotion(ERA_MOTION[i % ERA_MOTION.length]);
        return;
      }
      if (!stepped.current) { stepped.current = true; session.tasteMotion({ spot: "desk_side" }); }
      session.tasteMotion(BEAT_MOTION[i % BEAT_MOTION.length]);
    },
    state: (s) => {
      setPlay(s);
      if (voice.current) { const was = voice.current; voice.current = null; was.stop(); setSpeaking(false); session.tasteSpeaking(false); } // the sequencer stopped a line: no stale "speaking"
      if (s.phase === "pause" && !s.failed) { const q = storyRef.current?.story.pause?.question; const t = teacherRef.current; if (q && t) say(q, t); }
      if ((s.phase === "done" || s.phase === "idle") && useSession.getState().eraStage) { if (eraLeave.current) clearTimeout(eraLeave.current); eraLeave.current = setTimeout(() => { eraLeave.current = null; if (alive.current && !player.current?.active) { session.tasteEra(null); session.tasteVisual(null); } }, ERA_LEAVE_MS); }
      if ((s.phase === "done" || s.phase === "idle") && stepped.current) { stepped.current = false; homeAt.current = Date.now(); session.tasteMotion({ spot: "center" }); }
      if (s.phase === "done" || s.phase === "idle") paywallSoon(1500); // the story is over: now the last-try card may follow
    },
  };

  const last = [...lines].reverse().find((l) => l.role === "teacher");
  const name = teacher === "mia" ? "Mia" : teacher === "leo" ? "Leo" : null;
  const storyOn = isActive(play);
  // A question handed over by a scene button: pick the tutor if none is picked yet, then send it once the live tutor is ready.
  useEffect(() => {
    const a = pendingAsk.current;
    if (!a || phase === "checking") return;
    if (phase !== "live" || over || used >= TASTE_MAX_TURNS) { pendingAsk.current = null; return; } // the break note or the grown-ups card is already on screen
    if (!teacher) { pick(a.who); return; }
    if (busy) return;
    pendingAsk.current = null;
    void send(a.q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askTick, phase, teacher, over, busy, used]);
  const cur = storyRef.current;
  /** What the caption shows while a story is on: the short answer, then each beat, then the pause question. Plain answers use `last`. */
  const caption: { id: string; text: string } | null =
    play.phase === "intro" ? (cur ? { id: "taste-reply", text: cur.intro } : null)
    : play.phase === "choose" ? { id: "story-choose-q", text: cur && soberTopic(cur.story.beats.map((b) => b.text).join(" ")) ? CHOOSE_ASK_SOBER : CHOOSE_ASK }
    : play.phase === "beat" ? { id: "story-caption", text: cur?.story.beats[play.idx]?.text ?? "" }
    : play.phase === "pause" || play.phase === "waiting" ? { id: "story-pause-q", text: cur?.story.pause?.question ?? "" }
    : play.phase === "done" ? (play.stopped ? { id: "story-closer", text: STORY_CLOSER } : { id: "story-caption", text: cur?.story.beats[cur.story.beats.length - 1]?.text ?? cur?.intro ?? "" })
    : null;
  /** In a 3D scene the question box, mic and Ask fold away while the story plays (Next, sound and the pause buttons stay): the card is short, so Leo and the props stay in view. They return when the story ends. */
  const eraBeats = eraOn && (play.phase === "intro" || play.phase === "beat" || play.phase === "pause" || play.phase === "waiting");
  const vdef = sv ? visualById(sv.visual) : undefined;

  return (
    <>
    {/* The classroom canvas: the first and last frame of the field trip (trip/FieldTrip.tsx). Pinned with the rest of the stage when the page
     *  is pinned (.lp-pin); the scroll position moves its camera to the chalkboard (fx.tripDolly). Decorative: the words are in the section below. */}
    <div className="lp-onestage" aria-hidden data-testid="stage-layer">
      <div className="lp-class-stage">
        {/* No "Getting your tutor ready" pill here: the still of the room already shows both tutors until the 3D room takes over. */}
        {webgl ? <Stage flash={flash} loadingNote={false} /> : glChecked && (
          // No 3D on this device: the same rendered still of the room with today's Leo and Mia (12 Dec 2026), not the old flat drawing.
          <div className="lp-class-still">
            <picture className="lp-class-still-pic">
              <source media="(max-aspect-ratio: 9/10)" srcSet="/assets/landing/classroom-m.webp" />
              <img src="/assets/landing/classroom-d.webp" alt="" width={3240} height={1080} decoding="async" data-testid="class-still" />
            </picture>
          </div>
        )}
        {/* Until the 3D room has both tutors drawn, a still of that very room (not the cartoon poster), so the page does not flash a different picture first. */}
        {(!glChecked || webgl) && (
          <picture className={stageUp ? "lp-class-shot is-gone" : "lp-class-shot"}>
            <source media="(max-aspect-ratio: 9/10)" srcSet="/assets/landing/classroom-m.webp" />
            <img src="/assets/landing/classroom-d.webp" alt="" width={3240} height={1080} fetchPriority="high" decoding="async" data-testid="class-shot" />
          </picture>
        )}
        <div ref={flash} className="flash" aria-hidden />
      </div>
    </div>
    <section id="beat-hello" data-beat-n="1" className={eraOn || eraUsed ? "lp-class lp-sec lp-class-era" : "lp-class lp-sec"} aria-labelledby="class-h">
      {perfOn && (
        <div aria-hidden="true" data-testid="voice-perf" style={{ position: "fixed", left: 4, top: 4, zIndex: 60, maxWidth: "min(330px, calc(100vw - 8px))", padding: "3px 6px", borderRadius: 6, background: "rgba(20,33,61,.78)", color: "#fff", font: "11px/1.35 ui-monospace, monospace", pointerEvents: "none" }}>
          {perfMarks().length ? perfMarks().map(([k, v]) => <div key={k}>{k}: {v} ms</div>) : <div>voice timing: ask a question</div>}
          <div style={{ opacity: 0.8 }}>measured on this device</div>
        </div>
      )}
      <div className="lp-class-ui">
        {/* Scene 1 intro: the headline and the one thing to do (pick a tutor, or the resting note) read as one block.
         *  Desktop: one soft panel in the right-hand column, clear of Leo, Mia and the rug. Phone: display:contents, so the
         *  headline stays at the top and the card at the bottom, as before. The chat and paywall states keep their own layout. */}
        <div className={!teacher && !over ? "lp-intro lp-intro-card" : "lp-intro"}>
          <div className="lp-class-head">
            <BounceText as="h1" id="class-h" className="lp-class-h" text={name ? `Ask ${name} a question.` : finale ? FINALE_COPY.h : HERO_H1} />
            {!name && <p className="lp-class-sub">{HERO_COPY.line}</p>}
          </div>
          {!teacher && !over && !meet && (
            <div className="lp-hero-acts" data-testid="hero-actions">
              <button type="button" className="lp-btn lp-btn-main lp-hero-meet" onClick={() => setMeet(true)} data-testid="hero-meet">{HERO_COPY.meet}</button>
              <a className="lp-hero-explore" href="#trip-egypt" data-trip-go="egypt" data-testid="hero-explore">{HERO_COPY.explore} <Icon name="arrowDown" size={18} /></a>
            </div>
          )}
          <noscript>
            <div className="lp-card lp-rest" data-testid="taste-nojs">
              <p className="lp-rest-h">Asking needs JavaScript</p>
              <p>Leo and Mia answer in your browser, so turn on JavaScript to ask a question. You can still scroll down to see what they do.</p>
            </div>
          </noscript>
          {meet && phase === "checking" && !teacher && !over && <p className="lp-wait" role="status" data-testid="hero-checking">Finding Leo and Mia…</p>}
          {meet && phase === "unavailable" && (
            <div className="lp-card lp-rest" data-testid="taste-unavailable">
              <p className="lp-rest-h"><Icon name="moonStars" size={22} /> Leo and Mia are on a short break</p>
              <p>Come back soon to ask them your question.</p>
            </div>
          )}
          {meet && phase === "live" && !over && !teacher && (
            <div className="lp-card" data-testid="choose-teacher" ref={chooseCard} tabIndex={-1}>
              <p className="lp-tag lp-tag-live"><span aria-hidden className="lp-dot" /> Live AI tutor · {TASTE_MAX_TURNS} free tries, no card needed</p>
              <p>{CHOOSE_LINE}</p>
              <div className="lp-pick">
                <button type="button" className="lp-btn lp-btn-main" onClick={() => pick("leo")} data-testid="pick-leo">Leo</button>
                <button type="button" className="lp-btn lp-btn-main" onClick={() => pick("mia")} data-testid="pick-mia">Mia</button>
              </div>
            </div>
          )}
        </div>

        {sv && (!webgl || narrow) && !eraOn && phase === "live" && teacher && <StoryFlat shown={sv} flat={!webgl} />}
        {eraOn && <EraTag className="lp-era-tag" />}

        {phase === "live" && teacher && (!over || lines.length > 0) && (
          <div className="lp-card" data-testid="taste-live" ref={cardRef} tabIndex={-1} role="group" aria-label={`Talking with ${name}`}>
            <div className={storyOn || play.phase === "done" ? "lp-say lp-say-story" : "lp-say"} aria-live="polite" aria-atomic="true">
              {busy ? <p data-testid="taste-thinking" className="lp-wait">{name} is thinking…</p>
                : caption && caption.text ? <p key={`${play.gen}-${caption.id}`} className="lp-cap-in" data-testid={caption.id}><b>{name}:</b> {caption.text}</p>
                : last ? <p data-testid="taste-reply"><b>{name}:</b> {last.text}</p>
                : <p className="lp-greet" data-testid="taste-opener">{openerLine(name ?? "your tutor")}</p>}
              {recorded && !busy && !last && <p className="lp-greet-note" data-testid="greeting-note">Recorded greeting, not live voice.</p>}
            </div>
            {sv && vdef && (
              <div className="lp-visual-row">
                {!eraOn && <p className="lp-fine-print" data-testid="story-visual-label">{vdef.label}<span className="lp-sr"> Showing {vdef.name}.</span></p>}
                {cur && (play.phase === "beat" || play.phase === "pause") && (
                  <span className="lp-beats" aria-hidden data-testid="story-dots">
                    {cur.story.beats.map((_, i) => <span key={i} className={i < play.idx || play.phase === "pause" ? "lp-beat lp-beat-done" : i === play.idx ? "lp-beat lp-beat-now" : "lp-beat"} />)}
                  </span>
                )}
              </div>
            )}
            {soundNote && storyOn && <p className="lp-fine-print" data-testid="story-sound-note">{SOUND_NOTE}</p>}
            {play.phase === "choose" && !busy && (
              <div className="lp-pause" role="group" aria-label="How much would you like to hear?" data-testid="story-choose">
                <div className="lp-pause-btns">
                  <button type="button" className="lp-btn lp-btn-main lp-yes" onClick={() => choose(false)} data-testid="story-full">Full story</button>
                  <button type="button" className="lp-btn lp-btn-soft" onClick={() => choose(true)} data-testid="story-quick">Quick version</button>
                </div>
                <p className="lp-fine-print" data-testid="story-choose-note">{CHOOSE_NOTE}</p>
              </div>
            )}
            {play.phase === "waiting" && (
              <div className="lp-pause lp-pause-wait" data-testid="story-waiting">
                <p className="lp-fine-print">{WAITING_NOTE}</p>
                <button type="button" className="lp-btn lp-btn-soft" onClick={endStory} data-testid="story-no-wait">Not now</button>
              </div>
            )}
            {play.phase === "pause" && !busy && (
              <div className="lp-pause" role="group" aria-label="Keep going with the story?" data-testid="story-pause">
                <div className="lp-pause-btns">
                  <button type="button" className="lp-btn lp-btn-main lp-yes" onClick={() => void more()} data-testid="story-yes">Yes, tell me more</button>
                  <button type="button" className="lp-btn lp-btn-soft" onClick={endStory} data-testid="story-no">Not now</button>
                </div>
                <p className="lp-fine-print" data-testid="story-try-note">{tryNote(Math.max(0, TASTE_MAX_TURNS - used))}</p>
                {moreFail && <p className="lp-taste-err" role="status" data-testid="story-more-fail">{moreFailCopy(moreFail, name ?? "Your tutor")}</p>}
              </div>
            )}
            {/* One wrapping row: voice controls, then starter ideas (before the first question only) or the tutor's own 2 answers. Keeps the card short on phones. */}
            {(() => {
              const c = tapChips({ used, asked: lines.length, choices: storyOn ? [] : choices, ideas: IDEAS, last: used >= TASTE_MAX_TURNS });
              const nextBtn = (play.phase === "intro" || play.phase === "beat") && !busy;
              const on = voiceAllowed(gate);
              const voiceRow = recorded || muted || (on && (speaking || (lines.length > 0 && !over))); // a recording playing, or the visitor muted: the control (and its way back) stays; after the tries only while sound plays
              const gateBtn = !on && used < TASTE_MAX_TURNS && !asking && !recorded && !muted && play.phase !== "pause"; // Mute voice exists only once voice is on; until then this button explains and asks
              if (!c.items.length && !voiceRow && !gateBtn && !nextBtn) return null;
              return (
                <div className="lp-taste-actions">
                  {nextBtn && <button type="button" className="lp-btn lp-btn-soft" onClick={() => player.current?.next()} data-testid="story-next">Next</button>}
                  {speaking && <button type="button" className="lp-btn lp-btn-soft" onClick={() => hush(true)} data-testid="taste-stop">Stop talking</button>}
                  {gateBtn && <button type="button" className="lp-btn lp-btn-soft lp-mute" onClick={askGate} data-testid="taste-voice-ask"><svg viewBox="0 0 24 24" aria-hidden width="18" height="18"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>Turn on sound</button>}
                  {voiceRow && (
                    <button type="button" className="lp-btn lp-btn-soft lp-mute" aria-pressed={muted} onClick={toggleMute} data-testid="taste-mute">
                      <svg viewBox="0 0 24 24" aria-hidden width="18" height="18"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />{muted ? <path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /> : <path d="M16 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}</svg>
                      Mute voice
                    </button>
                  )}
                  {voiceRow && muted && <span className="lp-voice-state" data-testid="voice-off">Voice is off</span>}
                  {c.items.length > 0 && (
                    <div className={c.kind === "ideas" ? "lp-chips lp-chips-quiet" : "lp-chips"} role="group" aria-label={c.kind === "ideas" ? "Sample question" : `Answer ${name}`} data-testid={c.kind === "ideas" ? "taste-chips" : "taste-choices"}>
                      {c.kind === "ideas" && <span className="lp-try" aria-hidden>Not sure? Try</span>}
                      {c.items.map((i) => <button key={i} type="button" className="lp-chip" disabled={busy || listening} onClick={() => void send(i)}>{i}</button>)}
                    </div>
                  )}
                </div>
              );
            })()}
            {used < TASTE_MAX_TURNS && !(eraBeats && !asking) && (
              <>
              <form className="lp-taste-row" aria-busy={busy} onSubmit={(e) => { e.preventDefault(); void send(text); }}>
                <label className="lp-sr" htmlFor="class-q">Your question</label>
                <input id="class-q" className="lp-taste-input" type="text" autoComplete="off" enterKeyHint="send" maxLength={TASTE_MAX_INPUT}
                  value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? "Listening…" : lines.length === 0 ? PLACEHOLDERS[phIdx] : `Ask ${name} another question…`} disabled={busy || listening} />
                {mic === "ok" && (
                  <button type="button" ref={micBtn} className={listening ? "lp-btn lp-btn-main lp-mic lp-mic-on" : "lp-btn lp-btn-main lp-mic"} onClick={talk} disabled={busy}
                    aria-label={listening ? "Stop listening and send" : `Talk to ${name}`} data-testid="taste-mic">
                    <svg viewBox="0 0 24 24" aria-hidden width="22" height="22"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z" fill="currentColor" /><path d="M6 11a6 6 0 0 0 12 0M12 17v4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                  </button>
                )}
                <button className="lp-btn lp-btn-main" type="submit" disabled={busy || listening || !text.trim()}>Ask</button>
              </form>
              {asking && !voiceAllowed(gate) && (
                <div className="lp-gate" role="group" aria-labelledby="gate-h" data-testid="grownup-gate" onKeyDown={(e) => { if (e.key === "Escape") answerGate(false); }}>
                  <p id="gate-h" className="lp-gate-h">Sound and the mic are for grown-ups to switch on.</p>
                  <p>Is a grown-up with you? This is a light check, not age verification. Typing works without it.</p>
                  <p className="lp-fine-print">{mic === "ok" ? "If you switch voice on, your browser sends your voice to its own speech service (Google, Microsoft or Apple) to turn it into text. " : ""}Spoken replies use our voice partner. {mic === "ok" ? "We never receive or keep a recording of your voice." : ""}</p>
                  <div className="lp-gate-btns">
                    <button type="button" ref={gateYes} className="lp-btn lp-btn-main" onClick={() => answerGate(true)} data-testid="gate-yes">Yes, a grown-up is here</button>
                    <button type="button" className="lp-btn lp-btn-main" onClick={() => answerGate(false)} data-testid="gate-no">Keep it silent</button>
                  </div>
                </div>
              )}
              <p className="lp-sr" role="status">{listening ? `Listening. Say your question, then tap the mic again.` : ""}</p>
              {micNote && <p className={/^Voice (is on|stays off)/.test(micNote) ? "lp-taste-err lp-note-calm" : "lp-taste-err"} role="status" data-testid="taste-mic-note">{micNote}</p>}
              </>
            )}
            <div className="lp-taste-meta">
              <p className="lp-count" data-testid="taste-count">
                <span className="lp-pips" aria-hidden>{Array.from({ length: TASTE_MAX_TURNS }, (_, i) => <span key={i} className={i < used ? "lp-pip lp-pip-on" : "lp-pip"} />)}</span>
                <span>{used === 0 ? `${TASTE_MAX_TURNS} free tries` : `${used} of ${TASTE_MAX_TURNS} used`}</span>
              </p>
              <p className="lp-fine-print">It&apos;s an AI and can be wrong. Please don&apos;t type or say private details.</p>
              {mic === "ok" && used < TASTE_MAX_TURNS && voiceAllowed(gate) && <p className="lp-fine-print" data-testid="taste-mic-disclosure">Mic: your browser sends your voice to its maker (Google, Microsoft or Apple) to turn it into text. We only get the text.</p>}
            </div>
            {busyNote && <p className="lp-taste-err" role="status">Lots of people are asking right now. Please try again in a little while.</p>}
            {trouble && <p className="lp-taste-err" role="status" data-testid="taste-trouble">{typeof navigator !== "undefined" && navigator.onLine === false ? "The internet seems to be off. Check it, then tap Ask again. Your question is still in the box." : `${name} couldn't answer just now. That's on us, not you. Tap Ask to try again in a moment.`}</p>}
          </div>
        )}

        <p className="lp-sr" role="status">{over && lines.length > 0 ? "Your free tries are used. A note for grown-ups follows." : ""}</p>
        {(over || signedIn) && (() => {
          const p = paywallCopy(name, topic);
          // A family that is signed in (on a trial or a plan) is not being sold anything: one big button back to their classroom
          // (Kiko, 11 Dec 2026). /learn then asks who is learning when the family has more than one child, and goes straight to
          // "pick Leo or Mia" when there is one.
          if (signedIn) return (
            <div className="lp-card lp-paywall lp-paywall-back" data-testid="paywall" data-signed-in="1" role="region" aria-label="Back to your classroom" tabIndex={-1} ref={lines.length === 0 ? focusOnce : undefined}>
              <p className="lp-tag">Welcome back</p>
              <h2 className="lp-paywall-h" data-testid="paywall-h">Your classroom is ready.</h2>
              <a className="lp-btn lp-btn-main lp-btn-big" href="/learn" data-testid="start-trial">Back to classroom</a>
            </div>
          );
          return (
            <div className="lp-card lp-paywall" data-testid="paywall" role="region" aria-label="For grown-ups: keep learning" tabIndex={-1} ref={lines.length === 0 ? focusOnce : undefined}>
              <p className="lp-tag">For grown-ups</p>
              <h2 className="lp-paywall-h" data-testid="paywall-h">{p.heading}</h2>
              <p>{p.body}</p>
              <a className="lp-btn lp-btn-main" href="/sign-in" data-testid="start-trial">Start 7-day free trial</a>
              <p className="lp-fine-print lp-paywall-money"><b className="lp-trial-note" data-testid="paywall-trial-note"><Icon name="lock" size={16} /> {TRIAL_LINE}</b></p>
              <a className="lp-link" href="/pricing">See pricing</a>
            </div>
          );
        })()}
      </div>
      <div className="lp-board" aria-live="polite"><StoryPanel /></div>
    </section>
    </>
  );
}
