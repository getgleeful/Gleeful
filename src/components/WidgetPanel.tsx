"use client";
import { useMemo, useState } from "react";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { LOOKS } from "@/lib/teacher/rig";
import { DIAGRAM_ICONS, describeWidget, formatFraction, formatValue, targetString, type DiagramSpec, type FractionBarsSpec, type GraphSpec, type NumberLineSpec, type WidgetSpec } from "@/lib/widgets/spec";
import { kitThingById, spriteFor } from "@/lib/kit/things";
import { diagramOnStage } from "@/lib/kit/diagramStage";

/**
 * The on-screen teaching widget (docs/SCENE_KIT_SPEC.md). Plain SVG/HTML on top of the 3D scene: cheap on phones,
 * readable by screen readers, no model-written code. The child sets it by tapping; "Tell <teacher>" sends what
 * they set (and the target the teacher asked for) back as a normal turn, so the usual interruption rules apply.
 */
export default function WidgetPanel() {
  const w = useSession((s) => s.widget);
  const teacher = useSession((s) => s.teacher);
  const world = useSession((s) => s.world);
  const transit = useSession((s) => s.transit);
  const scene = useSession((s) => s.scene);
  if (!w) return null;
  const name = teacher ? LOOKS[teacher].name : "the teacher";
  // A diagram with pictures of our own stands on the show table in 3D (KitTable.tsx); this panel then only names the parts in order.
  const onStage = w.spec.kind === "diagram" && diagramOnStage(w.spec, world, { transit, scene });
  return (
    <section className={onStage ? "widget widget-slim" : "widget"} data-testid="widget" data-kind={w.spec.kind} aria-label={describeWidget(w.spec)}>
      <button className="ghost icon widget-close" aria-label="Close this" onClick={() => session.closeWidget()}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" fill="none" /></svg>
      </button>
      {w.spec.kind === "number_line" ? <NumberLine key={w.id} spec={w.spec} name={name} /> : w.spec.kind === "graph" ? <Graph key={w.id} spec={w.spec} /> : w.spec.kind === "diagram" ? (onStage ? <DiagramCaption key={w.id} spec={w.spec} /> : <Diagram key={w.id} spec={w.spec} />) : <FractionBars key={w.id} spec={w.spec} name={name} />}
    </section>
  );
}

const W = 360, PAD = 26, Y = 62;

function NumberLine({ spec, name }: { spec: NumberLineSpec; name: string }) {
  const n = Math.round((spec.max - spec.min) / spec.step);
  const [at, setAt] = useState<number | null>(null); // tick index the child picked
  const x = (i: number) => PAD + ((W - 2 * PAD) * i) / n;
  const value = (i: number) => spec.min + i * spec.step;
  const stride = Math.max(1, Math.ceil((n + 1) / 9)); // at most ~9 tick labels so they never collide
  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    const i = Math.round(((px - PAD) / (W - 2 * PAD)) * n);
    setAt(Math.min(n, Math.max(0, i)));
  };
  const set = (d: number) => setAt((cur) => Math.min(n, Math.max(0, (cur ?? 0) + d)));
  const shown = at === null ? null : formatValue(value(at), spec);
  return (
    <div className="widget-body">
      <svg
        viewBox={`0 0 ${W} 112`} className="nl" role="slider" tabIndex={0} aria-label="Number line: tap a mark"
        aria-valuemin={spec.min} aria-valuemax={spec.max} aria-valuenow={at === null ? undefined : value(at)} aria-valuetext={shown ?? "nothing picked"}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onKeyDown={(e) => { if (e.key === "ArrowRight") { e.preventDefault(); set(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); set(at === null ? 0 : -1); } }}
      >
        <rect x="0" y="0" width={W} height="112" fill="transparent" />
        <line x1={PAD} x2={W - PAD} y1={Y} y2={Y} className="nl-line" />
        {Array.from({ length: n + 1 }, (_, i) => (
          <g key={i}>
            <line x1={x(i)} x2={x(i)} y1={Y - 9} y2={Y + 9} className="nl-tick" />
            {i % stride === 0 && <text x={x(i)} y={Y + 28} className="nl-label" textAnchor="middle">{formatValue(value(i), spec)}</text>}
          </g>
        ))}
        {spec.marks.map((m, k) => {
          const i = (m - spec.min) / spec.step;
          return (
            <g key={k}>
              <circle cx={x(i)} cy={Y} r="7" className="nl-mark" />
              <text x={x(i)} y={Y - 16} className="nl-mark-label" textAnchor="middle">{formatValue(m, spec)}</text>
            </g>
          );
        })}
        {at !== null && (
          <g>
            <circle cx={x(at)} cy={Y} r="11" className="nl-pick" />
            <text x={x(at)} y={Y - 20} className="nl-pick-label" textAnchor="middle">{shown}</text>
          </g>
        )}
      </svg>
      <div className="widget-actions">
        <button className="ghost" aria-label="Move one step left" disabled={at === 0} onClick={() => set(at === null ? 0 : -1)}>◀</button>
        <button className="ghost" aria-label="Move one step right" disabled={at === n} onClick={() => set(at === null ? 0 : 1)}>▶</button>
        <button className="primary" data-testid="widget-send" disabled={shown === null} onClick={() => shown !== null && session.widgetAnswer("number_line", shown, targetString(spec), `(put the marker at ${shown} on the number line)`)}>
          Tell {name}{shown !== null ? `: ${shown}` : ""}
        </button>
      </div>
    </div>
  );
}

function FractionBars({ spec, name }: { spec: FractionBarsSpec; name: string }) {
  const [shaded, setShaded] = useState(spec.bars[0].shaded);
  const parts = spec.bars[0].parts;
  const label = shaded === 0 ? "none" : formatFraction(shaded, parts);
  return (
    <div className="widget-body">
      <div className="fb">
        {spec.bars.map((b, bi) => (
          <div key={bi} className={`fb-row ${bi === 0 ? "mine" : "ref"}`}>
            <div className="fb-bar" role={bi === 0 ? "group" : "img"} aria-label={bi === 0 ? `Your bar: ${shaded} of ${parts} parts shaded` : `Reference bar: ${b.shaded} of ${b.parts} parts shaded`}>
              {Array.from({ length: b.parts }, (_, j) => {
                const on = j < (bi === 0 ? shaded : b.shaded);
                return bi === 0 ? (
                  <button key={j} className={`fb-part ${on ? "on" : ""}`} aria-pressed={on} aria-label={`Part ${j + 1} of ${b.parts}`} onClick={() => setShaded(j + 1 === shaded ? j : j + 1)} />
                ) : (
                  <span key={j} className={`fb-part ref ${on ? "on" : ""}`} />
                );
              })}
            </div>
            <small>{bi === 0 ? `${shaded} of ${parts} shaded` : `${b.shaded} of ${b.parts} shaded`}</small>
          </div>
        ))}
      </div>
      <div className="widget-actions">
        <button className="ghost" onClick={() => setShaded(0)} disabled={shaded === 0}>Clear</button>
        <button className="primary" data-testid="widget-send" disabled={shaded === 0} onClick={() => session.widgetAnswer("fraction_bars", formatFraction(shaded, parts), targetString(spec), `(shaded ${shaded} of ${parts} parts on the fraction bar)`)}>
          Tell {name}{shaded ? `: ${label}` : ""}
        </button>
      </div>
    </div>
  );
}

const GW = 320, GH = 320, GP = 24;

/** A coordinate plane drawn from validated numbers only: grid, axes with labels, points, straight lines. Display only. */
function Graph({ spec }: { spec: GraphSpec }) {
  const sx = (GW - 2 * GP) / (spec.xmax - spec.xmin), sy = (GH - 2 * GP) / (spec.ymax - spec.ymin);
  const X = (x: number) => GP + (x - spec.xmin) * sx;
  const Y = (y: number) => GH - GP - (y - spec.ymin) * sy;
  const xs = Array.from({ length: spec.xmax - spec.xmin + 1 }, (_, i) => spec.xmin + i);
  const ys = Array.from({ length: spec.ymax - spec.ymin + 1 }, (_, i) => spec.ymin + i);
  const strideX = Math.max(1, Math.ceil(xs.length / 10)), strideY = Math.max(1, Math.ceil(ys.length / 10));
  const clip = (m: number, b: number) => {
    // Where y = m x + b crosses the window edges, so the line stops at the frame.
    const pts: [number, number][] = [];
    const at = (x: number) => m * x + b;
    for (const x of [spec.xmin, spec.xmax]) { const y = at(x); if (y >= spec.ymin - 1e-9 && y <= spec.ymax + 1e-9) pts.push([x, y]); }
    if (m !== 0) for (const y of [spec.ymin, spec.ymax]) { const x = (y - b) / m; if (x > spec.xmin + 1e-9 && x < spec.xmax - 1e-9) pts.push([x, y]); }
    return pts.length >= 2 ? [pts[0], pts[pts.length - 1]] : null;
  };
  return (
    <div className="widget-body">
      <svg viewBox={`0 0 ${GW} ${GH}`} className="graph" role="img" aria-label={describeWidget(spec)} data-testid="graph">
        {xs.map((x) => <line key={`vx${x}`} x1={X(x)} x2={X(x)} y1={GP} y2={GH - GP} className="g-grid" />)}
        {ys.map((y) => <line key={`hy${y}`} x1={GP} x2={GW - GP} y1={Y(y)} y2={Y(y)} className="g-grid" />)}
        {spec.ymin <= 0 && spec.ymax >= 0 && <line x1={GP} x2={GW - GP} y1={Y(0)} y2={Y(0)} className="g-axis" />}
        {spec.xmin <= 0 && spec.xmax >= 0 && <line x1={X(0)} x2={X(0)} y1={GP} y2={GH - GP} className="g-axis" />}
        {xs.filter((x, i) => x !== 0 && i % strideX === 0).map((x) => <text key={`tx${x}`} x={X(x)} y={Math.min(GH - 6, Math.max(GP + 10, Y(0) + 12))} className="g-label" textAnchor="middle">{x}</text>)}
        {ys.filter((y, i) => y !== 0 && i % strideY === 0).map((y) => <text key={`ty${y}`} x={Math.min(GW - 6, Math.max(GP - 4, X(0) - 6))} y={Y(y) + 4} className="g-label" textAnchor="end">{y}</text>)}
        {spec.lines.map((l, k) => { const c = clip(l.m, l.b); return c ? <line key={k} x1={X(c[0][0])} y1={Y(c[0][1])} x2={X(c[1][0])} y2={Y(c[1][1])} className={`g-line g-line${k}`} /> : null; })}
        {spec.points.map((p, k) => (
          <g key={k}>
            <circle cx={X(p.x)} cy={Y(p.y)} r="5" className="g-point" />
            <text x={X(p.x) + 8} y={Y(p.y) - 8} className="g-plabel">{p.label || `(${p.x}, ${p.y})`}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- diagram

const DW = 360;
type P = [number, number];

/** A point on the loop's rounded rectangle, t from 0 to 1 going clockwise from the top-left corner. */
function rectPoint(t: number, x0: number, y0: number, x1: number, y1: number): P {
  const w = x1 - x0, h = y1 - y0, per = 2 * (w + h);
  let d = (((t % 1) + 1) % 1) * per;
  if (d < w) return [x0 + d, y0]; d -= w;
  if (d < h) return [x1, y0 + d]; d -= h;
  if (d < w) return [x1 - d, y1]; d -= w;
  return [x0, y1 - d];
}

/** Pull a segment's ends in by r, so arrows stop at the picture's edge. */
function inset(a: P, b: P, r: number): [P, P] {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  return [[a[0] + (dx / L) * r, a[1] + (dy / L) * r], [b[0] - (dx / L) * r, b[1] - (dy / L) * r]];
}

/** An arrowhead drawn as a plain triangle at the end of a link (SVG markers are unreliable under the app's icon styles). */
function Head({ from, to }: { from: P; to: P }) {
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]) * (180 / Math.PI);
  return <path d="M0 0L-10 -5.5L-10 5.5z" transform={`translate(${to[0]} ${to[1]}) rotate(${a})`} className="dg-arrowhead" style={{ fill: "#2b2f3a" }} />;
}

/** The names of the parts in reading order, under the 3D diagram on the table (also what a screen reader gets). */
function DiagramCaption({ spec }: { spec: DiagramSpec }) {
  const links = spec.layout === "chain" ? spec.parts.length - 1 : spec.parts.length;
  const gapFrom = spec.gap !== undefined && spec.gap < links ? spec.parts[spec.gap].label : null;
  const gapTo = spec.gap !== undefined && spec.gap < links ? spec.parts[(spec.gap + 1) % spec.parts.length].label : null;
  return (
    <div className="widget-body dg3-caption" data-testid="diagram-3d" data-layout={spec.layout}>
      {spec.title && <p className="dg-title">{spec.title}</p>}
      <ol className="dg3-list">
        {spec.parts.map((p, i) => <li key={i} className={p.off ? "dg3-off" : undefined}>{p.label}{p.off && <span className="dg3-note"> (not working)</span>}</li>)}
      </ol>
      {spec.layout === "cycle" && spec.parts.length > 1 && <p className="dg3-back">Then back to {spec.parts[0].label}, and round again</p>}
      {gapFrom && <p className="dg3-gap" data-testid="diagram-gap"><span aria-hidden>✗ </span>Broken link between {gapFrom} and {gapTo}</p>}
    </div>
  );
}

function Diagram({ spec }: { spec: DiagramSpec }) {
  const n = spec.parts.length;
  const H = spec.layout === "chain" ? 112 : 290;
  const r = spec.layout === "chain" ? Math.min(28, (DW - 20) / n / 2 - 6) : 30;
  let pos: P[];
  let links: { from: number; to: number; path: P[] }[];
  if (spec.layout === "chain") {
    pos = spec.parts.map((_, i) => [DW / 2 + (i - (n - 1) / 2) * ((DW - 20) / n), 46] as P);
    links = pos.slice(1).map((_, i) => ({ from: i, to: i + 1, path: inset(pos[i], pos[i + 1], r + 4) }));
  } else if (spec.layout === "cycle") {
    pos = spec.parts.map((_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [DW / 2 + Math.cos(a) * 108, 138 + Math.sin(a) * 100] as P; });
    links = pos.map((_, i) => ({ from: i, to: (i + 1) % n, path: inset(pos[i], pos[(i + 1) % n], r + 4) }));
  } else {
    const [x0, y0, x1, y1] = [48, 40, DW - 48, 236];
    const ts = spec.parts.map((_, i) => 0.06 + i / n);
    pos = ts.map((t) => rectPoint(t, x0, y0, x1, y1));
    links = ts.map((t, i) => {
      const t2 = i + 1 < n ? ts[i + 1] : ts[0] + 1;
      const path: P[] = Array.from({ length: 41 }, (_, k) => rectPoint(t + ((t2 - t) * k) / 40, x0, y0, x1, y1));
      return { from: i, to: (i + 1) % n, path };
    });
  }
  const arrow = spec.layout !== "loop";
  return (
    <div className="widget-body">
      {spec.title && <p className="dg-title">{spec.title}</p>}
      <svg viewBox={`0 0 ${DW} ${H}`} className="diagram" role="img" aria-label={describeWidget(spec)} data-testid="diagram" data-layout={spec.layout}>
        <defs>
          <filter id="dg-off"><feColorMatrix type="saturate" values="0" /></filter>
        </defs>
        {links.map((l, k) => {
          const broken = spec.gap === k;
          const d = l.path.map((p, j) => `${j ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
          const mid = l.path[Math.floor(l.path.length / 2)] ?? l.path[0];
          return (
            <g key={k} data-testid={broken ? "diagram-gap" : undefined}>
              <path d={d} className={`${spec.layout === "loop" ? "dg-wire" : "dg-link"}${broken ? " dg-broken" : ""}`} />
              {arrow && !broken && <Head from={l.path[l.path.length - 2]} to={l.path[l.path.length - 1]} />}
              {broken && <g transform={`translate(${mid[0]} ${mid[1]})`}><circle r="11" className="dg-x-bg" /><path d="M-5 -5L5 5M5 -5L-5 5" className="dg-x" /></g>}
            </g>
          );
        })}
        {spec.parts.map((p, i) => {
          const thing = p.icon in DIAGRAM_ICONS ? undefined : kitThingById(p.icon); // a drawn icon reads better small; kit pictures fill the rest
          const [x, y] = pos[i];
          return (
            <g key={i} transform={`translate(${x} ${y})`} className={p.off ? "dg-part dg-off" : "dg-part"} filter={p.off ? "url(#dg-off)" : undefined}>
              <circle r={r} className="dg-disc" />
              {thing
                ? <image href={spriteFor(thing)} x={-r * 0.8} y={-r * 0.8} width={r * 1.6} height={r * 1.6} />
                : <text textAnchor="middle" dominantBaseline="central" fontSize={r * 1.05} aria-hidden>{DIAGRAM_ICONS[p.icon]}</text>}
              <text y={r + 14} textAnchor="middle" className="dg-label" style={{ paintOrder: "stroke", stroke: "#fff8ea", strokeWidth: 4 }}>{p.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
