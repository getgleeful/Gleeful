import { SoundEngine, type Deps } from "./engine";
import type { SoundId } from "./config";
import { voiceStemFor, VOICE_STEMS } from "./voice";

/** The real browser wiring. The engine is created on first use in the browser (never on the server, never on /learn). */
function browserDeps(): Deps {
  const mem = new Map<string, string>();
  return {
    createContext: () => {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      return C ? (new C({ latencyHint: "playback" }) as unknown as ReturnType<Deps["createContext"]>) : null;
    },
    fetchBuffer: async (url) => {
      const r = await fetch(url, { credentials: "same-origin" });
      if (!r.ok) throw new Error(`audio ${r.status}`);
      return r.arrayBuffer();
    },
    storage: {
      get: (k) => { try { return window.localStorage.getItem(k); } catch { return mem.get(k) ?? null; } },
      set: (k, v) => { mem.set(k, v); try { window.localStorage.setItem(k, v); } catch { /* in memory */ } },
    },
    canPlayOgg: () => { try { return new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== ""; } catch { return false; } },
    reducedMotion: () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    saveData: () => !!(navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData,
    schedule: (fn, ms) => window.setTimeout(fn, ms),
    now: () => performance.now(),
  };
}

let engine: SoundEngine | null = null;
export function getSoundEngine(): SoundEngine {
  if (!engine) engine = new SoundEngine(browserDeps());
  return engine;
}
/** An effect from anywhere on the landing (no-op on the server or before the first click). */
export function playSfx(id: SoundId) { if (typeof window !== "undefined") getSoundEngine().play(id); }
export { SoundEngine } from "./engine";
/** A tutor's speech bubble now shows this line: if there is a recording of it, play it (no-op on the server, before the first tap, with sound off, or for a line with no clip). */
export function speakLine(text: string, deliberate = false) {
  if (typeof window === "undefined") return;
  const stem = voiceStemFor(text);
  if (stem) getSoundEngine().speak(stem, deliberate);
}
/** Stop the recorded line that is playing (a note was closed). */
export function stopLine() { if (typeof window !== "undefined") getSoundEngine().stopVoice(); }
/** The recorded lines' file names, for the landing's pre-download. */
export const voiceStems = VOICE_STEMS;
