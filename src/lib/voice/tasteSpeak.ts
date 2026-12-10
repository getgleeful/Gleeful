/**
 * The landing taste's voice: speaks one tutor reply aloud. Browser only.
 *
 * - The ONLY voice is the tutor's own (ElevenLabs). The computer's built-in voice is never used (10 Dec 2026). With no
 *   tutor voice for a line (no pool, refusal, error, `browserOnly`), the line ends with no sound and the caller shows the words.
 * - ElevenLabs first when the server offers the landing pool (`elevenLandingAvailable()`; founder decision 21 Nov:
 *   at most 5,000 characters a day across all landing visitors, plus the per-address bucket, through /api/voice and
 *   all its guards).
 * - The mouth follows a loudness-like envelope while sound is playing (re-synced on each word boundary). It is NOT lip
 *   sync. If the voice never starts, the mouth does not move: no pretend speech.
 * - stop() silences everything; no callback fires after stop().
 */
import type { TeacherId } from "@/lib/teacher/rig";
import { elevenLandingAvailable, chunkText, speakElevenLine, type ElevenLine } from "./elevenSpeak";
import { prefetchEleven, type Prefetched } from "./elevenPlayer";
import { ttsAvailable } from "./speech";

/** The next story beat's audio, fetched while the current beat plays (ElevenLabs landing pool only; one line at a time). */
let warm: { text: string; teacher: TeacherId; h: Prefetched } | null = null;
export function cancelPrefetch() { warm?.h.cancel(); warm = null; }
/** Starts fetching `text` now so the next line can start without waiting for the voice server. Does nothing without ElevenLabs, for a long line, or for the same line twice. */
export function prefetchTaste(text: string, teacher: TeacherId): void {
  const code = elevenLandingAvailable();
  if (!code || !text.trim()) return;
  if (warm && warm.text === text && warm.teacher === teacher) return;
  if (chunkText(text).length !== 1) return;
  cancelPrefetch();
  warm = { text, teacher, h: prefetchEleven(text, teacher, code) };
}

let speaking = false;
let t0 = 0;
let seq = 0;

/** 0..1 mouth level right now (0 when silent). */
export function tasteLevel(): number {
  if (!speaking) return 0;
  const t = (performance.now() - t0) / 1000;
  return (0.045 + 0.1 * Math.abs(Math.sin(t * Math.PI * 5))) * Math.max(0.35, 1 - t * 0.9);
}

export interface TasteVoice { stop(): void }
export interface TasteVoiceEvents {
  /** First real sound. */
  onStart(): void;
  /** Finished, failed or never started (spoke = false: no sound was played). */
  onEnd(spoke: boolean): void;
}

/** A voice can be stuck (some Android voices never fire onstart). After this long with no sound, give up quietly. */
export const START_GUARD_MS = 4000;

/**
 * `browserOnly`: never ElevenLabs (fixed lines such as the opener must not spend pool characters).
 * Callbacks are NEVER called before this function returns (a caller's `const v = speakTaste(...)` is safe to read inside
 * onStart/onEnd): the "no speech synthesis at all" path ends in a microtask.
 */
export function speakTaste(text: string, teacher: TeacherId, ev: TasteVoiceEvents, opts: { browserOnly?: boolean } = {}): TasteVoice {
  const my = ++seq;
  const timers: ReturnType<typeof setTimeout>[] = [];
  let eleven: ElevenLine | undefined;
  let began = false;
  let done = false;
  const live = () => my === seq && !done;
  const begin = () => { if (!live() || began) return; began = true; speaking = true; t0 = performance.now(); ev.onStart(); };
  const end = () => { if (!live()) return; done = true; speaking = false; timers.forEach(clearTimeout); ev.onEnd(began); };

  // No computer voice, ever (Kiko, 10 Dec 2026: "remove other voices so we're fully safe"). A line the tutor's voice cannot play ends
  // with no sound (onEnd(false)); the caller shows the words and its "sound" note.
  const browser = (_line: string) => { queueMicrotask(end); };

  const code = opts.browserOnly ? null : elevenLandingAvailable();
  if (code) {
    let fellBack = false;
    const fallback = (rest: string) => { if (!live() || fellBack) return; fellBack = true; eleven?.stop(); browser(rest); };
    timers.push(setTimeout(() => { if (!began) fallback(text); }, 10_000));
    const pre = warm && warm.text === text && warm.teacher === teacher ? warm.h : undefined;
    if (pre) warm = null; else cancelPrefetch(); // a different line is starting: a held one is no longer wanted
    eleven = speakElevenLine(text, teacher, code, {
      onFirstSound: begin,
      onEnd: end,
      onFail: (spokeAny, rest) => { if (spokeAny && !rest.trim()) end(); else fallback(rest); },
    }, pre);
  } else browser(text);

  return {
    stop() {
      if (my !== seq) return;
      seq++;
      speaking = false;
      timers.forEach(clearTimeout);
      eleven?.stop();
      try { if (ttsAvailable()) window.speechSynthesis.cancel(); } catch {}
    },
  };
}

/**
 * Recorded lines: files we ship ourselves (same origin, `media-src 'self'`). Free, nothing is sent anywhere, so no grown-up
 * step and no spend. Same contract as speakTaste: callbacks only after sound really started / the line ended; stop() is silent.
 * Call from a tap handler (autoplay rules). `onEnd(false)` when it could not play (blocked, missing file, 4 s with no sound).
 */
export function playRecorded(src: string, ev: TasteVoiceEvents): TasteVoice {
  const my = ++seq;
  let done = false, began = false;
  const live = () => my === seq && !done;
  let a: HTMLAudioElement | null = null;
  const end = () => { if (!live()) return; done = true; speaking = false; clearTimeout(guard); ev.onEnd(began); };
  const guard = setTimeout(() => { if (!began) { try { a?.pause(); } catch {} end(); } }, START_GUARD_MS);
  try {
    a = new Audio(src);
    a.onplaying = () => { if (!live() || began) return; began = true; speaking = true; t0 = performance.now(); ev.onStart(); };
    a.onended = end; a.onerror = end;
    void a.play().catch(end);
  } catch { queueMicrotask(end); }
  return {
    stop() {
      if (my !== seq) return;
      seq++; speaking = false; clearTimeout(guard);
      try { a?.pause(); } catch {}
    },
  };
}
