"use client";
import { useEffect, useRef, useState } from "react";
import { fx } from "@/components/scene/shared";
import { emitBeat } from "@/lib/sound/events";
import { ChalkPyramid, EgyptArt, MarketArt } from "./art";
import { align, awningSim, css, egyptLayer, EGYPT, marketLayer, marketSpots, orangePos, view, ART, type Sim, type View } from "./layout";
import { beatOf, MATH, orangesAt, sceneAt, STORY_END, T, tweens, type SceneId } from "./timeline";
import { ASK_NOTE, EGYPT_COPY, MARKET_COPY } from "./copy";
import BounceText from "../BounceText";
import { playSfx } from "@/lib/sound";

/**
 * The field trip (founder brief, 5 Dec 2026): ONE full-screen sticky stage inside ONE native scroll track. The classroom canvas, the
 * drawn scenes, the light and the captions are all driven from the same scroll progress value, so there are no sections sliding over
 * each other: the camera moves and the world changes inside one frame.
 *
 * - Native scroll only: a passive scroll listener and requestAnimationFrame. No wheel or touch listeners, no preventDefault, no snap.
 * - Every frame is a pure function of the scroll position (timeline.ts, layout.ts): scrolling up retraces the camera path, and a flick
 *   lands on the right scene with the right caption and object state.
 * - The scripted examples never call the tutor: scrolling or tapping a story object only moves pictures or opens a short note.
 * - Reduced motion or no JavaScript: the stage is not pinned (`.lp-pin` is never set) and each scene is a finished still with its words,
 *   one under the other (landing.css "Field trip, not pinned").
 */
type LayerRef = { el: HTMLElement; depth: number; id: string };
const layersOf = (root: Element): LayerRef[] => Array.from(root.querySelectorAll<HTMLElement>("[data-l]")).map((el) => ({ el, depth: Number(el.dataset.depth), id: el.dataset.l ?? "" }));
const put = (el: HTMLElement | SVGElement | null, m: Sim) => { if (el) { el.style.transform = css(m); el.style.opacity = m.o < 0.999 ? m.o.toFixed(3) : ""; } };

export default function FieldTrip() {
  const stage = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState(false);
  const stoneBtn = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const closeNote = useRef<() => void>(() => {});
  closeNote.current = () => { if (note) setNote(false); };

  useEffect(() => {
    const st = stage.current, track = st?.closest<HTMLElement>("[data-trip-track]"), root = st?.closest<HTMLElement>(".lp");
    if (!st || !track || !root) return;
    const q = <E extends Element = HTMLElement>(sel: string) => st.querySelector<E>(sel);
    const qa = <E extends Element = HTMLElement>(sel: string) => Array.from(st.querySelectorAll<E>(sel));
    const egypt = q(".tr-egypt")!, market = q(".tr-market")!;
    const heroSec = track.querySelector<HTMLElement>(".lp-class"), heroUi = track.querySelector<HTMLElement>(".lp-class-ui");
    const eLayers = layersOf(egypt), mLayers = layersOf(market);
    const cat = track.querySelector<HTMLElement>(".lp-onestage .lp-bd-hello");
    let lastMoved = -1;
    const eArt = egypt.querySelector<HTMLElement>(".tr-art")!, veil = q(".tr-veil")!, chalk = q<SVGElement>("[data-trip=chalk]")!;
    const eCap = egypt.querySelector<HTMLElement>(".tr-cap")!, mCap = market.querySelector<HTMLElement>(".tr-cap")!, eq = q(".tr-eq")!;
    const block = q<SVGGElement>("[data-trip=block]")!, grooves = qa<SVGLineElement>("[data-trip=groove]");
    const stone = stoneBtn.current!, cloth = q(".tr-cloth")!;
    const oranges = qa<SVGGElement>("[data-trip=orange]"), counts = qa<SVGTextElement>("[data-trip=count]");
    const crates = qa<SVGGElement>("[data-trip=crate]"), bBack = qa<SVGGElement>("[data-trip=basket-back]"), bFront = qa<SVGGElement>("[data-trip=basket-front]"), mia = q<SVGGElement>("[data-trip=mia]")!;
    const rm = window.matchMedia?.("(prefers-reduced-motion: reduce)");

    let v: View = view(window.innerWidth, st.clientHeight || window.innerHeight);
    let scene: SceneId | null = null, pinned = false, raf = 0, lastP = -1;
    const xu = (ax: number) => (ax - ART.w / 2) * v.k + v.W / 2, yu = (ay: number) => (ay - ART.h / 2) * v.k + v.H / 2;
    const at = (m: Sim, ax: number, ay: number): [number, number] => [m.s * xu(ax) + m.x, m.s * yu(ay) + m.y];

    /** Things that depend on the screen's shape only: where the market's props stand, where the chalk pyramid sits. */
    const layout = () => {
      v = view(window.innerWidth, st.clientHeight || window.innerHeight);
      const sp = marketSpots(v.portrait), tr = (p: readonly [number, number]) => `translate(${p[0]} ${p[1]}) scale(${sp.scale})`;
      crates.forEach((c) => c.setAttribute("transform", tr(sp.crate)));
      bBack.forEach((b, i) => b.setAttribute("transform", tr(sp.baskets[i])));
      bFront.forEach((b, i) => b.setAttribute("transform", tr(sp.baskets[i])));
      mia.setAttribute("transform", `translate(${sp.mia.x} ${sp.mia.top}) scale(${sp.mia.s})`);
      q<SVGGElement>("[data-trip=stand]")?.setAttribute("display", sp.stand ? "inline" : "none");
      qa<SVGGElement>("[data-trip=drop]").forEach((g) => g.setAttribute("transform", `translate(0 ${sp.drop})`)); // phones: the counter sits lower, under the question
      const a = align(v);
      fx.tripAlign = { hFrac: a.hFrac, cyFrac: a.cyFrac };
      chalk.style.width = `${a.w}px`; chalk.style.height = `${a.h}px`;
      chalk.style.left = `${a.cx - a.w / 2}px`; chalk.style.top = `${a.cy - a.h / 2}px`;
      fx.landingTextLeft = window.innerWidth >= 900; // the hero's words sit left on wide screens: the camera puts the tutors right of centre
    };

    const setOranges = (p: number) => {
      const o = orangesAt(p), sp = marketSpots(v.portrait);
      oranges.forEach((el, i) => { const s = o.oranges[i], [x, y] = orangePos(v.portrait, i, s.t, s.basket, s.slot); el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sp.scale})`); });
      counts.forEach((el, i) => { const n = String(o.counts[i]); if (el.textContent !== n) el.textContent = n; });
      if (pinned && lastMoved >= 0 && Math.abs(o.moved - lastMoved) === 1) playSfx("sfx-pop"); // one orange landed (or was taken back): a pop. A flick moves several at once and stays quiet.
      lastMoved = o.moved;
      market.dataset.moved = String(o.moved);
    };

    const apply = (p: number) => {
      const tw = tweens(p), sc = sceneAt(p);
      st.dataset.p = p.toFixed(4);
      fx.tripDolly = tw.dolly;
      // The classroom's words are the nearest layer: they leave first.
      if (heroUi && heroSec) {
        heroUi.style.opacity = tw.heroOut > 0 ? (1 - tw.heroOut).toFixed(3) : "";
        heroUi.style.transform = tw.heroOut > 0 ? `translate3d(0,${(-56 * tw.heroOut).toFixed(1)}px,0) scale(${(1 + 0.06 * tw.heroOut).toFixed(4)})` : "";
        // the cat on the floor is nearer still: it slides off the bottom corner faster than anything else
        if (cat) { cat.style.opacity = tw.heroOut > 0 ? (1 - tw.heroOut).toFixed(3) : ""; cat.style.transform = tw.heroOut > 0 ? `translate3d(${(-90 * tw.heroOut).toFixed(1)}px,${(150 * tw.heroOut).toFixed(1)}px,0) scale(${(1 + 0.5 * tw.heroOut).toFixed(3)})` : ""; }
        const off = tw.heroOut >= 1;
        heroSec.style.visibility = off ? "hidden" : "";
        heroSec.inert = off;
      }
      // Egypt: on from the moment the drawn board takes over until the cloth is the market's.
      const eOn = p >= T.veilIn[0] && p < T.swap;
      egypt.style.visibility = eOn ? "visible" : "hidden";
      egypt.inert = sc !== "egypt" || tw.egyptCap < 0.5;
      if (eOn) {
        eArt.style.visibility = p >= T.veilIn[1] ? "visible" : "hidden"; // nothing of Egypt shows until the drawn board fully covers the 3D one
        const a = align(v);
        if (tw.iris < 1) {
          veil.style.visibility = "visible";
          veil.style.opacity = tw.veil.toFixed(3);
          const R = Math.hypot(v.W, v.H) * 1.15, r1 = tw.iris * R, f = r1 * 0.5 + 30;
          const mask = tw.iris > 0 ? `radial-gradient(circle at ${a.cx.toFixed(0)}px ${a.cy.toFixed(0)}px, transparent ${Math.max(0, r1 - f).toFixed(0)}px, #000 ${r1.toFixed(0)}px)` : "none";
          veil.style.maskImage = mask; veil.style.setProperty("-webkit-mask-image", mask);
        } else veil.style.visibility = "hidden";
        const co = tw.veil * tw.chalk;
        chalk.style.visibility = co > 0.004 ? "visible" : "hidden";
        chalk.style.opacity = co.toFixed(3);
        let mid: Sim | null = null;
        for (const l of eLayers) {
          const m = egyptLayer(v, tw, l.depth); put(l.el, m);
          if (l.id === "e-mid") mid = m;
          if (l.id === "e-pyr" && co > 0.004) { // the chalk lines stay on the stone pyramid while it pulls back
            const Py = EGYPT.pyramid, [x0, y0] = at(m, Py.cx - Py.halfW, Py.apexY), w = 2 * Py.halfW * v.k * m.s, h = (Py.baseY - Py.apexY) * v.k * m.s;
            chalk.style.left = `${x0.toFixed(1)}px`; chalk.style.top = `${y0.toFixed(1)}px`; chalk.style.width = `${w.toFixed(1)}px`; chalk.style.height = `${h.toFixed(1)}px`;
          }
        }
        const B = EGYPT.block, bx = B.x - B.travel * tw.block;
        block.setAttribute("transform", `translate(${bx.toFixed(1)} ${B.y})`);
        grooves.forEach((g) => g.setAttribute("x2", (bx + 90).toFixed(1)));
        eCap.style.opacity = tw.egyptCap.toFixed(3);
        eCap.style.transform = `translate3d(${(-28 * (1 - tw.egyptCap)).toFixed(1)}px,0,0)`;
        if (mid) { const [sx, sy] = at(mid, bx + 14 * B.scale, B.y - 60 * B.scale), d = 186 * B.scale * v.k * mid.s; stone.style.transform = `translate3d(${(sx - d / 2).toFixed(1)}px,${(sy - d / 2).toFixed(1)}px,0)`; stone.style.width = stone.style.height = `${d.toFixed(0)}px`; stone.style.opacity = tw.egyptCap.toFixed(3); }
      }
      else { eArt.style.visibility = "hidden"; veil.style.visibility = "hidden"; chalk.style.visibility = "hidden"; } // a child set to "visible" would show through its hidden scene
      cloth.style.opacity = tw.cloth.toFixed(3);
      cloth.style.visibility = tw.cloth > 0.004 ? "visible" : "hidden";
      cloth.style.backgroundPositionX = `${(p * 2600 * v.k).toFixed(0)}px`;
      // The market: on from the moment the cloth changes hands.
      const mOn = p >= T.swap;
      market.style.visibility = mOn ? "visible" : "hidden";
      market.inert = sc !== "market";
      if (mOn) {
        let counter: Sim | null = null;
        for (const l of mLayers) { const m = l.id === "m-awning" ? awningSim(v, tw) : marketLayer(v, tw, l.depth); put(l.el, m); if (l.id === "m-counter") counter = m; }
        setOranges(p);
        mCap.style.opacity = tw.marketCap.toFixed(3);
        mCap.style.transform = `translate3d(0,${(18 * (1 - tw.marketCap)).toFixed(1)}px,0)`;
        if (counter) { const sp = marketSpots(v.portrait), [ex, ey] = at(counter, sp.eq[0], sp.eq[1]); eq.style.transform = `translate3d(${ex.toFixed(1)}px,${ey.toFixed(1)}px,0) translate(-50%,-50%) scale(${(0.9 + 0.1 * tw.equation).toFixed(3)})`; eq.style.opacity = tw.equation.toFixed(3); }
      }
      if (sc !== scene) {
        scene = sc;
        track.dataset.scene = sc;
        emitBeat(beatOf(sc)); // the sound engine crossfades; the 3D canvas rests while the classroom is out of view
        closeNote.current();
      }
    };

    /** Not pinned (reduced motion): every scene is a finished still. Clear whatever the camera wrote. */
    const still = () => {
      fx.tripDolly = 0;
      for (const l of [...eLayers, ...mLayers]) { l.el.style.transform = ""; l.el.style.opacity = ""; }
      for (const el of [egypt, market, eArt]) { el.style.visibility = ""; }
      egypt.inert = false; market.inert = false;
      for (const el of [eCap, mCap, eq, stone]) { el.style.opacity = ""; el.style.transform = ""; }
      veil.style.visibility = "hidden"; chalk.style.visibility = "hidden"; cloth.style.visibility = "hidden";
      if (heroUi && heroSec) { heroUi.style.opacity = ""; heroUi.style.transform = ""; heroSec.style.visibility = ""; heroSec.inert = false; }
      if (cat) { cat.style.opacity = ""; cat.style.transform = ""; }
      const B = EGYPT.block; block.setAttribute("transform", `translate(${B.x - B.travel} ${B.y})`);
      setOranges(1);
      // the stone's button sits on the stone in the still picture
      const k = Math.max(egypt.clientWidth / ART.w, egypt.clientHeight / ART.h), f = v.portrait ? EGYPT.focus : ART.w / 2, d = 186 * B.scale * k;
      stone.style.width = stone.style.height = `${d}px`;
      stone.style.transform = `translate3d(${(B.x - B.travel + 14 * B.scale - f) * k + egypt.clientWidth / 2 - d / 2}px,${(B.y - 60 * B.scale - ART.h / 2) * k + egypt.clientHeight / 2 - d / 2}px,0)`;
      track.dataset.scene = "classroom"; scene = null;
    };

    const progress = () => {
      const r = track.getBoundingClientRect(), span = r.height - v.H;
      return span > 40 ? Math.min(1, Math.max(0, -r.top / span)) * STORY_END : 0;
    };
    const update = () => {
      raf = 0;
      if (!pinned) return;
      const p = progress();
      if (p === lastP) return;
      lastP = p;
      apply(p);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    const onResize = () => { layout(); lastP = -1; if (pinned) onScroll(); else still(); };
    const setPin = () => {
      pinned = !rm?.matches;
      root.classList.toggle("lp-pin", pinned);
      layout(); lastP = -1;
      if (pinned) update(); else still();
    };

    /** "Scroll to explore" and the header's Try free: move the page for the visitor (only because they clicked). */
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("[data-trip-go]") as HTMLElement | null;
      if (!a) return;
      const to = a.dataset.tripGo;
      if (to === "ask") {
        e.preventDefault();
        window.scrollTo({ top: track.getBoundingClientRect().top + window.scrollY, behavior: "instant" as ScrollBehavior });
        window.dispatchEvent(new CustomEvent("gleeful:meet", { detail: a.dataset.askQ ? { q: a.dataset.askQ, who: a.dataset.askWho } : {} })); // with a question: the hero picks the tutor and asks the live tutor
      } else if (to === "egypt" && pinned) {
        e.preventDefault();
        const span = track.getBoundingClientRect().height - v.H;
        window.scrollTo({ top: track.getBoundingClientRect().top + window.scrollY + (span * (T.egyptIn[1] + 0.004)) / STORY_END, behavior: "smooth" });
      }
    };

    setPin();
    emitBeat(1);
    rm?.addEventListener?.("change", setPin);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("click", onClick);
    return () => {
      rm?.removeEventListener?.("change", setPin);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("click", onClick);
      if (raf) cancelAnimationFrame(raf);
      root.classList.remove("lp-pin");
      fx.tripDolly = 0; fx.landingTextLeft = false;
    };
  }, []);

  // The stone's note: opens in place (the page never moves), Escape or the button closes it, focus goes back to the stone.
  useEffect(() => { if (note) noteRef.current?.focus({ preventScroll: true }); }, [note]);
  const shut = () => { setNote(false); stoneBtn.current?.focus({ preventScroll: true }); };

  return (
    <div className="tr-stage" ref={stage} data-testid="trip-stage">
      <section className="tr-scene tr-egypt" id="trip-egypt" aria-labelledby="trip-egypt-h" data-testid="trip-egypt">
        <EgyptArt />
        <div className="tr-veil" aria-hidden="true" />
        <ChalkPyramid />
        <button type="button" ref={stoneBtn} className="tr-stone" aria-expanded={note} aria-controls="trip-stone-note" onClick={() => setNote((n) => !n)} data-testid="trip-stone">
          <span className="tr-stone-ring" aria-hidden="true" />
          <span className="tr-sr">{EGYPT_COPY.stoneLabel}</span>
        </button>
        <div className="tr-cap tr-cap-egypt">
          <p className="tr-place" data-testid="trip-egypt-place">{EGYPT_COPY.place}</p>
          <BounceText as="h2" id="trip-egypt-h" className="tr-q" text={EGYPT_COPY.question} />
          <p className="tr-line">{EGYPT_COPY.line}</p>
          <p className="tr-hint"><button type="button" className="tr-textbtn" aria-expanded={note} aria-controls="trip-stone-note" onClick={() => setNote((n) => !n)}>{EGYPT_COPY.hint}</button></p>
          <p className="tr-ask"><a className="tr-askbtn" href="#beat-hello" data-trip-go="ask" data-ask-q={EGYPT_COPY.question} data-ask-who={EGYPT_COPY.who} data-testid="trip-ask-egypt">{EGYPT_COPY.ask}</a><span className="tr-asknote">{ASK_NOTE}</span></p>
        </div>
        {note && (
          <div id="trip-stone-note" ref={noteRef} className="tr-note" role="dialog" aria-label={EGYPT_COPY.noteTitle} tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape") shut(); }} data-testid="trip-stone-note">
            <p className="tr-note-h">{EGYPT_COPY.noteTitle}</p>
            <p>{EGYPT_COPY.note}</p>
            <button type="button" className="tr-textbtn" onClick={shut}>Close</button>
          </div>
        )}
      </section>

      <section className="tr-scene tr-market" id="trip-market" aria-labelledby="trip-market-h" data-testid="trip-market">
        <MarketArt />
        <div className="tr-cap tr-cap-market">
          <p className="tr-place tr-place-market">{MARKET_COPY.place}</p>
          <BounceText as="h2" id="trip-market-h" className="tr-q" text={MARKET_COPY.question} />
          <p className="tr-line">{MARKET_COPY.line}</p>
          <p className="tr-ask"><a className="tr-askbtn" href="#beat-hello" data-trip-go="ask" data-ask-q={MARKET_COPY.question} data-ask-who={MARKET_COPY.who} data-testid="trip-ask-market">{MARKET_COPY.ask}</a><span className="tr-asknote">{ASK_NOTE}</span></p>
        </div>
        <p className="tr-eq" data-testid="trip-eq"><span aria-hidden="true">{MATH.total} ÷ {MATH.baskets} = {MATH.each}</span><span className="tr-sr">{MARKET_COPY.answer}</span></p>
      </section>

      <div className="tr-cloth" aria-hidden="true" />
      <div className="tr-grain" aria-hidden="true" />
    </div>
  );
}
