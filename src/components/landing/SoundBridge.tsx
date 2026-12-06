"use client";
import { useEffect, useSyncExternalStore } from "react";
import { getSoundEngine, voiceStems } from "@/lib/sound";
import { BEAT_EVENT, SPEAK_EVENT } from "@/lib/sound/events";
import { LOOP_IDS, SFX_IDS } from "@/lib/sound/config";
import type { Snapshot } from "@/lib/sound/engine";
import { Icon } from "./icons";
import { BEATS } from "./scenes";

/**
 * The landing's sound wiring (renders nothing). Arms the engine (starts at the first click, tap or Enter/Space press anywhere, never from scrolling),
 * passes the active beat and the tutor's speaking state to it, and pauses audio when the tab is hidden. See src/lib/sound/engine.ts.
 * Test builds only (NEXT_PUBLIC_TEST_HOOKS=1) expose `window.__sound` so the browser smoke can read the state; the production build never installs it.
 */
export default function SoundBridge() {
  useEffect(() => {
    const eng = getSoundEngine();
    const detach = eng.attach(window);
    // Download ahead of the first tap, so the music starts at once when the browser allows it: the opening music and the small effects as soon
    // as the page has loaded, the other scenes' music a little later. Nothing plays until a click, tap or Enter/Space (a browser rule).
    const first = () => eng.warm(["music-classroom", ...SFX_IDS]);
    const rest = () => eng.warm(LOOP_IDS);
    const voices = () => eng.warmVoice(voiceStems); // the tutors' recorded lines (about 450 KB), after everything else
    let t1 = 0, t2 = 0, t3 = 0;
    const go = () => { t1 = window.setTimeout(first, 300); t2 = window.setTimeout(rest, 3500); t3 = window.setTimeout(voices, 7000); };
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
    const onBeat = (e: Event) => { const b = Number((e as CustomEvent<{ beat: number }>).detail?.beat); if (Number.isInteger(b) && b >= 1 && b <= BEATS.length) eng.setBeat(b); };
    const onSpeak = (e: Event) => eng.setDucked(!!(e as CustomEvent<{ speaking: boolean }>).detail?.speaking);
    window.addEventListener(BEAT_EVENT, onBeat);
    window.addEventListener(SPEAK_EVENT, onSpeak);
    if (process.env.NEXT_PUBLIC_TEST_HOOKS === "1") (window as unknown as { __sound?: unknown }).__sound = { state: () => eng.getSnapshot(), toggle: () => eng.toggle() };
    return () => {
      detach(); window.clearTimeout(t1); window.clearTimeout(t2); window.clearTimeout(t3); window.removeEventListener("load", go);
      window.removeEventListener(BEAT_EVENT, onBeat);
      window.removeEventListener(SPEAK_EVENT, onSpeak);
      eng.setDucked(false);
      if (process.env.NEXT_PUBLIC_TEST_HOOKS === "1") delete (window as unknown as { __sound?: unknown }).__sound;
    };
  }, []);
  return null;
}

const SERVER: Pick<Snapshot, "enabled" | "started" | "unsupported"> = { enabled: true, started: true, unsupported: false };

/**
 * The speaker button in the top bar: icon plus the word "Sound" (the word is hidden on very small phones but stays in the accessible name).
 * A toggle (`aria-pressed`, label "Sound") once sound has started. Before the first tap it is a plain button that reads "Tap for sound" and starts it.
 * Not a pill: a type-led control with a clay edge, 44 px tall (landing-fx.css).
 */
export function SoundButton() {
  const snap = useSyncExternalStore(
    (fn) => getSoundEngine().subscribe(fn),
    () => getSoundEngine().getSnapshot(),
    () => SERVER as Snapshot,
  );
  const on = snap.enabled;
  // Browsers play nothing until the first click, tap or Enter/Space (scrolling does not count). Until then the button says so and pulses
  // (founder, 6 Dec 2026: he scrolled for minutes in silence). Pressing it then starts the sound instead of switching it off.
  // While waiting it is a plain button (no aria-pressed): a changing label plus aria-pressed reads twice (docs/AGENT_LESSONS.md).
  const waiting = on && !snap.started && !snap.unsupported;
  return (
    <button type="button" className="lp-sound" data-sound-toggle data-testid="sound-toggle" aria-pressed={waiting ? undefined : on} data-sound-waiting={waiting ? "" : undefined}
      onClick={() => { const e = getSoundEngine(); if (waiting) e.begin(); else e.toggle(); }}>
      <Icon name={on && !waiting ? "soundOn" : "soundOff"} size={18} />
      <span className="lp-sound-t">{waiting ? "Tap for sound" : "Sound"}</span>
    </button>
  );
}
