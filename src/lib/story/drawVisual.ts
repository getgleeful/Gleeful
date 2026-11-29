/**
 * Draws a story visual onto a 2D canvas, from the fixed tables only (flags.ts, visuals.ts). Nothing is fetched, nothing the
 * model wrote is drawn except plain card text (`fillText`, never HTML). Used for the cloth texture in the 3D classroom and
 * for the small flat picture when the browser has no WebGL. Pure drawing: no React, no THREE.
 */
import { FLAG_W, type Shape } from "./flags";
import { flagById, safeVisualId, visualById } from "./visuals";

const NIGHT = "#14213d", PAPER = "#fff7ea", PINK = "#ff5e8a", MINT = "#d9f3ea", SUN = "#ffc72c";
const FONT = `"Atkinson Hyperlegible", "Segoe UI", Arial, sans-serif`;

type Ctx = CanvasRenderingContext2D;

function star(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 === 0 ? r : r * 0.4;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}

function shape(ctx: Ctx, s: Shape, u: number) {
  ctx.fillStyle = s.c; ctx.strokeStyle = s.c;
  switch (s.k) {
    case "rect": ctx.fillRect(s.x * u, s.y * u, s.w * u, s.h * u); break;
    case "disc": ctx.beginPath(); ctx.arc(s.x * u, s.y * u, s.r * u, 0, Math.PI * 2); ctx.fill(); break;
    case "star": star(ctx, s.x * u, s.y * u, s.r * u); break;
    case "tri": ctx.beginPath(); ctx.moveTo(s.p[0] * u, s.p[1] * u); ctx.lineTo(s.p[2] * u, s.p[3] * u); ctx.lineTo(s.p[4] * u, s.p[5] * u); ctx.closePath(); ctx.fill(); break;
    case "line": ctx.lineWidth = s.w * u; ctx.beginPath(); ctx.moveTo(s.x1 * u, s.y1 * u); ctx.lineTo(s.x2 * u, s.y2 * u); ctx.stroke(); break;
    case "sun": {
      ctx.beginPath(); ctx.arc(s.x * u, s.y * u, s.r * u, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = s.r * 0.22 * u;
      for (let i = 0; i < s.rays; i++) { const a = (i * 2 * Math.PI) / s.rays; ctx.beginPath(); ctx.moveTo(s.x * u + Math.cos(a) * s.r * 1.25 * u, s.y * u + Math.sin(a) * s.r * 1.25 * u); ctx.lineTo(s.x * u + Math.cos(a) * s.r * 1.75 * u, s.y * u + Math.sin(a) * s.r * 1.75 * u); ctx.stroke(); }
      break;
    }
  }
}

/** A short phrase on up to two lines, shrunk to fit a box. */
function fitText(ctx: Ctx, text: string, cx: number, cy: number, maxW: number, maxH: number, startPx: number, color: string) {
  let size = startPx;
  const words = text.split(" ");
  let lines = [text];
  for (; size > 18; size -= 4) {
    ctx.font = `800 ${size}px ${FONT}`;
    lines = [text];
    if (ctx.measureText(text).width > maxW && words.length > 1) {
      let best = 1, bw = Infinity;
      for (let i = 1; i < words.length; i++) { const w = Math.max(ctx.measureText(words.slice(0, i).join(" ")).width, ctx.measureText(words.slice(i).join(" ")).width); if (w < bw) { bw = w; best = i; } }
      lines = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
    }
    if (lines.every((l) => ctx.measureText(l).width <= maxW) && lines.length * size * 1.15 <= maxH) break;
  }
  ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * size * 1.15));
}

function pin(ctx: Ctx, x: number, y: number, s: number) {
  ctx.fillStyle = PINK; ctx.strokeStyle = NIGHT; ctx.lineWidth = s * 0.07;
  ctx.beginPath(); ctx.arc(x, y - s * 0.35, s * 0.42, Math.PI * 0.82, Math.PI * 2.18); ctx.lineTo(x, y + s * 0.62); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y - s * 0.35, s * 0.16, 0, Math.PI * 2); ctx.fill();
}

/** `caption`: plain card text (a year, a place or a title); ignored by flags. An unknown id draws the title card. */
export function drawVisual(ctx: Ctx, w: number, h: number, id: unknown, caption: string | null) {
  const vid = safeVisualId(id);
  const flag = flagById(vid);
  ctx.clearRect(0, 0, w, h);
  if (flag) {
    const u = w / FLAG_W; // the canvas is 3:2, like every flag here
    ctx.save();
    ctx.fillStyle = flag.bg; ctx.fillRect(0, 0, w, h);
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    for (const s of flag.shapes) shape(ctx, s, u);
    ctx.restore();
    ctx.strokeStyle = "rgba(20,33,61,0.28)"; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
    return;
  }
  const kind = visualById(vid)?.kind ?? "title";
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = NIGHT; ctx.lineWidth = Math.round(h * 0.035); ctx.strokeRect(h * 0.02, h * 0.02, w - h * 0.04, h * 0.96);
  const text = caption ?? "";
  if (kind === "date") {
    ctx.fillStyle = PINK; ctx.fillRect(h * 0.035, h * 0.035, w - h * 0.07, h * 0.2);
    ctx.fillStyle = PAPER;
    for (const x of [0.22, 0.78]) { ctx.beginPath(); ctx.arc(w * x, h * 0.135, h * 0.045, 0, Math.PI * 2); ctx.fill(); }
    fitText(ctx, text, w / 2, h * 0.62, w * 0.82, h * 0.5, h * 0.42, NIGHT);
  } else if (kind === "place") {
    ctx.fillStyle = MINT; ctx.fillRect(h * 0.035, h * 0.035, w - h * 0.07, h * 0.93);
    ctx.strokeStyle = "rgba(20,33,61,0.12)"; ctx.lineWidth = 3;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo((w * i) / 6, h * 0.04); ctx.lineTo((w * i) / 6, h * 0.96); ctx.stroke(); }
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(w * 0.02, (h * i) / 4); ctx.lineTo(w * 0.98, (h * i) / 4); ctx.stroke(); }
    pin(ctx, w * 0.24, h * 0.52, h * 0.55);
    fitText(ctx, text, w * 0.62, h * 0.5, w * 0.5, h * 0.55, h * 0.36, NIGHT);
  } else {
    ctx.fillStyle = SUN; ctx.fillRect(h * 0.035, h * 0.035, w - h * 0.07, h * 0.07);
    fitText(ctx, text, w / 2, h * 0.57, w * 0.8, h * 0.62, h * 0.34, NIGHT);
  }
}
