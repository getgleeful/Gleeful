"use client";
import { useEffect, useRef } from "react";
import { drawVisual } from "@/lib/story/drawVisual";
import { visualById } from "@/lib/story/visuals";

/** The story visual as a small flat picture, for a browser with no WebGL (the 3D classroom is not drawn). Same tables, same drawing code. */
export default function StoryFlat({ visual, card }: { visual: string; card: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, ctx = c?.getContext("2d");
    if (c && ctx) drawVisual(ctx, c.width, c.height, visual, card);
  }, [visual, card]);
  return <canvas ref={ref} width={384} height={256} className="lp-flat" role="img" aria-label={visualById(visual)?.name ?? "a card"} data-testid="story-flat" />;
}
