/**
 * One tutor line through ElevenLabs, for the lesson. Split into chunks the route accepts (<= 300 chars, at sentence
 * ends), played one after another. Used only for a tester (passcode present) and only while the server accepts it:
 * a refusal or error pauses ElevenLabs (45 s for a slow line or server error, the whole visit for a 403 or a used-up taste) and the caller falls back to the
 * built-in browser voice. Browser only.
 */
import { getTesterCode } from "@/lib/brain/tester";
import { ELEVEN_ENDPOINT, ELEVEN_MAX_CHARS, LANDING_VOICE, PUBLIC_VOICE, type ElevenTeacher } from "@/lib/tts/elevenVoices";
import { speakEleven, type ElevenPlayback, type Prefetched } from "./elevenPlayer";
import { perfMark } from "@/lib/telemetry/perfOverlay";

/**
 * Paused until this time (ms). A slow line or a passing server error pauses the tutor's own voice for a short while, then it is tried
 * again (practice 10 Dec 2026: one slow line switched Leo to the computer's voice for the rest of the lesson). A hard refusal (403, or
 * the public taste used up) stays off for this visit.
 */
let offUntil = 0;
export const ELEVEN_RETRY_MS = 45_000;
const isOff = () => Date.now() < offUntil;
/** Switched off for the rest of this visit (a 403, or the public taste used up), not just paused. */
export const elevenHardOff = () => offUntil === Infinity;
let publicVoice = false;
let landingVoice = false;
let probed = false;
let probing: Promise<void> = Promise.resolve();
/** Asks the server once whether the public taste is switched on. Callers may await it (the same answer for every caller). */
export function probeVoice(f: typeof fetch = (...a) => fetch(...a)): Promise<void> {
  if (probed) return probing;
  probed = true;
  return (probing = f(ELEVEN_ENDPOINT, { method: "GET", cache: "no-store", credentials: "same-origin" })
    .then(async (r) => { if (r.ok) { const j = (await r.json()) as { configured?: unknown; public?: unknown; landing?: unknown }; publicVoice = j.configured === true && j.public === true; landingVoice = j.configured === true && j.landing === true; } })
    .catch(() => { /* cannot tell: words only */ }));
}
/** True when this visit may use ElevenLabs for the lesson voice: a passcode, or the public taste when the server offers it. */
export function elevenAvailable(): string | null {
  if (isOff()) return null;
  const code = getTesterCode();
  if (code) return code;
  if (!probed) void probeVoice();
  return publicVoice ? PUBLIC_VOICE : null;
}
/**
 * The landing taste: a passcode first, else the landing's own capped pool when the server offers it. Until the probe
 * answers, or after any refusal or error (the pool is used up, no key, upstream down), null: the browser voice speaks.
 */
export function elevenLandingAvailable(): string | null {
  if (isOff()) return null;
  const code = getTesterCode();
  if (code) return code;
  if (!probed) void probeVoice();
  return landingVoice ? LANDING_VOICE : null;
}
export function disableEleven(ms: number = Infinity) { offUntil = Math.max(offUntil, Date.now() + ms); }
/** For tests. */
export function resetEleven() { probing = Promise.resolve(); offUntil = 0; publicVoice = false; landingVoice = false; probed = false; }

/** Split at sentence ends into pieces of at most `max` characters; a single over-long sentence is split at spaces. */
export function chunkText(text: string, max = ELEVEN_MAX_CHARS): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [clean];
  const out: string[] = [];
  let cur = "";
  const push = () => { const t = cur.trim(); if (t) out.push(t); cur = ""; };
  for (const s0 of sentences) {
    let s = s0;
    while (s.length > max) {
      const cut = s.lastIndexOf(" ", max);
      const at = cut > 0 ? cut : max;
      if (cur) push();
      out.push(s.slice(0, at).trim());
      s = s.slice(at);
    }
    if ((cur + s).length > max) push();
    cur += s;
  }
  push();
  return out;
}

export interface ElevenLine { stop(): void }
/** Deadline for one chunk: fetch + playback. A suspended audio context or stalled stream must not hang the lesson. */
export const chunkDeadlineMs = (piece: string) => 12_000 + piece.length * 90;
/**
 * Plays `text` as chunks. `onFirstSound` fires once, at the first queued audio of the first chunk. `onEnd` fires after the
 * last chunk finished (or a later chunk stalled past its deadline). `onFail(spokeAny, rest)` fires on a refusal or error:
 * `rest` is the text not yet spoken (the whole line if nothing was). A 403 switches ElevenLabs off for the visit; a 503, network error or stall pauses it for 45 s
 * for this visit; a 429 (rate limit) does not. Never fires after stop().
 */
export function speakElevenLine(
  text: string, teacher: ElevenTeacher, code: string,
  cb: { onFirstSound: () => void; onEnd: () => void; onFail: (spokeAny: boolean, rest: string) => void },
  pre?: Prefetched,
): ElevenLine {
  const chunks = chunkText(text);
  let stopped = false;
  let cur: ElevenPlayback | null = null;
  let spoke = false;
  const stop = () => { stopped = true; cur?.stop(); cur = null; };
  void (async () => {
    for (let i = 0; i < chunks.length; i++) {
      const piece = chunks[i];
      if (stopped) return;
      const first = (ms: number) => { perfMark(pre && chunks.length === 1 ? "tts first sound (prefetched)" : "tts first sound", ms); if (!stopped && !spoke) { spoke = true; cb.onFirstSound(); } };
      const pb = (cur = pre && chunks.length === 1 && i === 0 ? pre.start(first) : speakEleven(piece, teacher, code, first));
      let timer: ReturnType<typeof setTimeout> | undefined;
      const res = await Promise.race([
        pb.done,
        new Promise<"late">((r) => { timer = setTimeout(() => r("late"), chunkDeadlineMs(piece)); }),
      ]);
      clearTimeout(timer);
      if (stopped) return;
      if (res === "late") { pb.stop(); disableEleven(ELEVEN_RETRY_MS); if (spoke) cb.onEnd(); else cb.onFail(false, chunks.join(" ")); return; }
      if (res.result === "stopped") return;
      if (res.result !== "ended") {
        const publicOut = res.result === "refused" && res.status === 429 && (code === PUBLIC_VOICE || code === LANDING_VOICE);
        const hard = res.result === "refused" && (res.status === 403 || res.status === 401);
        if (publicOut || hard) disableEleven();
        else if (!(res.result === "refused" && res.status === 429)) disableEleven(ELEVEN_RETRY_MS);
        cb.onFail(spoke, chunks.slice(i).join(" "));
        return;
      }
    }
    if (!stopped) cb.onEnd();
  })();
  return { stop };
}
