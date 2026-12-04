"use client";
import { useEffect, useRef, useState } from "react";
import { CUTOUTS, type CutoutId } from "./cutouts";

/**
 * Leo or Mia waving and leaning on a plan card (renders of our own GLB rigs, ASSET_LICENSES.md "Landing tutor cut-outs").
 * Decorative (alt=""): the card beside it carries the words. AVIF first, WebP fallback, width/height set (no layout shift).
 * The CSS places the image so its leaning hand (`hand`, % of the image) sits on the card's top corner.
 * If the files cannot load (blocked, offline, missing) the whole figure hides: the cards stand alone, never a broken-image frame in the sky.
 */
export default function Cutout({ who, eager = false, className }: { who: CutoutId; eager?: boolean; className?: string }) {
  const c = CUTOUTS[who];
  const [gone, setGone] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => { const i = img.current; if (i && i.complete && i.naturalWidth === 0) setGone(true); }, []); // failed before this script ran
  const set = (ext: string) => c.widths.map((w) => `${c.base}-${w}.${ext} ${w}w`).join(", ");
  const w = c.widths[0], h = Math.round(w * c.ratio);
  const sizes = "(max-width: 999px) 150px, 285px";
  return (
    <picture className={`${className ?? `lp-cut lp-cut-${who}`}${gone ? " lp-cut-gone" : ""}`} style={{ "--hx": `${c.hand[0]}`, "--hy": `${c.hand[1]}`, "--ratio": `${c.ratio}` } as React.CSSProperties} data-testid={`cutout-${who}`}>
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
      <img ref={img} src={`${c.base}-${c.widths[1]}.webp`} alt="" width={w} height={h} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setGone(true)} {...(eager ? { fetchPriority: "high" as const } : {})} />
    </picture>
  );
}
