"use client";
import { useRef } from "react";
import { playSfx } from "@/lib/sound";

/**
 * Headline text whose letters spring up when the pointer passes over them (landing h1 / h2 only).
 * - Accessible name: the heading carries `aria-label` with the plain text; the letter spans sit in one aria-hidden wrapper.
 * - No layout shift: the spans are server-rendered (same markup before and after hydration); letters are inline-block with the same advance width.
 * - Line breaking unchanged: letters are only split INSIDE a word. Each word is an inline-block with nowrap; the spaces between words stay real text.
 * - Motion: WAAPI, about 400 ms, 0.14em rise and settle. Hover with a mouse, a tap on touch. Off for reduced motion (checked at the moment of the bounce).
 *   A small pop sound, rate limited by the sound engine (and silent until the first click).
 * - `accentFrom`: the part after the first ", " is drawn in the accent colour (the same split the headlines always had).
 */
type Tag = "h1" | "h2";
export function splitWords(text: string): string[] { return text.split(" ").filter((w) => w.length > 0); }

function Letters({ text }: { text: string }) {
  const words = splitWords(text);
  return (
    <>
      {words.map((w, wi) => (
        <span key={wi}>
          <span className="lp-bw">{Array.from(w).map((ch, ci) => <span key={ci} className="lp-bl">{ch}</span>)}</span>
          {wi < words.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}

export default function BounceText({ as: Tag = "h2", text, id, className, accentFrom = false }: { as?: Tag; text: string; id?: string; className?: string; accentFrom?: boolean }) {
  const last = useRef(0);
  const comma = accentFrom ? text.indexOf(", ") : -1;
  const body = comma < 0
    ? <Letters text={text} />
    : <><Letters text={text.slice(0, comma + 1)} /> <span className="lp-accent"><Letters text={text.slice(comma + 2)} /></span></>;
  function bounce(e: React.SyntheticEvent) {
    const el = (e.target as Element | null)?.closest?.(".lp-bl") as HTMLElement | null;
    if (!el || el.dataset.bouncing === "1") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || typeof el.animate !== "function") return;
    el.dataset.bouncing = "1";
    const a = el.animate(
      [{ transform: "translateY(0)" }, { transform: "translateY(-0.16em)", offset: 0.38 }, { transform: "translateY(0.02em)", offset: 0.7 }, { transform: "translateY(0)" }],
      { duration: 400, easing: "cubic-bezier(.3,.7,.4,1)" },
    );
    const done = () => { delete el.dataset.bouncing; };
    a.onfinish = done; a.oncancel = done;
    const now = performance.now();
    if (now - last.current > 140) { last.current = now; playSfx("sfx-pop"); }
  }
  // Mouse: pointerover on a letter. Touch: a tap (pointerdown). Pen counts as a mouse.
  const props = {
    onPointerOver: (e: React.PointerEvent) => { if (e.pointerType !== "touch") bounce(e); },
    onPointerDown: (e: React.PointerEvent) => { if (e.pointerType === "touch") bounce(e); },
  };
  return <Tag id={id} className={className ? `lp-bt ${className}` : "lp-bt"} aria-label={text} data-bounce {...props}><span aria-hidden="true">{body}</span></Tag>;
}
