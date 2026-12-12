/**
 * Plays ElevenLabs speech as it arrives. /api/voice streams raw 16-bit mono PCM; each chunk is converted and queued
 * on a Web Audio clock, so sound can start before the whole line has downloaded. Browser only.
 *
 * What the timing means: `firstSoundMs` is an ESTIMATE of when audio was queued: it runs from the moment this function was called until the first queued sample
 * is due to play. It includes our server and ElevenLabs. It does NOT include the phone's own speaker/Bluetooth delay,
 * and it is not the "child stops talking" timer (that one starts at the end of the child's speech).
 */
import { TESTER_HEADER } from "@/lib/brain/tester";
import { LANDING_VOICE, PUBLIC_VOICE, ELEVEN_ENDPOINT, ELEVEN_RATE_HEADER, ELEVEN_SAMPLE_RATE, type ElevenTeacher } from "@/lib/tts/elevenVoices";

/** 16-bit little-endian PCM bytes to floats in -1..1. An odd trailing byte is returned so it can lead the next chunk. */
export function pcm16ToFloat32(bytes: Uint8Array, carry: number | null = null): { samples: Float32Array; rest: number | null } {
  let src = bytes;
  if (carry !== null) { const m = new Uint8Array(bytes.length + 1); m[0] = carry; m.set(bytes, 1); src = m; }
  const n = src.length >> 1;
  const view = new DataView(src.buffer, src.byteOffset, src.byteLength);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
  return { samples, rest: src.length & 1 ? src[src.length - 1] : null };
}

export type ElevenResult = "ended" | "stopped" | "refused" | "error";
export interface ElevenTiming { firstSoundMs: number | null; totalMs: number | null }
export interface ElevenPlayback {
  stop(): void;
  /** Resolves when the line has finished, was stopped, or could not be played. Never rejects. */
  done: Promise<{ result: ElevenResult; status?: number; timing: ElevenTiming }>;
}

let ctx: AudioContext | null = null;
/** Call from a tap so the browser lets sound start (autoplay rules). */
export function primeAudio(): AudioContext | null {
  try {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx ??= new C();
    void ctx.resume();
    return ctx;
  } catch { return null; }
}

const LEAD_S = 0.06; // small cushion so a slow chunk does not cause a gap at the very start

/**
 * Every tutor line goes through one analyser on its way to the speaker, so the tutor's mouth can open and close with the REAL
 * loudness of the voice (founder, 12 Dec 2026: the mouth barely moved; it followed a made-up rhythm). This is loudness, not lip shapes.
 * A browser without an analyser (or a test stand-in) plays straight to the speaker and reports no level.
 */
let outFor: AudioContext | null = null;
let outTo: AudioNode | null = null;
let analyser: AnalyserNode | null = null;
let scope: Uint8Array<ArrayBuffer> | null = null;
function outNode(ac: AudioContext): AudioNode {
  if (outFor === ac && outTo) return outTo;
  outFor = ac; analyser = null; scope = null; outTo = ac.destination;
  try {
    if (typeof ac.createAnalyser === "function") {
      const a = ac.createAnalyser();
      a.fftSize = 512; a.smoothingTimeConstant = 0.35;
      a.connect(ac.destination);
      analyser = a; scope = new Uint8Array(new ArrayBuffer(a.fftSize)); outTo = a;
    }
  } catch { analyser = null; outTo = ac.destination; }
  return outTo;
}
/** How loud the tutor's voice is right now, 0..1 (root mean square of the last few milliseconds), or null when it cannot be measured. */
export function voiceLevel(): number | null {
  if (!analyser || !scope) return null;
  try {
    analyser.getByteTimeDomainData(scope);
    let sum = 0;
    for (let i = 0; i < scope.length; i++) { const v = (scope[i] - 128) / 128; sum += v * v; }
    return Math.min(1, Math.sqrt(sum / scope.length));
  } catch { return null; }
}

/**
 * Lines already heard in this visit, kept in memory so "Say it again" replays the SAME audio with no new request (founder, 12 Dec 2026).
 * Only complete lines, the newest few, at most about 2 minutes of sound in all; gone when the page closes. Nothing is stored on the device.
 */
const HEARD_MAX_LINES = 10, HEARD_MAX_SAMPLES = 24_000 * 120;
const heard = new Map<string, { samples: Float32Array; rate: number }>();
const heardKey = (text: string, teacher: string) => `${teacher}|${text}`;
function remember(text: string, teacher: string, parts: Float32Array[], rate: number) {
  const n = parts.reduce((a, p) => a + p.length, 0);
  if (!n || n > HEARD_MAX_SAMPLES / 2) return;
  const samples = new Float32Array(n);
  let at = 0;
  for (const p of parts) { samples.set(p, at); at += p.length; }
  const k = heardKey(text, teacher);
  heard.delete(k);
  heard.set(k, { samples, rate });
  let total = 0;
  for (const v of heard.values()) total += v.samples.length;
  for (const key of heard.keys()) { if (heard.size <= HEARD_MAX_LINES && total <= HEARD_MAX_SAMPLES) break; total -= heard.get(key)!.samples.length; heard.delete(key); }
}
export const wasHeard = (text: string, teacher: string) => heard.has(heardKey(text, teacher));
export function forgetHeard() { heard.clear(); }

export function speakEleven(text: string, teacher: ElevenTeacher, code: string, onFirstSound?: (ms: number) => void): ElevenPlayback {
  const t0 = performance.now();
  const ac = primeAudio();
  const ctl = new AbortController();
  const sources: AudioBufferSourceNode[] = [];
  let stopped = false;
  let release: (() => void) | null = null; // settles the final-playback wait when stop() runs
  const timing: ElevenTiming = { firstSoundMs: null, totalMs: null };

  const stop = () => {
    stopped = true;
    try { ctl.abort(); } catch { /* already done */ }
    for (const s of sources) { try { s.onended = null; s.stop(); } catch { /* not started */ } }
    sources.length = 0;
    release?.();
  };

  const done = (async (): Promise<{ result: ElevenResult; status?: number; timing: ElevenTiming }> => {
    if (!ac) return { result: "error", timing };
    try {
      // Already heard in this visit: play the same audio from memory. No request, no characters spent.
      const kept = heard.get(heardKey(text, teacher));
      if (kept) {
        const buf = ac.createBuffer(1, kept.samples.length, kept.rate);
        buf.copyToChannel(kept.samples as Float32Array<ArrayBuffer>, 0);
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(outNode(ac));
        const startAt = ac.currentTime + LEAD_S;
        if (ac.state === "running") { timing.firstSoundMs = Math.round(performance.now() - t0 + LEAD_S * 1000); onFirstSound?.(timing.firstSoundMs); }
        src.start(startAt);
        sources.push(src);
        if (!stopped) await new Promise<void>((res) => { release = res; src.onended = () => res(); });
        timing.totalMs = Math.round(performance.now() - t0);
        return { result: stopped ? "stopped" : "ended", timing };
      }
      const parts: Float32Array[] = [];
      const r = await fetch(ELEVEN_ENDPOINT, { method: "POST", headers: { "content-type": "application/json", ...(code === PUBLIC_VOICE || code === LANDING_VOICE ? { "x-gleeful-voice": code } : { [TESTER_HEADER]: code }) }, body: JSON.stringify({ text, teacher }), signal: ctl.signal });
      if (!r.ok || !r.body) return { result: r.status === 403 || r.status === 429 || r.status === 503 ? "refused" : "error", status: r.status, timing };
      const rate = Number(r.headers.get(ELEVEN_RATE_HEADER)) || ELEVEN_SAMPLE_RATE;
      const reader = r.body.getReader();
      let carry: number | null = null;
      let next = 0;
      let last: AudioBufferSourceNode | null = null;
      for (;;) {
        const { value, done: end } = await reader.read();
        if (stopped) return { result: "stopped", timing };
        if (end) break;
        if (!value?.length) continue;
        const { samples, rest } = pcm16ToFloat32(value, carry);
        carry = rest;
        if (!samples.length) continue;
        parts.push(samples);
        const buf = ac.createBuffer(1, samples.length, rate);
        buf.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(outNode(ac));
        const startAt = Math.max(next, ac.currentTime + LEAD_S);
        if (timing.firstSoundMs === null && ac.state === "running") {
          timing.firstSoundMs = Math.round(performance.now() - t0 + (startAt - ac.currentTime) * 1000);
          onFirstSound?.(timing.firstSoundMs);
        }
        src.start(startAt);
        next = startAt + buf.duration;
        sources.push(src);
        last = src;
      }
      if (!last) return { result: "error", timing };
      remember(text, teacher, parts, rate); // the whole line has arrived: it can be said again with no new request, even if it is stopped now
      if (!stopped) await new Promise<void>((res) => { release = res; last!.onended = () => res(); });
      timing.totalMs = Math.round(performance.now() - t0);
      return { result: stopped ? "stopped" : "ended", timing };
    } catch {
      return { result: stopped ? "stopped" : "error", timing };
    }
  })();

  return { stop, done };
}

/**
 * A line fetched ahead of time (the NEXT story beat, while the current one plays). The audio is downloaded in full and held; `start()` plays it
 * at once, so the beat gap is not the voice server's time-to-first-byte. Short lines only (one chunk, at most 300 characters). `cancel()` drops it.
 * The characters count against the same daily pool when the fetch is made, even if the story is stopped before this beat plays.
 */
export interface Prefetched {
  /** Plays the held audio (waits for the fetch if it is still running). Same contract as speakEleven's playback. */
  start(onFirstSound?: (ms: number) => void): ElevenPlayback;
  cancel(): void;
}
export function prefetchEleven(text: string, teacher: ElevenTeacher, code: string): Prefetched {
  const ctl = new AbortController();
  const fetched: Promise<{ pcm: Uint8Array; rate: number } | { status: number | null }> = (async () => {
    try {
      const r = await fetch(ELEVEN_ENDPOINT, { method: "POST", headers: { "content-type": "application/json", ...(code === PUBLIC_VOICE || code === LANDING_VOICE ? { "x-gleeful-voice": code } : { [TESTER_HEADER]: code }) }, body: JSON.stringify({ text, teacher }), credentials: "same-origin", signal: ctl.signal });
      if (!r.ok) return { status: r.status };
      const rate = Number(r.headers.get(ELEVEN_RATE_HEADER)) || ELEVEN_SAMPLE_RATE;
      return { pcm: new Uint8Array(await r.arrayBuffer()), rate };
    } catch { return { status: null }; }
  })();
  return {
    cancel() { try { ctl.abort(); } catch { /* done */ } },
    start(onFirstSound) {
      const t0 = performance.now();
      const ac = primeAudio();
      let src: AudioBufferSourceNode | null = null;
      let stopped = false;
      let release: (() => void) | null = null;
      const timing: ElevenTiming = { firstSoundMs: null, totalMs: null };
      const stop = () => { stopped = true; try { if (src) { src.onended = null; src.stop(); } } catch { /* not started */ } release?.(); };
      const done = (async (): Promise<{ result: ElevenResult; status?: number; timing: ElevenTiming }> => {
        const got = await fetched;
        if (stopped) return { result: "stopped", timing };
        if (!ac || !("pcm" in got)) return { result: got && "status" in got && (got.status === 403 || got.status === 429 || got.status === 503) ? "refused" : "error", ...(got && "status" in got && got.status ? { status: got.status } : {}), timing };
        const { samples } = pcm16ToFloat32(got.pcm);
        if (!samples.length) return { result: "error", timing };
        const buf = ac.createBuffer(1, samples.length, got.rate);
        buf.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
        src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(outNode(ac));
        const startAt = ac.currentTime + LEAD_S;
        if (ac.state === "running") { timing.firstSoundMs = Math.round(performance.now() - t0 + LEAD_S * 1000); onFirstSound?.(timing.firstSoundMs); }
        src.start(startAt);
        await new Promise<void>((res) => { release = res; src!.onended = () => res(); });
        timing.totalMs = Math.round(performance.now() - t0);
        return { result: stopped ? "stopped" : "ended", timing };
      })();
      return { stop, done };
    },
  };
}
