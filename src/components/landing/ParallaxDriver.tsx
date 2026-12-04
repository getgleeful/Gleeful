"use client";
import { useEffect } from "react";

/**
 * Gentle parallax for the backdrop's mid layers (stage E). Writes ONE css variable, `--par` (px, how far the block's centre is from the middle
 * of the screen), on each `.lp-bd` block that is on screen; the CSS multiplies it by a small factor per layer. Passive scroll listener, rAF-throttled,
 * nothing runs for reduced motion (no variable, so every layer rests at 0).
 */
export default function ParallaxDriver() {
  useEffect(() => {
    const rmq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!rmq || rmq.matches) return;
    const blocks = Array.from(document.querySelectorAll<HTMLElement>("[data-par]"));
    let raf = 0;
    const update = () => {
      raf = 0;
      if (rmq.matches) { blocks.forEach((b) => b.style.removeProperty("--par")); return; }
      const vh = window.innerHeight;
      for (const b of blocks) {
        const r = b.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        b.style.setProperty("--par", String(Math.round(r.top + r.height / 2 - vh / 2)));
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return null;
}
