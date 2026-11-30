/**
 * Draws a story visual onto a 2D canvas, from the fixed tables only (flags.ts, visuals.ts). Nothing is fetched, nothing the
 * model wrote is drawn except plain card text (`fillText`, never HTML). Used for the cloth texture in the 3D classroom and
 * for the small flat picture when the browser has no WebGL. Pure drawing: no React, no THREE.
 */
import { FLAG_W, type Shape } from "./flags";
import { flagById, safeVisualId, visualById } from "./visuals";

const NIGHT = "#14213d", PAPER = "#fff7ea", PINK = "#ff5e8a", SUN = "#ffb627", LEAF = "#74c365", SEA = "#8fd8d2", SEA_DEEP = "#5fc2bb";
/** Card words use the brand display face (Unbounded, already loaded by the landing page); if it is not ready yet the canvas falls back and redraws later (`storyFontsReady`). */
const FONT = `"Unbounded Variable", "Unbounded", "Arial Black", "Segoe UI", Arial, sans-serif`;
const BODY = `"Atkinson Hyperlegible", "Segoe UI", Arial, sans-serif`;

/** Resolves once the display face can be used on a canvas (or at once where the Font Loading API is missing). Never rejects. */
export function storyFontsReady(): Promise<void> {
  try {
    const f = typeof document !== "undefined" ? document.fonts : undefined;
    if (!f?.load) return Promise.resolve();
    return f.load(`800 48px "Unbounded Variable"`).then(() => undefined, () => undefined);
  } catch { return Promise.resolve(); }
}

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
function fitText(ctx: Ctx, text: string, cx: number, cy: number, maxW: number, maxH: number, startPx: number, color: string, face = FONT) {
  let size = startPx;
  const words = text.split(" ");
  let lines = [text];
  for (; size > 18; size -= 4) {
    ctx.font = `800 ${size}px ${face}`;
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
  const text = caption ?? "";
  if (kind === "date") dateCard(ctx, w, h, text);
  else if (kind === "place") placeCard(ctx, w, h, text);
  else titleCard(ctx, w, h, text);
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Title card: a night sky with a sun-burst rising behind the words, a few stars. Shapes only. */
function titleCard(ctx: Ctx, w: number, h: number, text: string) {
  ctx.fillStyle = NIGHT; ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * 1.02, R = Math.hypot(w, h);
  ctx.fillStyle = "#1f3160";
  for (let i = 0; i < 16; i += 2) { const a0 = Math.PI + (i * Math.PI) / 16, a1 = Math.PI + ((i + 1) * Math.PI) / 16; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = SUN; ctx.beginPath(); ctx.arc(cx, cy, h * 0.3, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#fff7ea";
  for (const [x, y, r] of [[0.12, 0.18, 0.035], [0.86, 0.14, 0.03], [0.92, 0.42, 0.02], [0.07, 0.5, 0.022], [0.5, 0.1, 0.018]] as const) star(ctx, w * x, h * y, h * r);
  // the words sit on a cream banner so they read on any screen
  const bw = w * 0.84, bh = h * 0.42, bx = (w - bw) / 2, by = h * 0.24;
  ctx.fillStyle = "rgba(0,0,0,0.25)"; rounded(ctx, bx + h * 0.012, by + h * 0.02, bw, bh, h * 0.06); ctx.fill();
  ctx.fillStyle = PAPER; rounded(ctx, bx, by, bw, bh, h * 0.06); ctx.fill();
  ctx.strokeStyle = NIGHT; ctx.lineWidth = h * 0.014; ctx.stroke();
  fitText(ctx, text, w / 2, by + bh / 2, bw * 0.86, bh * 0.8, h * 0.2, NIGHT);
}

/** Date card: a tear-off calendar page on a sun-yellow wall: pink header with two rings, the year big. */
function dateCard(ctx: Ctx, w: number, h: number, text: string) {
  ctx.fillStyle = SUN; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  for (let i = -2; i < 12; i++) { ctx.beginPath(); ctx.moveTo(i * w * 0.12, 0); ctx.lineTo(i * w * 0.12 + h * 0.5, h); ctx.lineTo(i * w * 0.12 + h * 0.5 + w * 0.04, h); ctx.lineTo(i * w * 0.12 + w * 0.04, 0); ctx.closePath(); ctx.fill(); }
  const pw = w * 0.62, ph = h * 0.8, px = (w - pw) / 2, py = h * 0.12;
  // a second page peeking out behind: it reads as a calendar, not a sticker
  ctx.fillStyle = "#f2e6cf"; rounded(ctx, px + h * 0.03, py + h * 0.03, pw, ph, h * 0.05); ctx.fill(); ctx.strokeStyle = NIGHT; ctx.lineWidth = h * 0.012; ctx.stroke();
  ctx.fillStyle = PAPER; rounded(ctx, px, py, pw, ph, h * 0.05); ctx.fill(); ctx.stroke();
  ctx.save(); rounded(ctx, px, py, pw, ph, h * 0.05); ctx.clip();
  ctx.fillStyle = PINK; ctx.fillRect(px, py, pw, ph * 0.26);
  ctx.restore();
  ctx.strokeStyle = NIGHT; ctx.lineWidth = h * 0.012; ctx.beginPath(); ctx.moveTo(px, py + ph * 0.26); ctx.lineTo(px + pw, py + ph * 0.26); ctx.stroke();
  for (const x of [0.28, 0.72]) {
    ctx.fillStyle = NIGHT; ctx.beginPath(); ctx.arc(px + pw * x, py + ph * 0.13, h * 0.038, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#8a93a8"; ctx.lineWidth = h * 0.02; ctx.beginPath(); ctx.moveTo(px + pw * x, py + ph * 0.13); ctx.lineTo(px + pw * x, py - h * 0.05); ctx.stroke();
  }
  fitText(ctx, text, w / 2, py + ph * 0.62, pw * 0.86, ph * 0.6, h * 0.26, NIGHT);
}

/** Place card: a folded paper map (abstract on purpose: no coastline, so it never claims a shape for the place), a dotted trail to a pink pin, a compass, the name on a night banner. */
function placeCard(ctx: Ctx, w: number, h: number, text: string) {
  ctx.fillStyle = SEA; ctx.fillRect(0, 0, w, h);
  const mx = w * 0.06, my = h * 0.07, mw = w * 0.88, mh = h * 0.86;
  ctx.fillStyle = "rgba(20,33,61,0.25)"; rounded(ctx, mx + h * 0.015, my + h * 0.02, mw, mh, h * 0.03); ctx.fill();
  ctx.fillStyle = "#fbf1dc"; rounded(ctx, mx, my, mw, mh, h * 0.03); ctx.fill();
  ctx.save(); rounded(ctx, mx, my, mw, mh, h * 0.03); ctx.clip();
  // folds: every other panel a touch darker
  for (let i = 0; i < 4; i++) if (i % 2) { ctx.fillStyle = "rgba(20,33,61,0.06)"; ctx.fillRect(mx + (mw * i) / 4, my, mw / 4, mh); }
  // a river, two green parks, a few roads: shapes, not geography
  ctx.strokeStyle = SEA_DEEP; ctx.lineWidth = h * 0.05; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(mx, my + mh * 0.75); ctx.bezierCurveTo(mx + mw * 0.3, my + mh * 0.55, mx + mw * 0.5, my + mh * 0.95, mx + mw, my + mh * 0.62); ctx.stroke();
  ctx.fillStyle = LEAF;
  ctx.beginPath(); ctx.ellipse(mx + mw * 0.2, my + mh * 0.28, mw * 0.11, mh * 0.12, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(mx + mw * 0.78, my + mh * 0.3, mw * 0.08, mh * 0.1, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#e5cfa4"; ctx.lineWidth = h * 0.018;
  for (const [x1, y1, x2, y2] of [[0.05, 0.5, 0.95, 0.42], [0.36, 0.02, 0.44, 0.98], [0.62, 0.02, 0.7, 0.98]] as const) { ctx.beginPath(); ctx.moveTo(mx + mw * x1, my + mh * y1); ctx.lineTo(mx + mw * x2, my + mh * y2); ctx.stroke(); }
  // the trail: dots from the corner to the pin
  ctx.fillStyle = PINK;
  for (let i = 0; i < 9; i++) { const t = i / 9; ctx.beginPath(); ctx.arc(mx + mw * (0.1 + 0.42 * t), my + mh * (0.62 - 0.32 * t + 0.12 * Math.sin(t * Math.PI)), h * 0.012, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  ctx.strokeStyle = NIGHT; ctx.lineWidth = h * 0.012; rounded(ctx, mx, my, mw, mh, h * 0.03); ctx.stroke();
  pin(ctx, mx + mw * 0.55, my + mh * 0.28, h * 0.24);
  // compass: N with a needle, top right
  const cx = w * 0.84, cy = h * 0.26, r = h * 0.075;
  ctx.fillStyle = PAPER; ctx.strokeStyle = NIGHT; ctx.lineWidth = h * 0.01; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = PINK; ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.8); ctx.lineTo(cx - r * 0.28, cy); ctx.lineTo(cx + r * 0.28, cy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = NIGHT; ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.8); ctx.lineTo(cx - r * 0.28, cy); ctx.lineTo(cx + r * 0.28, cy); ctx.closePath(); ctx.fill();
  ctx.font = `700 ${Math.round(r * 0.7)}px ${BODY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = NIGHT; ctx.fillText("N", cx, cy - r * 1.35);
  // the name on a night banner along the bottom
  const bw = w * 0.8, bh = h * 0.22, bx = (w - bw) / 2, by = h * 0.72;
  ctx.fillStyle = NIGHT; rounded(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
  fitText(ctx, text, w / 2, by + bh / 2, bw * 0.84, bh * 0.78, h * 0.15, "#ffffff");
}
