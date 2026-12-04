import { SoundEngine, type Deps } from "./engine";
import type { SoundId } from "./config";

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
