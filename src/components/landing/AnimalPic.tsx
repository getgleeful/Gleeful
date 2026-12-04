"use client";
import { useEffect, useRef, useState } from "react";
import { ANIMAL_FILES, type AnimalId } from "./animalFiles";

/** One backdrop animal (a render of our own Tripo clay model, ASSET_LICENSES.md "Backdrop animal cut-out"). AVIF first, WebP fallback, lazy, decorative.
 *  If the file cannot load the figure hides (no broken-image frame). */
export default function AnimalPic({ id, className }: { id: AnimalId; className?: string }) {
  const a = ANIMAL_FILES[id];
  const [gone, setGone] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => { const i = img.current; if (i && i.complete && i.naturalWidth === 0) setGone(true); }, []);
  const set = (ext: string) => a.widths.map((w) => `${a.base}-${w}.${ext} ${w}w`).join(", ");
  const w = a.widths[1], h = Math.round(w * a.ratio);
  return (
    <picture className={`lp-an lp-an-${id}${className ? ` ${className}` : ""}${gone ? " lp-an-gone" : ""}`} data-testid={`animal-${id}`}>
      <source type="image/avif" srcSet={set("avif")} sizes="(max-width: 899px) 110px, 190px" />
      <source type="image/webp" srcSet={set("webp")} sizes="(max-width: 899px) 110px, 190px" />
      <img ref={img} src={`${a.base}-${w}.webp`} alt="" width={w} height={h} loading="lazy" decoding="async" onError={() => setGone(true)} />
    </picture>
  );
}
