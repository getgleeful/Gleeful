"use client";
import { useEffect, useRef } from "react";
import Cutout from "./Cutout";
import { Icon } from "./icons";
import BounceText from "./BounceText";
import { MATH } from "./scenes";

/**
 * Beat 3 of the one stage: Fair Share Market (stage E). A crate of 12 oranges, 3 baskets; as the visitor scrolls through the beat the
 * oranges hop from the crate into the baskets one by one, round and round (orange i goes to basket i mod 3), so each basket ends with 4.
 *
 * How it moves: real SVG in the page, driven by ONE css variable. The scroll driver below writes `--p` (0 to 1, how far through the beat)
 * on the beat (so the oranges, the counts and the answer all share it); every orange works out its own progress from it in CSS (`--t`) and hops along an arc. No canvas, no per-frame style writes
 * on 12 elements. Native scroll only (a sticky frame, no scroll hijack, no scroll-snap, passive listener).
 * Static state: `--p` defaults to 1 in CSS, so with no JavaScript or with reduced motion the 12 oranges are already sorted 4 / 4 / 4 and the
 * sentence says so. The sentence and the label are plain text in the page in every mode.
 * Honesty: the label says it is a pretend market. The numbers come from the `market` world (registry.ts; tests/landingMath.test.ts keeps them equal).
 */
const BASKET_X = [310, 430, 550] as const;
const SLOT: readonly (readonly [number, number])[] = [[-30, 298], [30, 298], [0, 298], [0, 270]];
const R = 15;
type Orange = { i: number; x0: number; y0: number; dx: number; dy: number; s: number };
/** Pure layout (exported for the tests): crate position, destination and scroll window of each orange. */
export function orangeLayout(total: number = MATH.total, baskets: number = MATH.baskets): Orange[] {
  return Array.from({ length: total }, (_, i) => {
    const row = Math.floor(i / 4), col = i % 4; // the top row of the pile goes first
    const x0 = 56 + col * 38, y0 = 262 + row * 32;
    const b = i % baskets, k = Math.floor(i / baskets);
    const [sx, sy] = SLOT[k % SLOT.length];
    return { i, x0, y0, dx: BASKET_X[b] + sx - x0, dy: sy - y0, s: 0.05 + i * 0.065 };
  });
}

export default function MarketBeat() {
  const sec = useRef<HTMLElement>(null);
    useEffect(() => {
    const el = sec.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const root = el.closest(".lp");
      const rm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (rm || !root?.classList.contains("lp-pin")) { el.style.removeProperty("--p"); return; } // the static, sorted state
      const r = el.getBoundingClientRect(), span = r.height - window.innerHeight;
      const p = span > 40 ? Math.min(1, Math.max(0, -r.top / span)) : 1;
      el.style.setProperty("--p", p.toFixed(4));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    const mo = new MutationObserver(onScroll); // StageNav adds .lp-pin after mount
    const root = el.closest(".lp");
    if (root) mo.observe(root, { attributes: true, attributeFilter: ["class"] });
    onScroll();
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); mo.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, []);

  const oranges = orangeLayout();
  return (
    <section ref={sec} id="beat-math" data-beat-n="3" className="lp-sec lp-bm" aria-labelledby="b-math" data-testid="beat-math">
      <div className="lp-bm-stick">
        <div className="lp-bm-text">
          <p className="lp-kicker"><Icon name="gradCap" size={18} /> {MATH.kicker}</p>
          <BounceText as="h2" id="b-math" className="lp-sec-h lp-bm-h" text={MATH.h2} />
          <p className="lp-sec-line">{MATH.line}<span className="lp-bm-hint"> {MATH.hint}</span></p>
          <p className="lp-bm-q" data-testid="math-question"><span className="lp-sr">The question: </span>{MATH.question}</p>
          <p className="lp-bm-a" data-testid="math-answer">{MATH.answer}</p>
          <p className="lp-bm-note">{MATH.note}</p>
          <a className="lp-btn lp-btn-main lp-cta lp-bm-go" href="/learn" data-testid="math-try">{MATH.cta} <Icon name="arrowRight" size={18} /></a>
        </div>
        <figure className="lp-bm-fig">
          <div className="lp-bm-wrap">
            <svg className="lp-bm-svg" viewBox="0 0 760 400" role="img" aria-label={MATH.alt} focusable="false" data-testid="math-scene">
              <defs>
                <radialGradient id="mk-or" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#FFC15A" /><stop offset=".55" stopColor="#F28B22" /><stop offset="1" stopColor="#D8661A" /></radialGradient>
              </defs>
              {/* the stall: striped awning and two posts */}
              <rect x="0" y="0" width="760" height="400" fill="#CFEAF0" />
              <rect x="0" y="330" width="760" height="70" fill="#E9CFA0" />
              <rect x="38" y="64" width="10" height="266" fill="#A57A4D" /><rect x="712" y="64" width="10" height="266" fill="#A57A4D" />
              {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${14 + i * 62} 28 h62 l${i % 2 ? -6 : 6} 52 h-62 z`} fill={i % 2 ? "#FBF4E6" : "#E2793A"} />)}
              {/* the crate */}
              <path d="M30 338 h188 l-10 34 h-168z" fill="#B98350" />
              <path d="M30 338 h188 v6 h-188z" fill="#D9A56A" />
              <path d="M56 354 h136 M52 364 h144" stroke="#8E5F33" strokeWidth="2" strokeLinecap="round" />
              {/* the baskets: oranges first, then the basket front over their lower part */}
              <g className="lp-mk-oranges">
                {oranges.map((o) => (
                  <g key={o.i} className="lp-mk-or" data-testid="orange" style={{ "--x0": `${o.x0}px`, "--y0": `${o.y0}px`, "--dx": `${o.dx}px`, "--dy": `${o.dy}px`, "--s": o.s, "--h": "62px" } as React.CSSProperties}>
                    <circle r={R} fill="url(#mk-or)" stroke="#B2500F" strokeWidth="1.5" />
                    <ellipse cx="-5" cy="-6" rx="4.5" ry="3" fill="#FFF0C8" opacity=".7" />
                    <path d={`M0 -${R} q7 -9 14 -4 q-7 8 -14 4z`} fill="#4E9B3E" transform="translate(0 1)" />
                  </g>
                ))}
              </g>
              {BASKET_X.map((cx, b) => (
                <g key={b}>
                  <path d={`M${cx - 52} 304 h104 l-12 66 h-80z`} fill="#C99A5B" />
                  <path d={`M${cx - 52} 304 h104 v8 h-104z`} fill="#A57A4D" />
                  <path d={`M${cx - 44} 326 h88 M${cx - 40} 342 h80 M${cx - 34} 358 h68`} stroke="#8E5F33" strokeWidth="2" strokeLinecap="round" />
                  <text x={cx} y="394" textAnchor="middle" className="lp-mk-n" data-testid="basket-count">4</text>
                </g>
              ))}
              <text x="124" y="394" textAnchor="middle" className="lp-mk-n lp-mk-n12">12</text>
            </svg>
            <Cutout who="mia" className="lp-bm-tut" />
          </div>
          <figcaption className="lp-pretend" data-testid="math-label"><Icon name="sparkle" size={16} /> {MATH.label}</figcaption>
        </figure>
      </div>
    </section>
  );
}
