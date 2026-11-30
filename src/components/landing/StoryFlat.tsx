"use client";
import { useEffect, useRef, useState } from "react";
import { drawVisual, storyFontsReady } from "@/lib/story/drawVisual";

type Shown = { key: number; visual: string; card: string | null };

/** One picture, drawn once from the fixed tables (and again when the display font arrives). */
function Pic({ s, leaving, flat }: { s: Shown; leaving: boolean; flat: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [font, setFont] = useState(0);
  useEffect(() => { let on = true; void storyFontsReady().then(() => { if (on) setFont(1); }); return () => { on = false; }; }, []);
  useEffect(() => {
    const c = ref.current, ctx = c?.getContext("2d");
    if (c && ctx) drawVisual(ctx, c.width, c.height, s.visual, s.card);
  }, [s.visual, s.card, font]);
  return <canvas ref={ref} width={600} height={400} className={leaving ? "lp-sp-pic lp-sp-out" : "lp-sp-pic lp-sp-in"} data-testid={leaving ? undefined : flat ? "story-flat" : "story-panel-pic"} />;
}

/**
 * The story picture as a framed panel in the page. Used where the 3D board is small or missing: phones and narrow windows
 * (< 900 px wide, where the cloth on the board is hidden), and any browser with no WebGL (`flat`). Same tables, same drawing
 * code as the board (src/lib/story/drawVisual.ts); nothing is loaded. Decorative here (aria-hidden): the card under the
 * caption names the picture for screen readers and carries the honest label.
 * Motion (DESIGN_LAWS.md): the new picture comes in (fade + small rise, 220 ms ease-out) over the old one, which fades out
 * in 180 ms. Reduced motion: fades only (landing.css).
 */
export default function StoryFlat({ shown, flat }: { shown: Shown; flat: boolean }) {
  const [list, setList] = useState<Shown[]>([shown]);
  useEffect(() => {
    setList((l) => (l[l.length - 1]?.key === shown.key ? l : [...l.slice(-1), shown]));
    const t = setTimeout(() => setList((l) => l.slice(-1)), 240);
    return () => clearTimeout(t);
  }, [shown]);
  return (
    <div className="lp-story-panel" aria-hidden data-testid="story-panel">
      <div className="lp-sp-frame">
        <div className="lp-sp-win">
          {list.map((s, i) => <Pic key={s.key} s={s} leaving={i < list.length - 1} flat={flat} />)}
        </div>
      </div>
    </div>
  );
}
