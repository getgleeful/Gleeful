import type { TeacherId } from "@/lib/teacher/rig";
import { LOOKS } from "@/lib/teacher/rig";
import { useSession } from "@/lib/session/store";
import { GREETING_AUDIO, greetingLine } from "./greeting";

/**
 * Start-screen voice preview: tapping a tutor plays their RECORDED hello (the same recorded clip as the landing page,
 * made with the tutor's own voice; see ASSET_LICENSES.md) while they wave. Same-origin file: nothing is sent anywhere
 * and it costs nothing per tap. The browser's built-in voice is never used here (founder, 8 Dec 2026: it sounds
 * robotic); if the file cannot play, the tutor waves silently. The mouth follows a synthetic envelope, not the sound.
 */
let level = 0;
let timer: ReturnType<typeof setInterval> | undefined;
let t0 = 0;
/** Each preview gets a token; timers and audio events from an older preview do nothing. */
let previewSeq = 0;
let audio: HTMLAudioElement | null = null;

export const previewLevel = () => level;

export function stopPreview() {
  previewSeq++;
  if (timer) clearInterval(timer);
  timer = undefined;
  level = 0;
  if (audio) { try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch { /* already gone */ } audio = null; }
  useSession.setState({ previewing: null });
}

/** The words of the recorded hello (what a child hears on a tap). It makes no claim about what will answer in the lesson. */
export function previewLine(id: TeacherId): string {
  return greetingLine(LOOKS[id].name);
}

export function playPreview(id: TeacherId, onGesture: () => void) {
  stopPreview();
  const text = previewLine(id);
  useSession.setState({ previewing: id });
  onGesture();
  const token = ++previewSeq;
  const mine = () => token === previewSeq;
  const start = () => {
    if (!mine() || timer) return;
    t0 = performance.now();
    timer = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      level = 0.05 + 0.09 * Math.abs(Math.sin(t * Math.PI * 4.2));
    }, 16);
  };
  const end = () => { if (mine() && useSession.getState().previewing === id) stopPreview(); };
  const est = Math.max(1800, text.length * 62);
  const src = GREETING_AUDIO[id];
  let started = false;
  let silent = false;
  // No sound (blocked, missing, or a file that never arrives): wave silently for about as long as the line takes, then stop.
  const goSilent = () => { if (!mine() || started || silent) return; silent = true; start(); setTimeout(end, est); };
  // Armed BEFORE play(): its promise stays pending for as long as a stalled file is loading (tester, 8 Dec 2026).
  setTimeout(goSilent, 1500);
  setTimeout(end, est + 9000); // hard stop, whatever happened
  if (!src || typeof Audio === "undefined") { goSilent(); return; }
  try {
    const a = (audio = new Audio(src));
    a.preload = "auto";
    // Sound that arrives after the silent wave has begun still plays; the label clears when the first of the two ends.
    a.onplaying = () => { if (!mine()) return; started = true; start(); };
    a.onended = end;
    a.onerror = goSilent;
    void a.play().catch(goSilent);
  } catch {
    goSilent();
  }
}
