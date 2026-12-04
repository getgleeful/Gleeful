"use client";
import { useEffect, useRef, useState } from "react";
import { playSfx } from "@/lib/sound";

/**
 * The chunky star cursor (landing only). A real DOM element that follows a MOUSE, never a CSS cursor image:
 * - Only where a mouse is the main input: `(pointer: fine) and (hover: hover)`. Touch screens never get it (no element, no listener). It also steps aside
 *   under forced colors (high-contrast mode: the system cursor stays), and follows the query if it changes (a mouse plugged in or out).
 * - It grows over links and buttons (and plays a rate-limited sparkle), and over text fields, text areas and editable text it steps aside:
 *   the native text cursor shows instead. The native arrow is hidden only while the star is up (`data-star="on"` on .lp), so if JavaScript fails
 *   or the pointer has not moved yet, the normal cursor is there. When the pointer leaves the window the star is hidden.
 * - A short sparkle trail: at most TRAIL elements, created once and reused (pooled). Reduced motion: no trail, no easing, the star sits exactly at the pointer.
 * - pointer-events: none and aria-hidden, so it can never block a click or be read out.
 */
export const STAR_QUERY = "(pointer: fine) and (hover: hover)";
export const TRAIL = 6;
export const TEXT_TARGETS = "input, textarea, select, [contenteditable=''], [contenteditable='true']";
export const HOVER_TARGETS = "a[href], button, summary, label, [role='button'], input[type='checkbox'], input[type='radio']";
/** Pure: may the star exist on this device? (exported for tests) */
export const FORCED_COLORS = "(forced-colors: active)";
export function starAllowed(mq: ((q: string) => { matches: boolean }) | undefined): boolean { return !!mq && mq(STAR_QUERY).matches && !mq(FORCED_COLORS).matches; }
/** Pure: what the star should do over this element. */
export function starMode(el: Element | null): "text" | "link" | "plain" {
  if (!el?.closest) return "plain";
  if (el.closest(TEXT_TARGETS)) return "text";
  if (el.closest(HOVER_TARGETS)) return "link";
  return "plain";
}

/** A chunky 5-point star: outer radius 12, inner 6.6; the thick rounded stroke in the CSS softens the points. */
const STAR_PATH = "M" + Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 6.6 : 12, a = -Math.PI / 2 + (k * Math.PI) / 5; return `${(16 + r * Math.cos(a)).toFixed(2)} ${(17 + r * Math.sin(a)).toFixed(2)}`; }).join("L") + "Z";

export default function StarCursor() {
  const [on, setOn] = useState(false);
  const star = useRef<HTMLDivElement>(null);
  const trail = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    const mm = window.matchMedia?.bind(window);
    const check = () => setOn(starAllowed(mm));
    check();
    if (!mm) return;
    const qs = [mm(STAR_QUERY), mm(FORCED_COLORS)];
    qs.forEach((q) => q.addEventListener?.("change", check));
    return () => qs.forEach((q) => q.removeEventListener?.("change", check));
  }, []);
  useEffect(() => {
    if (!on) return;
    const root = document.querySelector<HTMLElement>(".lp");
    const el = star.current;
    if (!root || !el) return;
    const rmq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let tx = -100, ty = -100, x = -100, y = -100, raf = 0, shown = false, mode: "text" | "link" | "plain" = "plain", sparkleAt = 0, trailAt = 0, tIdx = 0, lx = 0, ly = 0;
    const set = (m: string | null) => { if (m) root.dataset.star = m; else delete root.dataset.star; };
    const frame = () => {
      raf = 0;
      const rm = rmq.matches;
      x = rm ? tx : x + (tx - x) * 0.32; y = rm ? ty : y + (ty - y) * 0.32;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      if (!rm && (Math.abs(tx - x) > 0.4 || Math.abs(ty - y) > 0.4)) raf = requestAnimationFrame(frame);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    const sparkle = (px: number, py: number) => {
      if (rmq.matches) return;
      const t = trail.current[tIdx++ % TRAIL];
      if (!t || typeof t.animate !== "function") return;
      t.style.transform = `translate3d(${(px + (Math.random() * 10 - 5)).toFixed(1)}px, ${(py + (Math.random() * 10 - 5) + 6).toFixed(1)}px, 0)`;
      t.getAnimations().forEach((a) => a.cancel());
      t.animate([{ opacity: 0.9, scale: "1" }, { opacity: 0, scale: "0.2" }], { duration: 520, easing: "ease-out", fill: "forwards" });
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") { if (shown) { shown = false; set(null); el.dataset.show = "0"; } return; }
      tx = e.clientX; ty = e.clientY;
      const m = starMode(e.target as Element | null);
      if (!shown || m !== mode) {
        if (m === "link" && mode !== "link") { const n = performance.now(); if (n - sparkleAt > 350) { sparkleAt = n; playSfx("sfx-sparkle"); } }
        mode = m; el.dataset.mode = m;
        if (m === "text") { set("text"); el.dataset.show = "0"; shown = true; return; }
        set("on"); el.dataset.show = "1";
        if (!shown) { x = tx; y = ty; }
        shown = true;
      }
      if (m !== "text") {
        const n = performance.now();
        if (!rmq.matches && n - trailAt > 55 && Math.hypot(tx - lx, ty - ly) > 16) { trailAt = n; lx = tx; ly = ty; sparkle(tx, ty); }
        kick();
      }
    };
    const leave = (e: MouseEvent) => { if (!e.relatedTarget) { shown = false; set(null); el.dataset.show = "0"; } };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (starMode(e.target as Element | null) === "link" && !(e.target as Element).closest?.("[data-sound-toggle]")) playSfx("sfx-tap");
      el.dataset.press = "1";
    };
    const up = () => { delete el.dataset.press; };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", up, { passive: true });
    document.documentElement.addEventListener("mouseleave", leave);
    return () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerdown", down); window.removeEventListener("pointerup", up);
      document.documentElement.removeEventListener("mouseleave", leave);
      if (raf) cancelAnimationFrame(raf);
      set(null);
    };
  }, [on]);
  if (!on) return null;
  return (
    <div className="lp-starwrap" aria-hidden="true" data-testid="star-cursor">
      {Array.from({ length: TRAIL }, (_, i) => <span key={i} className="lp-star-spark" ref={(n) => { trail.current[i] = n; }} />)}
      <div className="lp-star" ref={star} data-show="0" data-mode="plain">
        <svg viewBox="0 0 32 32" width="36" height="36" focusable="false"><path d={STAR_PATH} className="lp-star-body" /><path d="M11 9.5l2.4-3.2" className="lp-star-shine" /></svg>
      </div>
    </div>
  );
}
