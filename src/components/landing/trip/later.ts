import { fx } from "@/components/scene/shared";
import { ART, bigMoon, BOOK, bookSim, bookWidth, css, marketSpots, orangePos, orbitPoint, phasePath, readerSim, spaceLabels, spaceLayer, spaceSpots, spaceSystem, storySpots, type Sim, type View } from "./layout";
import { speakLine } from "@/lib/sound";
import { PHASE_SAY } from "./copy";
import { classroomShown, foxAt, lerp, MATH, moonAt, seg, smooth, T, type SceneId, type Tweens } from "./timeline";

/**
 * The second half of the field trip, driven from the same scroll value as the first (FieldTrip.tsx calls this every frame):
 * the last orange becomes the Moon, the Moon goes round Earth, rises onto a storybook page, and the book ends up on the classroom desk.
 * Pure placement: every style written here is a function of `p` and the screen's shape, so scrolling back retraces it.
 */
type LayerRef = { el: HTMLElement; depth: number; id: string };
const layersOf = (root: Element): LayerRef[] => Array.from(root.querySelectorAll<HTMLElement>("[data-l]")).map((el) => ({ el, depth: Number(el.dataset.depth), id: el.dataset.l ?? "" }));
const put = (el: HTMLElement | SVGElement | null, m: Sim) => { if (el) { el.style.transform = css(m); el.style.opacity = m.o < 0.999 ? Math.max(0, m.o).toFixed(3) : ""; } };
const geo = (a: number, b: number, t: number) => a * Math.pow(b / a, t);
const show = (el: HTMLElement | SVGElement | null, o: number, extra = "") => { if (el) { el.style.opacity = o.toFixed(3); el.style.visibility = o > 0.01 ? "visible" : "hidden"; if (extra) el.style.transform = extra; } };

export function makeLater(st: HTMLElement, getV: () => View) {
  const q = <E extends Element = HTMLElement>(sel: string) => st.querySelector<E>(sel);
  const qa = <E extends Element = HTMLElement>(sel: string) => Array.from(st.querySelectorAll<E>(sel));
  const space = q(".tr-space")!, book = q(".tr-book")!;
  const sLayers = layersOf(space), bLayers = layersOf(book);
  const carrier = q<SVGElement>("[data-trip=carrier]")!, cOrange = q<SVGElement>("[data-trip=carrier-orange]")!, cShade = q<SVGElement>("[data-trip=carrier-shade]")!, cGlow = q<SVGElement>("[data-trip=carrier-glow]")!;
  const oranges = qa<SVGGElement>("[data-trip=orange]"), counts = qa<SVGTextElement>("[data-trip=count]");
  const sCap = space.querySelector<HTMLElement>(".tr-cap")!, fe = q(".tr-fe")!, phase = q<SVGPathElement>("[data-trip=phase]")!, phaseName = q("[data-trip=phase-name]")!, moonBtn = q<HTMLButtonElement>(".tr-moonbtn")!;
  const keys = qa<SVGTextElement>("[data-trip=key]"), rays = qa<SVGGElement>("[data-ray]"), sunLabel = q<SVGTextElement>("[data-trip=sunlabel]")!, ring = q<SVGCircleElement>("[data-trip=ring]")!, earth = q<SVGGElement>("[data-trip=earth]")!, scale = q<SVGTextElement>("[data-trip=scale]")!, stillMoon = space.querySelector<SVGGElement>(".tr-still")!;
  const bCap = book.querySelector<HTMLElement>(".tr-cap")!, read = q(".tr-read")!, clue = q(".tr-clue")!;
  const sHost = space.querySelector<HTMLElement>("[data-trip=host]")!, bHost = book.querySelector<HTMLElement>("[data-trip=host]")!, say0 = q(".tr-say0")!;
  const speak = (el: HTMLElement | null, text: string) => { if (el && el.textContent !== text) { el.textContent = text; speakLine(text); el.closest(".tr-bubble")?.animate([{ translate: "0 5px" }, { translate: "0 0" }], { duration: 200, easing: "cubic-bezier(.2,.8,.2,1)" }); el.closest(".tr-host")?.querySelector(".tr-host-pic")?.animate([{ translate: "0 0" }, { translate: "0 -6px" }, { translate: "0 0" }], { duration: 240, easing: "ease-out" }); } };
  const fox = q<SVGGElement>("[data-trip=fox]")!, foxA = q<SVGGElement>("[data-trip=fox-a]")!, foxB = q<SVGGElement>("[data-trip=fox-b]")!, dog = q<SVGGElement>("[data-trip=dog]")!, ground = q<SVGGElement>("[data-trip=b-ground]")!;
  const pageMoon = q<SVGGElement>("[data-trip=page-moon]")!, light = q<SVGCircleElement>("[data-trip=b-light]")!, spot = q<SVGEllipseElement>("[data-trip=b-spot]")!, reader = q<SVGGElement>("[data-trip=reader]")!, bStars = q<SVGGElement>("[data-trip=b-stars]")!;
  let shown3d: boolean | null = null, finale: boolean | null = null, storyLine = "";

  /** Tell the classroom canvas whether it is on screen (it rests when it is not). */
  const canvas = (on: boolean) => { if (on !== shown3d) { shown3d = on; fx.canvasShown = on; window.dispatchEvent(new CustomEvent("gleeful:stage3d", { detail: { on } })); } };
  const reset = () => { fx.tripBook.on = false; fx.tripBook.t = 0; fx.canvasShown = null; };

  /** Things that depend on the screen's shape only. */
  const layout = () => {
    const v = getV(), sp = spaceSpots(v.portrait), [ex, ey] = sp.earth, lab = spaceLabels(v.portrait);
    ring.setAttribute("cx", String(ex)); ring.setAttribute("cy", String(ey)); ring.setAttribute("r", String(sp.R));
    earth.setAttribute("transform", `translate(${ex} ${ey}) scale(${sp.er})`);
    keys.forEach((k) => {
      const at = lab.keys[k.dataset.turn ?? "0"], w2 = k.lastElementChild as SVGTSpanElement;
      k.setAttribute("x", String(at.x)); k.setAttribute("y", String(at.y)); k.style.textAnchor = at.anchor;
      if (at.stack) { w2.setAttribute("x", String(at.x)); w2.setAttribute("dy", "1.05em"); w2.removeAttribute("dx"); } // two lines beside the orbit
      else { w2.removeAttribute("x"); w2.removeAttribute("dy"); w2.setAttribute("dx", ".3em"); }
    });
    rays.forEach((r, i) => { const at = lab.rays[i]; r.setAttribute("transform", `translate(${at.x} ${at.y})`); r.setAttribute("display", at.show ? "inline" : "none"); r.firstElementChild?.setAttribute("d", `M-${lab.rayLen} 0 H-70`); });
    sunLabel.setAttribute("x", String(lab.sun.x)); sunLabel.setAttribute("y", String(lab.sun.y));
    scale.setAttribute("x", String(lab.scale.x)); scale.setAttribute("y", String(lab.scale.y));
    const sm = orbitPoint(v.portrait, 0); stillMoon.setAttribute("transform", `translate(${sm[0]} ${sm[1]}) scale(${sp.mr / 21})`);
    space.dataset.shape = v.portrait ? "tall" : "wide";
    const b = storySpots(v.portrait);
    dog.setAttribute("transform", `translate(${b.dog} 800) scale(${b.scale})`);
    pageMoon.setAttribute("transform", `translate(${b.moon[0]} ${b.moon[1]}) scale(${b.moon[2] / 21})`);
    light.setAttribute("cx", String(b.moon[0])); light.setAttribute("cy", String(b.moon[1])); spot.setAttribute("cx", String(b.dog));
    reader.setAttribute("display", b.mia ? "inline" : "none");
    book.dataset.shape = v.portrait ? "tall" : "wide";
  };
  const setFox = (p: number) => {
    const v = getV(), b = storySpots(v.portrait), f = foxAt(p);
    fox.setAttribute("transform", `translate(${lerp(b.fox[0], b.fox[1], f.x).toFixed(1)} ${(800 + f.dip * 3).toFixed(1)}) scale(${b.scale})`);
    foxA.setAttribute("display", f.pose === 0 ? "inline" : "none"); foxB.setAttribute("display", f.pose === 1 ? "inline" : "none");
  };
  const setPhase = (p: number) => {
    const m = moonAt(p);
    phase.setAttribute("d", phasePath(m.age, 30));
    if (phaseName.textContent !== m.name) phaseName.textContent = m.name;
    keys.forEach((k) => { const d = Math.abs(m.turn - Number(k.dataset.turn)), near = Math.min(d, 1 - d) < 0.06; k.style.opacity = near ? "1" : ".5"; });
    return m;
  };

  /** `counter`: the market counter layer's transform this frame (where the last orange sits). */
  const apply = (p: number, tw: Tweens, sc: SceneId, counter: Sim | null) => {
    const v = getV(), k = v.k;
    const xu = (ax: number) => (ax - ART.w / 2) * k + v.W / 2, yu = (ay: number) => (ay - ART.h / 2) * k + v.H / 2;
    const at = (m: Sim, ax: number, ay: number): [number, number] => [m.s * xu(ax) + m.x, m.s * yu(ay) + m.y];

    // ---- the market's last orange leaves its basket
    const flying = p >= T.fly[0];
    oranges[MATH.total - 1].style.opacity = flying ? "0" : "";
    const cOut = 1 - smooth(seg(p, ...T.marketCapOut));
    counts.forEach((c) => { c.style.opacity = cOut < 1 ? cOut.toFixed(3) : ""; });

    // ---- the carrier: orange, then Moon
    const cOn = flying && p < T.moonSwap;
    carrier.style.visibility = cOn ? "visible" : "hidden";
    let cx = 0, cy = 0, cr = 0;
    if (cOn) {
      const ss = spaceSpots(v.portrait);
      if (p < T.spaceIn[0]) {
        const ms = marketSpots(v.portrait), last = MATH.total - 1, [ox, oy] = orangePos(v.portrait, last, 1, last % MATH.baskets, Math.floor(last / MATH.baskets));
        const [sx, sy] = counter ? at(counter, ox, oy + ms.drop) : [v.W / 2, v.H / 2], r0 = 21 * ms.scale * k * (counter?.s ?? 1), big = bigMoon(v), u = tw.fly;
        cx = lerp(sx, big.x, u); cy = lerp(sy, big.y, u) - Math.sin(Math.PI * u) * v.H * 0.12; cr = geo(r0, big.r, u);
      } else if (p < T.spaceOut[0]) {
        const sys = spaceSystem(v, tw), [ax, ay] = orbitPoint(v.portrait, moonAt(p).turn);
        [cx, cy] = at(sys, ax, ay); cr = ss.mr * k * sys.s;
      } else {
        const sys = spaceSystem(v, { ...tw, spaceOut: 0 }), [ax, ay] = orbitPoint(v.portrait, 0), [fx0, fy0] = at(sys, ax, ay);
        const b = storySpots(v.portrait), page = bookSim(v, { ...tw, bookPull: 0, bookDrift: 0, look: 0, storyOut: 0, dissolve: 0 }), [tx, ty] = at(page, b.moon[0], b.moon[1]), u = tw.spaceOut;
        cx = lerp(fx0, tx, u); cy = lerp(fy0, ty, u) - Math.sin(Math.PI * u) * v.H * 0.04; cr = geo(ss.mr * k, b.moon[2] * k, u);
      }
      const d = (2 * cr * 30) / 21;
      carrier.style.width = carrier.style.height = `${d.toFixed(1)}px`;
      carrier.style.transform = `translate3d(${(cx - d / 2).toFixed(1)}px,${(cy - d / 2).toFixed(1)}px,0)`;
      cOrange.style.opacity = (1 - tw.morph).toFixed(3);
      cGlow.style.opacity = tw.morph.toFixed(3);
      cShade.style.opacity = (p < T.spaceIn[0] ? 0 : 0.86 * Math.min(tw.spaceIn, 1 - tw.spaceOut)).toFixed(3);
    }

    // ---- space
    const sOn = p >= T.marketOut[0] && p < T.moonSwap;
    space.style.visibility = sOn ? "visible" : "hidden";
    space.inert = sc !== "space" || tw.spaceCap < 0.5;
    if (sOn) {
      for (const l of sLayers) put(l.el, l.id === "s-system" ? spaceSystem(v, tw) : spaceLayer(v, tw, l.depth));
      const ph = setPhase(p);
      sHost.style.opacity = tw.spaceCap.toFixed(3);
      sHost.style.transform = `translate3d(${(-50 * (1 - tw.spaceCap)).toFixed(1)}px,${(50 * (1 - tw.spaceCap)).toFixed(1)}px,0)`;
      { const el = sHost.querySelector<HTMLElement>("[data-trip=say-space]"); if (el) speak(el, p < T.orbit[0] + 0.002 ? el.dataset.a! : PHASE_SAY[ph.name]); } // before the trip starts he sets it up; then he names what we see
      show(sCap, tw.spaceCap, `translate3d(0,${(18 * (1 - tw.spaceCap)).toFixed(1)}px,0)`);
      show(fe, tw.spaceCap);
      const orbiting = cOn && p >= T.spaceIn[1] && p < T.spaceOut[0], bd = Math.max(56, cr * 3.4);
      show(moonBtn, orbiting ? tw.spaceCap : 0, `translate3d(${(cx - bd / 2).toFixed(1)}px,${(cy - bd / 2).toFixed(1)}px,0)`);
      moonBtn.style.width = moonBtn.style.height = `${bd.toFixed(0)}px`;
    } else { sCap.style.visibility = "hidden"; fe.style.visibility = "hidden"; moonBtn.style.visibility = "hidden"; }

    // ---- the storybook
    const bOn = p >= T.pageIn[0] && p < T.dissolve[1];
    book.style.visibility = bOn ? "visible" : "hidden";
    book.inert = sc !== "book" || tw.storyCap < 0.5;
    if (bOn) {
      const b = storySpots(v.portrait), sim = bookSim(v, tw);
      book.style.opacity = tw.pageIn < 1 ? tw.pageIn.toFixed(3) : "";
      for (const l of bLayers) {
        if (l.id === "b-book") put(l.el, sim);
        else { const r = readerSim(v, tw); put(l.el, { s: r.s, x: r.x + (v.portrait ? (ART.w / 2 - BOOK.focus) * k : 0), y: r.y, o: 1 - tw.dissolve }); }
      }
      ground.setAttribute("transform", `translate(0 ${(b.drop + (1 - tw.pageIn) * 460).toFixed(1)})`);
      pageMoon.style.opacity = p >= T.moonSwap ? "" : "0";
      setFox(p);
      spot.setAttribute("opacity", (0.17 * tw.look * (1 - tw.storyOut)).toFixed(3));
      bStars.setAttribute("transform", `translate(${(-34 * tw.bookDrift).toFixed(1)} 0)`);
      show(bCap, tw.storyCap, `translate3d(0,${(18 * (1 - tw.storyCap)).toFixed(1)}px,0)`);
      // Mia speaks: first the hint, then the reading question, then (after a moment to look) the clue. One line group at a time.
      const asked = tw.ask > 0.5;
      say0.style.display = asked ? "none" : ""; read.style.display = asked ? "" : "none"; clue.style.display = tw.clue > 0.02 ? "" : "none";
      read.style.opacity = asked ? Math.min(1, (tw.ask - 0.5) * 2).toFixed(3) : "0"; clue.style.opacity = tw.clue.toFixed(3);
      { // her recorded line follows the bubble: the hint first, then the clue (the reading question has no recording)
        const want = tw.clue > 0.5 ? clue.textContent ?? "" : !asked && tw.storyCap > 0.5 ? say0.textContent ?? "" : "";
        if (want !== storyLine) { storyLine = want; if (want) speakLine(want); }
      }
      bHost.style.opacity = tw.storyCap.toFixed(3);
      bHost.style.transform = `translate3d(${(60 * (1 - tw.storyCap)).toFixed(1)}px,${(40 * (1 - tw.storyCap)).toFixed(1)}px,0)`; // opacity only: a child set to visibility:visible would show through its hidden scene
    } else { bCap.style.visibility = "hidden"; storyLine = ""; }

    // ---- the 3D classroom: wake its canvas before it shows, and put its camera on the book
    fx.tripBook.on = p >= T.storyOut[0];
    fx.tripBook.wf = bookWidth(v, tw.dissolve);
    fx.tripBook.t = tw.flight;
    const s3 = classroomShown(p);
    canvas(s3);
    const fin = p >= T.heroIn[0];
    if (fin !== finale) { finale = fin; window.dispatchEvent(new CustomEvent("gleeful:finale", { detail: { on: fin } })); }
  };

  /** Not pinned: every scene is a finished still. */
  const still = () => {
    for (const l of [...sLayers, ...bLayers]) { l.el.style.transform = ""; l.el.style.opacity = ""; }
    for (const el of [space, book, sCap, bCap, fe, read, clue, moonBtn, sHost, bHost, say0]) { el.style.visibility = ""; el.style.opacity = ""; el.style.transform = ""; el.style.display = ""; }
    space.inert = false; book.inert = false;
    carrier.style.visibility = "hidden";
    oranges[MATH.total - 1].style.opacity = ""; counts.forEach((c) => { c.style.opacity = ""; });
    const b = storySpots(getV().portrait);
    ground.setAttribute("transform", `translate(0 ${b.drop})`); pageMoon.style.opacity = ""; spot.setAttribute("opacity", "0"); bStars.removeAttribute("transform");
    setFox(1); setPhase(0);
    fx.tripBook.on = false;
    if (finale) { finale = false; window.dispatchEvent(new CustomEvent("gleeful:finale", { detail: { on: false } })); }
  };
  return { layout, apply, still, canvas, reset };
}
