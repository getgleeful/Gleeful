"use client";
import { useEffect, useRef, useState } from "react";
import { fx } from "@/components/scene/shared";
import { emitBeat } from "@/lib/sound/events";
import { ChalkPyramid, EgyptArt, MarketArt } from "./art";
import { BookArt, Carrier, FromEarth, SpaceArt } from "./art2";
import { makeLater } from "./later";
import { align, awningSim, blockSpots, css, egyptLayer, EGYPT, MARKET, marketLayer, marketSpots, orangePos, view, ART, type Sim, type View } from "./layout";
import { beatOf, MATH, orangesAt, sceneAt, STORY_END, T, tweens, type SceneId } from "./timeline";
import { ASK_NOTE, EGYPT_COPY, FINALE_COPY, MARKET_COPY, marketSay, SPACE_COPY, STORY_COPY } from "./copy";
import { SPRITES, type SpriteId } from "./sprites";
import BounceText from "../BounceText";
import { playSfx, speakLine, stopLine } from "@/lib/sound";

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

/**
 * Leo or Mia standing in a scene and talking (founder, 5 Dec 2026: show that the characters talk, not just a text box). A render of our own
 * model (decorative, alt "") plus a speech bubble of real text. The picture leans toward the cursor or last touch and hops on a tap
 * (FieldTrip's pointer effect); the words change with the scroll. Not live AI: these are the tutor's fixed lines for the scene.
 */
function HostPic({ id }: { id: SpriteId }) {
  const s = SPRITES[id];
  return (
    <picture className="tr-host-pic" data-trip="hostpic">
      <source type="image/avif" srcSet={s.widths.map((w) => `${s.base}-${w}.avif ${w}w`).join(", ")} sizes="(max-width: 899px) 150px, 320px" />
      <img src={`${s.base}-${s.widths[1]}.webp`} alt="" width={s.widths[0]} height={Math.round(s.widths[0] * s.ratio)} loading="lazy" decoding="async" />
    </picture>
  );
}

export default function FieldTrip() {
  const stage = useRef<HTMLDivElement>(null);
  /** Which short note is open: the stone (Egypt), the Moon (space) or the word "crept" (the story). They open in place; the page never moves. */
  const [note, setNote] = useState<null | "stone" | "moon" | "crept">(null);
  const stoneBtn = useRef<HTMLButtonElement>(null), moonBtn = useRef<HTMLButtonElement>(null), wordBtn = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const closeNote = useRef<() => void>(() => {});
  closeNote.current = () => { if (note) setNote(null); };
  // Which control opened the note (the stone or its hint text): focus goes back there when it closes.
  const opener = useRef<HTMLElement | null>(null);
  const toggle = (n: "stone" | "moon" | "crept", from?: HTMLElement | null) => { if (note !== n) opener.current = from ?? null; setNote(note === n ? null : n); };
  // Leo's stone note speaks while it is open, however it opens; ANY way it closes (button, Escape, tap again, scrolling to another scene) stops the voice.
  // A deliberate open always plays, even right after the last time (review, 6 Dec 2026). Side effects live here, not in a state updater.
  const wasStone = useRef(false);
  useEffect(() => {
    if (note === "stone") speakLine(EGYPT_COPY.note, true);
    else if (wasStone.current) stopLine();
    wasStone.current = note === "stone";
  }, [note]);

  useEffect(() => {
    const st = stage.current, track = st?.closest<HTMLElement>("[data-trip-track]"), root = st?.closest<HTMLElement>(".lp");
    if (!st || !track || !root) return;
    const q = <E extends Element = HTMLElement>(sel: string) => st.querySelector<E>(sel);
    const qa = <E extends Element = HTMLElement>(sel: string) => Array.from(st.querySelectorAll<E>(sel));
    const egypt = q(".tr-egypt")!, market = q(".tr-market")!;
    const heroSec = track.querySelector<HTMLElement>(".lp-class"), heroUi = track.querySelector<HTMLElement>(".lp-class-ui");
    const eLayers = layersOf(egypt), mLayers = layersOf(market);
    const cat = track.querySelector<HTMLElement>(".lp-onestage .lp-bd-hello");
    const eHost = egypt.querySelector<HTMLElement>("[data-trip=host]")!, mBubble = q("[data-trip=bubble-market]")!;
    /** The tutor says a new line: swap the words and give the bubble (and the tutor) a small beat, so it reads as speech. */
    const say = (el: HTMLElement | null, text: string) => {
      if (!el || el.textContent === text) return;
      el.textContent = text;
      if (pinned) speakLine(text); // the recorded line, if there is one (after the first tap, sound on)
      if (rm?.matches || !pinned) return;
      el.closest(".tr-bubble")?.animate([{ translate: "0 5px" }, { translate: "0 0" }], { duration: 200, easing: "cubic-bezier(.2,.8,.2,1)" });
      el.closest(".tr-host")?.querySelector(".tr-host-pic")?.animate([{ translate: "0 0" }, { translate: "0 -6px" }, { translate: "0 0" }], { duration: 240, easing: "ease-out" });
    };
    let lastMoved = -1;
    const eArt = egypt.querySelector<HTMLElement>(".tr-art")!, veil = q(".tr-veil")!, chalk = q<SVGElement>("[data-trip=chalk]")!;
    const eCap = egypt.querySelector<HTMLElement>(".tr-cap")!, mCap = market.querySelector<HTMLElement>(".tr-cap")!, eq = q(".tr-eq")!;
    const block = q<SVGGElement>("[data-trip=block]")!, face = q<SVGGElement>("[data-trip=stone-face]")!, grooves = qa<SVGLineElement>("[data-trip=groove]");
    const stone = stoneBtn.current!, cloth = q(".tr-cloth")!;
    const oranges = qa<SVGGElement>("[data-trip=orange]"), counts = qa<SVGTextElement>("[data-trip=count]");
    const crates = qa<SVGGElement>("[data-trip=crate]"), bBack = qa<SVGGElement>("[data-trip=basket-back]"), bFront = qa<SVGGElement>("[data-trip=basket-front]"), mia = q<SVGGElement>("[data-trip=mia]")!;
    const rm = window.matchMedia?.("(prefers-reduced-motion: reduce)");

    let v: View = view(window.innerWidth, st.clientHeight || window.innerHeight);
    const later = makeLater(st, () => v);
    let scene: SceneId | null = null, pinned = false, raf = 0, lastP = -1;
    const xu = (ax: number) => (ax - ART.w / 2) * v.k + v.W / 2, yu = (ay: number) => (ay - ART.h / 2) * v.k + v.H / 2;
    const at = (m: Sim, ax: number, ay: number): [number, number] => [m.s * xu(ax) + m.x, m.s * yu(ay) + m.y];

    /** Things that depend on the screen's shape only: where the market's props stand, where the chalk pyramid sits. */
    const layout = () => {
      // Not pinned, the stage is as tall as all its stills, so the screen's shape comes from the window. The stills are always the wide
      // picture (the one the server renders): on a tall screen trip.css shows it whole, above the words.
      const real = view(window.innerWidth, pinned ? st.clientHeight || window.innerHeight : window.innerHeight);
      v = pinned ? real : { ...real, portrait: false };
      egypt.dataset.shape = v.portrait ? "tall" : "wide";
      const sp = marketSpots(v.portrait), tr = (p: readonly [number, number]) => `translate(${p[0]} ${p[1]}) scale(${sp.scale})`;
      crates.forEach((c) => c.setAttribute("transform", tr(sp.crate)));
      bBack.forEach((b, i) => b.setAttribute("transform", tr(sp.baskets[i])));
      bFront.forEach((b, i) => b.setAttribute("transform", tr(sp.baskets[i])));
      mia.setAttribute("transform", `translate(${sp.mia.x} ${sp.mia.top}) scale(${sp.mia.s})`);
      q<SVGGElement>("[data-trip=stand]")?.setAttribute("display", sp.stand ? "inline" : "none");
      qa<SVGGElement>("[data-trip=drop]").forEach((g) => g.setAttribute("transform", `translate(0 ${sp.drop})`)); // phones: the counter sits lower, under the question
      const a = align(real);
      fx.tripAlign = { hFrac: a.hFrac, cyFrac: a.cyFrac };
      chalk.style.width = `${a.w}px`; chalk.style.height = `${a.h}px`;
      chalk.style.left = `${a.cx - a.w / 2}px`; chalk.style.top = `${a.cy - a.h / 2}px`;
      later.layout();
      fx.landingTextLeft = window.innerWidth >= 900; // the hero's words sit left on wide screens: the camera puts the tutors right of centre
    };

    const setOranges = (p: number) => {
      const o = orangesAt(p), sp = marketSpots(v.portrait);
      oranges.forEach((el, i) => { const s = o.oranges[i], [x, y] = orangePos(v.portrait, i, s.t, s.basket, s.slot); el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sp.scale})`); });
      counts.forEach((el, i) => { const n = String(o.counts[i]); if (el.textContent !== n) el.textContent = n; });
      if (pinned && lastMoved >= 0 && Math.abs(o.moved - lastMoved) === 1) playSfx("sfx-pop"); // one orange landed (or was taken back): a pop. A flick moves several at once and stays quiet.
      lastMoved = o.moved;
      market.dataset.moved = String(o.moved);
      say(mBubble.querySelector<HTMLElement>("[data-trip=say-market]"), marketSay(o.moved, MATH.total));
    };

    const apply = (p: number) => {
      const tw = tweens(p), sc = sceneAt(p);
      st.dataset.p = p.toFixed(4);
      fx.tripDolly = p >= T.storyOut[0] ? 0 : tw.dolly; // on the way back the camera is on the desk, not at the board
      // The classroom's words are the nearest layer: they leave first.
      if (heroUi && heroSec) {
        const hv = Math.max(1 - tw.heroOut, tw.heroIn), back = tw.heroIn > 0;
        heroUi.style.opacity = hv < 1 ? hv.toFixed(3) : "";
        heroUi.style.transform = hv < 1 ? (back ? `translate3d(0,${(22 * (1 - hv)).toFixed(1)}px,0)` : `translate3d(0,${(-56 * (1 - hv)).toFixed(1)}px,0) scale(${(1 + 0.06 * (1 - hv)).toFixed(4)})`) : "";
        // the cat on the floor is nearer still: it slides off the bottom corner faster than anything else
        if (cat) { cat.style.opacity = hv < 1 ? hv.toFixed(3) : ""; cat.style.transform = hv < 1 && !back ? `translate3d(${(-90 * (1 - hv)).toFixed(1)}px,${(150 * (1 - hv)).toFixed(1)}px,0) scale(${(1 + 0.5 * (1 - hv)).toFixed(3)})` : ""; }
        const off = hv <= 0;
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
        const B = EGYPT.block, bs = blockSpots(v.portrait), R = EGYPT.ring, bx = bs.x - bs.travel * tw.block;
        block.setAttribute("transform", `translate(${bx.toFixed(1)} ${B.y})`);
        grooves.forEach((g) => g.setAttribute("x2", (bx + 90).toFixed(1)));
        eCap.style.opacity = tw.egyptCap.toFixed(3);
        eHost.style.opacity = tw.egyptCap.toFixed(3);
        eHost.style.transform = `translate3d(${(-60 * (1 - tw.egyptCap)).toFixed(1)}px,${(40 * (1 - tw.egyptCap)).toFixed(1)}px,0)`; // nearest layer: he steps in from the corner
        const es = eHost.querySelector<HTMLElement>("[data-trip=say-egypt]"); if (es) say(es, tw.block > 0.55 ? es.dataset.b! : es.dataset.a!);
        eCap.style.transform = `translate3d(${(-28 * (1 - tw.egyptCap)).toFixed(1)}px,0,0)`;
        if (mid) { const [sx, sy] = at(mid, bx + R.dx, B.y + R.dy), d = Math.max(48, bs.ring * v.k * mid.s); stone.style.transform = `translate3d(${(sx - d / 2).toFixed(1)}px,${(sy - d / 2).toFixed(1)}px,0)`; stone.style.width = stone.style.height = `${d.toFixed(0)}px`; stone.style.opacity = tw.egyptCap.toFixed(3); }
      }
      else { eArt.style.visibility = "hidden"; veil.style.visibility = "hidden"; chalk.style.visibility = "hidden"; } // a child set to "visible" would show through its hidden scene
      cloth.style.opacity = tw.cloth.toFixed(3);
      cloth.style.visibility = tw.cloth > 0.004 ? "visible" : "hidden";
      cloth.style.backgroundPositionX = `${(p * 2600 * v.k).toFixed(0)}px`;
      // The market: on from the moment the cloth changes hands.
      const mOn = p >= T.swap && p < T.marketOut[1];
      market.style.visibility = mOn ? "visible" : "hidden";
      market.style.opacity = tw.marketOut > 0 ? (1 - tw.marketOut).toFixed(3) : "";
      market.inert = sc !== "market" || tw.marketCap < 0.5;
      let counter: Sim | null = marketLayer(v, tw, MARKET.depth.counter);
      if (mOn) {
        for (const l of mLayers) { const m = l.id === "m-awning" ? awningSim(v, tw) : marketLayer(v, tw, l.depth); put(l.el, m); if (l.id === "m-counter") counter = m; }
        setOranges(p);
        mCap.style.opacity = tw.marketCap.toFixed(3);
        { // Mia's bubble sits beside her head (she is in the drawn scene, behind the counter)
          const sp = marketSpots(v.portrait), tut = marketLayer(v, tw, MARKET.depth.tutor), [bx, by] = at(tut, sp.mia.x - 118 * sp.mia.s, sp.mia.top + sp.drop + (v.portrait ? 190 : 70) * sp.mia.s); // phones: beside her shoulder, under the question
          mBubble.style.opacity = tw.marketCap.toFixed(3);
          mBubble.style.transform = `translate3d(${bx.toFixed(1)}px,${by.toFixed(1)}px,0) translate(-100%,-100%)`;
        }
        mCap.style.transform = `translate3d(0,${(18 * (1 - tw.marketCap)).toFixed(1)}px,0)`;
        if (counter) { const sp = marketSpots(v.portrait), [ex, ey] = at(counter, sp.eq[0], sp.eq[1]); eq.style.transform = `translate3d(${ex.toFixed(1)}px,${ey.toFixed(1)}px,0) translate(-50%,-50%) scale(${(0.9 + 0.1 * tw.equation).toFixed(3)})`; eq.style.opacity = tw.equation.toFixed(3); }
      }
      later.apply(p, tw, sc, counter);
      if (sc !== scene) {
        scene = sc;
        stopLine(); // a new scene: the last scene's line (or note) never keeps talking over it
        track.dataset.scene = sc;
        emitBeat(beatOf(sc)); // the sound engine crossfades; the 3D canvas rests while the classroom is out of view
        { // a tutor opens each scene with the line already in the bubble (say() only speaks a CHANGE, so the first line is spoken here)
          const sel = sc === "egypt" ? "[data-trip=say-egypt]" : sc === "market" ? "[data-trip=say-market]" : sc === "space" ? "[data-trip=say-space]" : "";
          const line = sel && pinned ? st.querySelector(sel)?.textContent : "";
          if (line) speakLine(line);
        }
        closeNote.current();
      }
    };

    /** Not pinned (reduced motion): every scene is a finished still. Clear whatever the camera wrote. */
    const still = () => {
      fx.tripDolly = 0;
      for (const l of [...eLayers, ...mLayers]) { l.el.style.transform = ""; l.el.style.opacity = ""; }
      for (const el of [egypt, market, eArt]) { el.style.visibility = ""; }
      egypt.inert = false; market.inert = false;
      for (const el of [eCap, mCap, eq, stone, eHost, mBubble]) { el.style.opacity = ""; el.style.transform = ""; }
      veil.style.visibility = "hidden"; chalk.style.visibility = "hidden"; cloth.style.visibility = "hidden";
      if (heroUi && heroSec) { heroUi.style.opacity = ""; heroUi.style.transform = ""; heroSec.style.visibility = ""; heroSec.inert = false; }
      if (cat) { cat.style.opacity = ""; cat.style.transform = ""; }
      const B = EGYPT.block; block.setAttribute("transform", `translate(${B.x - B.travel} ${B.y})`);
      setOranges(1);
      // the stone's button sits on the stone in the still picture, wherever the page's styles put that picture (read from the drawn stone itself)
      const fr = face.getBoundingClientRect(), er = egypt.getBoundingClientRect(), d = Math.max(48, Math.max(fr.width, fr.height) * 1.3);
      stone.style.width = stone.style.height = `${d.toFixed(0)}px`;
      stone.style.transform = `translate3d(${(fr.left + fr.width / 2 - er.left - d / 2).toFixed(1)}px,${(fr.top + fr.height / 2 - er.top - d / 2).toFixed(1)}px,0)`;
      market.style.opacity = "";
      later.still();
      track.dataset.scene = "classroom"; scene = null;
    };

    const progress = () => {
      const r = track.getBoundingClientRect(), span = r.height - v.H;
      return span > 40 ? Math.min(1, Math.max(0, -r.top / span)) * STORY_END : 0;
    };
    // Past the end of the trip the footer rises: the pinned classroom (card included) rises with it, like the end of a normal page,
    // so the footer never slides under the grown-ups card (founder, 7 Dec 2026). The same scroll frame, no new listener.
    let lifted = -1;
    const liftForFooter = () => {
      if (!heroSec) return;
      // Lift only once the footer actually reaches the lowest card (on phones the card sits high and never needs it).
      const foot = track.getBoundingClientRect().bottom, card = heroUi?.querySelector<HTMLElement>(".lp-card:last-of-type");
      const low = card ? card.getBoundingClientRect().bottom + Math.max(0, lifted) + 16 : v.H;
      const lift = pinned && foot < v.H ? Math.max(0, Math.round(low - foot)) : 0;
      if (lift === lifted) return;
      lifted = lift;
      heroSec.style.transform = lift ? `translate3d(0,${-lift}px,0)` : "";
      // the headline is the first thing to leave: it fades as it rises, so it never shows through the top bar
      const head = heroUi?.querySelector<HTMLElement>(".lp-class-head");
      if (head) head.style.opacity = lift ? Math.max(0, 1 - lift / 90).toFixed(2) : "";
    };
    const update = () => {
      raf = 0;
      liftForFooter();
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
      root.classList.toggle("lp-still", !pinned); // the stills are laid out by this script: only now may the stone's tap ring show
      layout(); lastP = -1;
      if (pinned) update(); else still();
    };

    /** "Scroll to explore" and the header's Try free: move the page for the visitor (only because they clicked). */
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("[data-trip-go]") as HTMLElement | null;
      if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // a new-tab click is the browser's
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

    // Not pinned (reduced motion): the classroom is a normal first screen, so its canvas rests whenever it is scrolled out of view.
    const io = heroSec && typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((es) => { if (!pinned) later.canvas(es.some((e) => e.isIntersecting)); }) : null;
    if (io && heroSec) io.observe(heroSec);
    // The tutors in the scenes lean toward the cursor or the last touch and give a small hop on a tap (as in the classroom, where their heads follow it).
    let lraf = 0, lx = 0;
    const lean = (e: PointerEvent) => { lx = (e.clientX / window.innerWidth) * 2 - 1; if (!lraf) lraf = requestAnimationFrame(() => { lraf = 0; st.style.setProperty("--lx", lx.toFixed(3)); }); };
    const hop = (e: PointerEvent) => { lean(e); if (rm?.matches) return; st.querySelectorAll<HTMLElement>("[data-trip=hostpic]").forEach((el) => { if (el.getClientRects().length) el.animate([{ translate: "0 0" }, { translate: "0 -12px" }, { translate: "0 0" }], { duration: 280, easing: "ease-out" }); }); };
    window.addEventListener("pointermove", lean, { passive: true });
    window.addEventListener("pointerdown", hop, { passive: true });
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
      window.removeEventListener("pointermove", lean); window.removeEventListener("pointerdown", hop); if (lraf) cancelAnimationFrame(lraf);
      document.removeEventListener("click", onClick);
      if (raf) cancelAnimationFrame(raf);
      root.classList.remove("lp-pin", "lp-still");
      io?.disconnect();
      stopLine(); // leaving the page (e.g. to /learn) silences the recorded line
      fx.tripDolly = 0; fx.landingTextLeft = false; later.reset(); // nothing of the trip is left in the shared scene state (the lesson app uses the same camera)
    };
  }, []);

  // A note opens in place (the page never moves); Escape or its button closes it and focus goes back to what opened it.
  useEffect(() => { if (note === "stone" || note === "moon") noteRef.current?.focus({ preventScroll: true }); }, [note]);
  const shut = () => { const from = opener.current?.isConnected ? opener.current : (note === "moon" ? moonBtn : note === "crept" ? wordBtn : stoneBtn).current; setNote(null); from?.focus({ preventScroll: true }); };

  return (
    <div className="tr-stage" ref={stage} data-testid="trip-stage">
      <section className="tr-scene tr-egypt" id="trip-egypt" aria-labelledby="trip-egypt-h" data-testid="trip-egypt">
        <EgyptArt />
        <div className="tr-veil" aria-hidden="true" />
        <ChalkPyramid />
        <button type="button" ref={stoneBtn} className="tr-stone" aria-expanded={note === "stone"} aria-controls="trip-stone-note" onClick={(e) => toggle("stone", e.currentTarget)} data-testid="trip-stone">
          <span className="tr-stone-ring" aria-hidden="true" />
          <span className="tr-sr">{EGYPT_COPY.stoneLabel}</span>
        </button>
        <div className="tr-cap tr-cap-egypt">
          <p className="tr-place" data-testid="trip-egypt-place">{EGYPT_COPY.place}</p>
          <BounceText as="h2" id="trip-egypt-h" className="tr-q" text={EGYPT_COPY.question} />
          <p className="tr-hint"><button type="button" className="tr-textbtn" aria-expanded={note === "stone"} aria-controls="trip-stone-note" onClick={(e) => toggle("stone", e.currentTarget)}>{EGYPT_COPY.hint}</button></p>
          <p className="tr-ask"><a className="tr-askbtn" href="#beat-hello" data-trip-go="ask" data-ask-q={EGYPT_COPY.question} data-ask-who={EGYPT_COPY.who} data-testid="trip-ask-egypt">{EGYPT_COPY.ask}</a><span className="tr-asknote">{ASK_NOTE}</span></p>
        </div>
        <div className="tr-host tr-host-egypt" data-trip="host" data-testid="trip-host-egypt">
          <HostPic id="leoPoint" />
          {note === "stone" ? (
            <div id="trip-stone-note" ref={noteRef} className="tr-bubble tr-bubble-note" role="dialog" aria-label={EGYPT_COPY.noteTitle} tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape") shut(); }} data-testid="trip-stone-note">
              <p className="tr-who">Leo</p>
              <p className="tr-note-h">{EGYPT_COPY.noteTitle}</p>
              <p>{EGYPT_COPY.note}</p>
              <button type="button" className="tr-textbtn" onClick={shut}>Close</button>
            </div>
          ) : (
            <div className="tr-bubble"><p className="tr-who">Leo</p><p data-trip="say-egypt" data-a={EGYPT_COPY.line} data-b={EGYPT_COPY.say2}>{EGYPT_COPY.line}</p></div>
          )}
        </div>
      </section>

      <section className="tr-scene tr-market" id="trip-market" aria-labelledby="trip-market-h" data-testid="trip-market">
        <MarketArt />
        <div className="tr-cap tr-cap-market">
          <p className="tr-place tr-place-market">{MARKET_COPY.place}</p>
          <BounceText as="h2" id="trip-market-h" className="tr-q" text={MARKET_COPY.question} />
          <p className="tr-ask"><a className="tr-askbtn" href="#beat-hello" data-trip-go="ask" data-ask-q={MARKET_COPY.question} data-ask-who={MARKET_COPY.who} data-testid="trip-ask-market">{MARKET_COPY.ask}</a><span className="tr-asknote">{ASK_NOTE}</span></p>
        </div>
        <div className="tr-bubble tr-bubble-market" data-trip="bubble-market" data-testid="trip-host-market"><p className="tr-who">Mia</p><p data-trip="say-market">{MARKET_COPY.line}</p></div>
        <p className="tr-eq" data-testid="trip-eq"><span aria-hidden="true">{MATH.total} ÷ {MATH.baskets} = {MATH.each}</span><span className="tr-sr">{MARKET_COPY.answer}</span></p>
      </section>

      <section className="tr-scene tr-space" id="trip-space" aria-labelledby="trip-space-h" data-testid="trip-space">
        <SpaceArt />
        <button type="button" ref={moonBtn} className="tr-stone tr-moonbtn" aria-expanded={note === "moon"} aria-controls="trip-moon-note" onClick={(e) => toggle("moon", e.currentTarget)} data-testid="trip-moon">
          <span className="tr-stone-ring" aria-hidden="true" />
          <span className="tr-sr">{SPACE_COPY.moonLabel}</span>
        </button>
        <div className="tr-cap tr-cap-dark tr-cap-space">
          <p className="tr-place tr-place-space">{SPACE_COPY.place}</p>
          <BounceText as="h2" id="trip-space-h" className="tr-q" text={SPACE_COPY.question} />
          <p className="tr-hint"><button type="button" className="tr-textbtn" aria-expanded={note === "moon"} aria-controls="trip-moon-note" onClick={(e) => toggle("moon", e.currentTarget)}>{SPACE_COPY.hint}</button></p>
          <p className="tr-ask"><a className="tr-askbtn" href="#beat-hello" data-trip-go="ask" data-ask-q={SPACE_COPY.question} data-ask-who={SPACE_COPY.who} data-testid="trip-ask-space">{SPACE_COPY.ask}</a><span className="tr-asknote">{ASK_NOTE}</span></p>
        </div>
        <FromEarth label={SPACE_COPY.fromEarth} name="Full Moon" />
        <div className="tr-host tr-host-space" data-trip="host" data-testid="trip-host-space">
          <HostPic id="leoSpace" />
          {note === "moon" ? (
            <div id="trip-moon-note" ref={noteRef} className="tr-bubble tr-bubble-note" role="dialog" aria-label={SPACE_COPY.noteTitle} tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape") shut(); }} data-testid="trip-moon-note">
              <p className="tr-who">Leo</p>
              <p className="tr-note-h">{SPACE_COPY.noteTitle}</p>
              <p>{SPACE_COPY.note}</p>
              <button type="button" className="tr-textbtn" onClick={shut}>Close</button>
            </div>
          ) : (
            <div className="tr-bubble"><p className="tr-who">Leo</p><p data-trip="say-space" data-a={SPACE_COPY.line}>{SPACE_COPY.line}</p></div>
          )}
        </div>
      </section>

      <section className="tr-scene tr-book" id="trip-story" aria-labelledby="trip-story-h" data-testid="trip-story">
        <BookArt />
        <div className="tr-cap tr-cap-dark tr-cap-book">
          <p className="tr-place tr-place-story">{STORY_COPY.place}</p>
          <BounceText as="h2" id="trip-story-h" className="tr-q" text={STORY_COPY.title} />
          <p className="tr-story" data-testid="trip-sentence">&ldquo;{STORY_COPY.before}<button type="button" ref={wordBtn} className="tr-word" aria-expanded={note === "crept"} aria-controls="trip-crept" aria-label={STORY_COPY.wordLabel} onClick={(e) => toggle("crept", e.currentTarget)} onKeyDown={(e) => { if (e.key === "Escape" && note === "crept") shut(); }} data-testid="trip-word">{STORY_COPY.word}</button>{STORY_COPY.after}&rdquo;</p>
          <p id="trip-crept" className="tr-meaning" role="status" data-testid="trip-meaning">{note === "crept" && <><b>{STORY_COPY.word}:</b> &ldquo;{STORY_COPY.meaning}&rdquo;</>}</p>
          <p className="tr-ask"><a className="tr-askbtn" href="#beat-hello" data-trip-go="ask" data-ask-q={STORY_COPY.question} data-ask-who={STORY_COPY.who} data-testid="trip-ask-story">{STORY_COPY.ask}</a><span className="tr-asknote">{ASK_NOTE}</span></p>
        </div>
        <div className="tr-host tr-host-story" data-trip="host" data-testid="trip-host-story">
          <HostPic id="miaPoint" />
          <div className="tr-bubble">
            <p className="tr-who">Mia</p>
            <p className="tr-say0" data-trip="say-story">{STORY_COPY.say}</p>
            <p className="tr-read" data-testid="trip-read">{STORY_COPY.question}</p>
            <p className="tr-clue" data-testid="trip-clue">{STORY_COPY.clue}</p>
          </div>
        </div>
      </section>

      <section className="tr-finale" aria-labelledby="trip-finale-h" data-testid="trip-finale">
        <BounceText as="h2" id="trip-finale-h" className="tr-q" text={FINALE_COPY.h} />
        <a className="tr-askbtn" href="#beat-hello" data-trip-go="ask">{FINALE_COPY.go}</a>
      </section>

      <Carrier />
      <div className="tr-cloth" aria-hidden="true" />
      <div className="tr-grain" aria-hidden="true" />
    </div>
  );
}
