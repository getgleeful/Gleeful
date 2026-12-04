"use client";
import { useEffect, useRef, useState } from "react";
import { fx } from "@/components/scene/shared";
import { BEATS, type BeatN } from "./scenes";
import { emitBeat } from "@/lib/sound/events";

/** How far past the middle of the screen a beat's top must come before it takes over (hysteresis, a share of the viewport height). */
const HYST = 0.06;

/** Which beat the centre line of the screen is in (pure; exported for tests). `tops` are each beat's top edge in viewport px. */
export function beatAt(tops: readonly number[], h: number, current: number): number {
  const line = h * 0.5;
  let at = 1;
  tops.forEach((top, i) => { if (top <= line) at = i + 1; });
  if (at === current) return current;
  // Only switch once the new beat's edge is clearly past the line, so a beat edge parked at the middle never flickers.
  const edge = at > current ? tops[at - 1] : tops[current - 1];
  return Math.abs(edge - line) > h * HYST ? at : current;
}

/**
 * The one stage's chrome and driver (docs/LANDING_DIRECTION.md "Step 2: one stage"). Native scroll only: it never listens to wheel or
 * touch, never calls preventDefault on scrolling and never moves the page by itself (only a step link does, because it was clicked).
 * - Pin: with JavaScript and without reduced motion, `.lp-pin` makes the classroom stage sticky and the beats scroll over it.
 *   Reduced motion or no JavaScript: no pin, the beats are plain sections (landing.css), nothing changes on scroll.
 * - The active beat goes to the wrapper's data-beat (CSS crossfades the stage: Egypt for beat 2, the night-and-pyramids plan scene
 *   for the last beat) and to the step dots on the right edge (aria-current="step"; labels on hover and focus only, hidden on phones and when not pinned).
 */
export default function StageNav() {
  const [beat, setBeat] = useState<number>(1);
  const [pinned, setPinned] = useState(false);
  const [past, setPast] = useState(false);
  const beatRef = useRef(1);

  useEffect(() => {
    const wrap = document.querySelector<HTMLElement>("[data-stage]");
    const root = document.querySelector<HTMLElement>(".lp");
    if (!wrap || !root) return;
    const rm = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let raf = 0;
    const setPin = () => {
      const on = !rm?.matches;
      root.classList.toggle("lp-pin", on);
      setPinned(on);
    };
    const update = () => {
      raf = 0;
      fx.landingTextLeft = window.innerWidth >= 900; // the CSS moves the headline left at min-width 900: the camera must agree (it moves the tutors right only then)
      setPast(wrap.getBoundingClientRect().bottom < window.innerHeight * 0.55); // the FAQ and footer: the pill steps aside
      const tops = BEATS.map((b) => document.getElementById(b.id)?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY);
      const next = beatAt(tops, window.innerHeight, beatRef.current);
      if (next === beatRef.current) return;
      beatRef.current = next;
      wrap.dataset.beat = String(next);
      setBeat(next);
      emitBeat(next); // the sound engine crossfades, the tutor stops talking and the 3D canvas pauses when the beat is not the first (see ClassroomHero, Stage)
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };

    setPin();
    emitBeat(beatRef.current);
    rm?.addEventListener?.("change", setPin);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();
    // A deep link (#beat-safe) lands, then the web fonts swap in and every beat changes height: jump again once the fonts are in, but only if the page is still
    // parked at that beat (never fight a visitor who has already scrolled away).
    const hash = window.location.hash;
    if (/^#beat-/.test(hash)) {
      void document.fonts?.ready.then(() => {
        const el = document.getElementById(hash.slice(1));
        if (el && Math.abs(el.getBoundingClientRect().top) < Math.max(160, window.innerHeight * 0.25)) el.scrollIntoView({ behavior: "auto", block: "start" });
      });
    }
    return () => {
      rm?.removeEventListener?.("change", setPin);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
      fx.landingTextLeft = false;
      root.classList.remove("lp-pin");
    };
  }, []);

  /** A step link was used: scroll to the beat (smooth unless reduced motion) and move focus to its heading, so keyboard users land there too. */
  function go(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    const h = el.querySelector<HTMLElement>("h1, h2");
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    history.replaceState(null, "", `#${id}`);
  }

  return (
    <div className={`lp-steps-bar${pinned ? " lp-steps-pinned" : ""}${past ? " lp-steps-past" : ""}`} data-at={beat} data-testid="stage-nav">
      <nav className="lp-stepper" aria-label="Steps on this page">
        {BEATS.map((b) => (
          <a key={b.id} href={`#${b.id}`} onClick={(e) => go(e, b.id)} aria-current={b.n === (beat as BeatN) ? "step" : undefined} data-testid={`step-${b.n}`}>
            <span className="lp-step-dot" aria-hidden="true" /><span className="lp-step-t">{b.pill}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
