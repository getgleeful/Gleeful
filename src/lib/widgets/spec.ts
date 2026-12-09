/**
 * Scene-kit widgets (docs/SCENE_KIT_SPEC.md): small 2D teaching aids the brain can put on screen with the
 * validated `showWidget` command. Pure data and pure functions, safe on the client and the server.
 * The model sends numbers and short enums only; everything is range-checked here and nothing is executed.
 *
 * Interaction is deliberately small: on a number line the child taps a tick; on fraction bars the child shades
 * parts of the FIRST bar (any further bars are fixed reference bars, e.g. to show equal fractions).
 * Whether the child's setting matches the ask is computed by `matches`, in code, from the target the brain set.
 */
export const WIDGET_KINDS = ["number_line", "fraction_bars", "graph", "diagram"] as const;
export type WidgetKind = (typeof WIDGET_KINDS)[number];

export interface NumberLineSpec {
  kind: "number_line";
  min: number;
  max: number;
  step: number;
  /** How tick labels are written. */
  format: "integer" | "decimal" | "fraction";
  /** Fraction labels are in this denominator (2..12). Ignored for other formats. */
  denominator: number;
  /** Fixed dots with labels (e.g. the numbers being compared). */
  marks: number[];
  /** What the child is asked to find (optional). */
  target?: number;
}

export interface FractionBarsSpec {
  kind: "fraction_bars";
  /** 1 to 4 bars of equal width. Bar 0 is the child's; the rest are reference bars. */
  bars: { parts: number; shaded: number }[];
  /** What the child is asked to shade on bar 0 (optional), as a fraction. */
  target?: { num: number; den: number };
}

/** A coordinate plane (display only): a window, up to 6 labelled points and up to 2 straight lines y = m x + b. */
export interface GraphSpec {
  kind: "graph";
  xmin: number; xmax: number; ymin: number; ymax: number;
  points: { x: number; y: number; label: string }[];
  lines: { m: number; b: number }[];
}
export const MAX_GRAPH_POINTS = 6;
export const MAX_GRAPH_LINES = 2;

/**
 * A picture explanation (founder, 10 Dec 2026: "things that need a full explanation should come with a visual"). Display only.
 * 2 to 6 parts, each a picture from a fixed list (an icon below, or one of our own kit pictures) and a short label, joined as:
 *  - chain: one after another (a food chain, the steps of a process),
 *  - cycle: round and back to the start (a life cycle, the water cycle),
 *  - loop: wires all the way round (an electric circuit).
 * `gap` breaks one link (between part gap and gap+1; the last one also closes a loop or cycle), drawn as a red cross.
 * `off` greys a part out (a bulb that does not light). No model-written text beyond short sanitised labels.
 */
export const DIAGRAM_ICONS: Record<string, string> = {
  battery: "🔋", bulb: "💡", plug: "🔌", switch: "🔘", magnet: "🧲", lightning: "⚡", gear: "⚙️",
  sun: "☀️", moon: "🌙", earth: "🌍", star: "⭐", cloud: "☁️", rain: "🌧️", snow: "❄️", wind: "💨", rainbow: "🌈",
  water: "💧", ice: "🧊", steam: "♨️", fire: "🔥", volcano: "🌋", mountain: "⛰️", rock: "🪨", sand: "🏖️",
  seed: "🌰", sprout: "🌱", plant: "🪴", flower: "🌻", tree: "🌳", leaf: "🍃", grass: "🌿", mushroom: "🍄",
  egg: "🥚", chick: "🐣", caterpillar: "🐛", butterfly: "🦋", frog: "🐸", fish: "🐟", bird: "🐦", rabbit: "🐇", fox: "🦊", eagle: "🦅",
  person: "🧒", heart: "❤️", lungs: "🫁", brain: "🧠", bone: "🦴", tooth: "🦷", food: "🍎", bread: "🍞", milk: "🥛",
  house: "🏠", factory: "🏭", car: "🚗", bus: "🚌", rocket: "🚀", clock: "⏰", coin: "🪙", book: "📖", pencil: "✏️",
};
export type DiagramLayout = "chain" | "cycle" | "loop";
export interface DiagramSpec {
  kind: "diagram";
  layout: DiagramLayout;
  title: string;
  parts: { icon: string; label: string; off?: boolean }[];
  gap?: number;
}
export const MAX_DIAGRAM_PARTS = 6;
/** Whether an icon id is allowed: a built-in icon, or a kit picture id (passed in, so this file stays free of the kit list). */
export type IconCheck = (id: string) => boolean;

export type WidgetSpec = NumberLineSpec | FractionBarsSpec | GraphSpec | DiagramSpec;

export const MAX_TICKS = 24;
export const MAX_MARKS = 6;
export const MAX_BARS = 4;
export const MAX_PARTS = 12;
const EPS = 1e-9;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1000 ? v : null);
const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const nearInt = (v: number) => Math.abs(v - Math.round(v)) < 1e-6;

export type WidgetParse = { ok: true; spec: WidgetSpec } | { ok: false; error: string };
const err = (error: string): WidgetParse => ({ ok: false, error });

const shortText = (v: unknown, max: number) => (typeof v === "string" ? Array.from(v.replace(/[^\p{L}\p{N} ,.()'!?+=:-]/gu, "").replace(/\s+/g, " ")).slice(0, max).join("").trim() : "");

/** Validate the arguments of showWidget. Unknown keys are ignored; anything out of range is refused. */
export function parseWidget(args: unknown, isKitIcon: IconCheck = () => false): WidgetParse {
  if (!isObj(args)) return err("arguments must be an object");
  if (args.widget === "diagram") {
    const layout = args.layout ?? "chain";
    if (layout !== "chain" && layout !== "cycle" && layout !== "loop") return err("layout must be chain, cycle or loop");
    if (!Array.isArray(args.parts) || args.parts.length < 2 || args.parts.length > MAX_DIAGRAM_PARTS) return err(`parts must be 2 to ${MAX_DIAGRAM_PARTS} items`);
    const parts: DiagramSpec["parts"] = [];
    for (const p of args.parts) {
      if (!isObj(p) || typeof p.icon !== "string") return err("each part needs an icon");
      const icon = p.icon.trim().toLowerCase();
      if (!(icon in DIAGRAM_ICONS) && !isKitIcon(icon)) return err(`unknown icon "${icon.slice(0, 20)}"`);
      const label = shortText(p.label, 18);
      if (!label) return err("each part needs a short label");
      parts.push({ icon, label, ...(p.off === true ? { off: true } : {}) });
    }
    const links = layout === "chain" ? parts.length - 1 : parts.length;
    let gap: number | undefined;
    if (args.gap !== undefined && args.gap !== null) {
      const g = int(args.gap, 0, links - 1);
      if (g === null) return err(`gap must be a link number from 0 to ${links - 1}`);
      gap = g;
    }
    return { ok: true, spec: { kind: "diagram", layout, title: shortText(args.title, 40), parts, ...(gap !== undefined ? { gap } : {}) } };
  }
  if (args.widget === "number_line") {
    const min = num(args.min), max = num(args.max), step = num(args.step);
    if (min === null || max === null || step === null) return err("number_line needs numeric min, max and step");
    if (!(max > min)) return err("max must be greater than min");
    if (!(step > 0)) return err("step must be positive");
    const ticks = Math.round((max - min) / step);
    if (ticks < 1 || ticks > MAX_TICKS || Math.abs(ticks * step - (max - min)) > 1e-6) return err(`(max - min) must be a whole number of steps, 1 to ${MAX_TICKS}`);
    const format = args.format === undefined ? "integer" : args.format;
    if (format !== "integer" && format !== "decimal" && format !== "fraction") return err("format must be integer, decimal or fraction");
    if (format === "integer") for (const v of [min, max, step]) if (!nearInt(v)) return err("integer format needs whole-number min, max and step");
    if (format === "decimal") for (const v of [min, max, step]) if (Math.abs(v * 1000 - Math.round(v * 1000)) > 1e-6) return err("decimal format allows at most 3 decimals");
    let denominator = 1;
    if (format === "fraction") {
      const d = int(args.denominator, 2, 12);
      if (d === null) return err("fraction format needs an integer denominator from 2 to 12");
      denominator = d;
      for (const v of [min, max, step]) if (!nearInt(v * d)) return err("min, max and step must be multiples of 1/denominator");
    }
    const marks: number[] = [];
    if (args.marks !== undefined) {
      if (!Array.isArray(args.marks) || args.marks.length > MAX_MARKS) return err(`marks must be a list of up to ${MAX_MARKS} numbers`);
      for (const m of args.marks) {
        const v = num(m);
        if (v === null || v < min - EPS || v > max + EPS) return err("every mark must be a number inside the line");
        if (format === "fraction" && !nearInt(v * denominator)) return err("fraction marks must be multiples of 1/denominator");
        marks.push(v);
      }
    }
    let target: number | undefined;
    if (args.target !== undefined) {
      const t = num(args.target);
      if (t === null || t < min - EPS || t > max + EPS || !nearInt((t - min) / step)) return err("target must sit on a tick of the line");
      target = t;
    }
    return { ok: true, spec: { kind: "number_line", min, max, step, format, denominator, marks, ...(target !== undefined ? { target } : {}) } };
  }
  if (args.widget === "fraction_bars") {
    if (!Array.isArray(args.bars) || args.bars.length < 1 || args.bars.length > MAX_BARS) return err(`bars must be a list of 1 to ${MAX_BARS} bars`);
    const bars: FractionBarsSpec["bars"] = [];
    for (const b of args.bars) {
      if (!isObj(b)) return err("each bar must be an object");
      const parts = int(b.parts, 1, MAX_PARTS);
      if (parts === null) return err(`parts must be a whole number from 1 to ${MAX_PARTS}`);
      const shaded = b.shaded === undefined ? 0 : int(b.shaded, 0, parts);
      if (shaded === null) return err("shaded must be a whole number from 0 up to parts");
      bars.push({ parts, shaded });
    }
    let target: FractionBarsSpec["target"];
    if (args.target_num !== undefined || args.target_den !== undefined) {
      const den = int(args.target_den, 1, MAX_PARTS * 2), n = int(args.target_num, 0, MAX_PARTS * 2);
      if (den === null || n === null || n > den) return err("target_num/target_den must be a fraction between 0 and 1");
      target = { num: n, den };
    }
    return { ok: true, spec: { kind: "fraction_bars", bars, ...(target ? { target } : {}) } };
  }
  if (args.widget === "graph") {
    const xmin = int(args.xmin ?? -5, -20, 19), xmax = int(args.xmax ?? 5, -19, 20), ymin = int(args.ymin ?? -5, -20, 19), ymax = int(args.ymax ?? 5, -19, 20);
    if (xmin === null || xmax === null || ymin === null || ymax === null) return err("graph window must be whole numbers from -20 to 20");
    if (xmax - xmin < 2 || xmax - xmin > 40 || ymax - ymin < 2 || ymax - ymin > 40) return err("graph window must span 2 to 40 on each axis");
    const points: GraphSpec["points"] = [];
    if (args.points !== undefined) {
      if (!Array.isArray(args.points) || args.points.length > MAX_GRAPH_POINTS) return err(`points must be a list of up to ${MAX_GRAPH_POINTS}`);
      for (const p of args.points) {
        if (!isObj(p)) return err("each point must be an object");
        const x = num(p.x), y = num(p.y);
        if (x === null || y === null || x < xmin || x > xmax || y < ymin || y > ymax) return err("every point must be inside the window");
        const label = typeof p.label === "string" ? Array.from(p.label.replace(/[^\p{L}\p{N} ,().'-]/gu, "")).slice(0, 12).join("").trim() : "";
        points.push({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, label });
      }
    }
    const lines: GraphSpec["lines"] = [];
    if (args.lines !== undefined) {
      if (!Array.isArray(args.lines) || args.lines.length > MAX_GRAPH_LINES) return err(`lines must be a list of up to ${MAX_GRAPH_LINES}`);
      for (const l of args.lines) {
        if (!isObj(l)) return err("each line must be an object");
        const m = num(l.m), b = num(l.b);
        if (m === null || b === null || Math.abs(m) > 100) return err("a line needs numeric m and b");
        lines.push({ m: Math.round(m * 100) / 100, b: Math.round(b * 100) / 100 });
      }
    }
    return { ok: true, spec: { kind: "graph", xmin, xmax, ymin, ymax, points, lines } };
  }
  return err(`widget must be one of ${WIDGET_KINDS.join(", ")}`);
}

// --------------------------------------------------------------------------------------- values

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** "3/4", "1 1/2", "0.5", "-2" for a number, in the line's format. */
export function formatValue(v: number, spec: Pick<NumberLineSpec, "format" | "denominator">): string {
  if (spec.format === "fraction") {
    const total = Math.round(v * spec.denominator);
    return formatFraction(total, spec.denominator);
  }
  if (spec.format === "decimal") return String(Math.round(v * 1000) / 1000);
  return String(Math.round(v));
}

export function formatFraction(numerator: number, denominator: number): string {
  if (numerator === 0) return "0";
  const sign = numerator < 0 ? "-" : "";
  const n = Math.abs(numerator);
  const g = gcd(n, denominator) || 1;
  const rn = n / g, rd = denominator / g;
  if (rd === 1) return `${sign}${rn}`;
  const whole = Math.floor(rn / rd), rem = rn % rd;
  return whole ? `${sign}${whole} ${rem}/${rd}` : `${sign}${rem}/${rd}`;
}

/** Parse what the child's widget reports ("3/4", "1 1/2", "0.5", "-2"). Null if it is not a plain number. */
export function parseValue(s: unknown): number | null {
  if (typeof s !== "string") return null;
  const t = s.trim();
  if (!/^-?\d{1,4}(?:\.\d{1,3})?$|^-?\d{1,3}\/\d{1,3}$|^-?\d{1,3} \d{1,3}\/\d{1,3}$/.test(t)) return null;
  const neg = t.startsWith("-");
  const body = neg ? t.slice(1) : t;
  let v: number;
  if (body.includes(" ")) {
    const [w, f] = body.split(" ");
    const [a, b] = f.split("/").map(Number);
    if (!b) return null;
    v = Number(w) + a / b;
  } else if (body.includes("/")) {
    const [a, b] = body.split("/").map(Number);
    if (!b) return null;
    v = a / b;
  } else v = Number(body);
  return Number.isFinite(v) ? (neg ? -v : v) : null;
}

/** Same number, however it is written (1/2 = 2/4 = 0.5). */
export const sameValue = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Is the child's setting what the brain asked for? null when nothing was asked or the values are unreadable. */
export function matches(value: string, target: string | undefined): boolean | null {
  if (target === undefined) return null;
  const v = parseValue(value), t = parseValue(target);
  if (v === null || t === null) return null;
  return sameValue(v, t);
}

/** The target as the string the wire carries, in the widget's own format. */
export function targetString(spec: WidgetSpec): string | undefined {
  if (spec.kind === "number_line") return spec.target === undefined ? undefined : formatValue(spec.target, spec);
  if (spec.kind === "graph" || spec.kind === "diagram") return undefined; // display only: nothing for the child to match
  return spec.target ? formatFraction(spec.target.num, spec.target.den) : undefined;
}

/** Plain-words description for the model and for screen readers. */
export function describeWidget(spec: WidgetSpec): string {
  if (spec.kind === "number_line") {
    const parts = [`a number line from ${formatValue(spec.min, spec)} to ${formatValue(spec.max, spec)}`];
    if (spec.marks.length) parts.push(`with dots at ${spec.marks.map((m) => formatValue(m, spec)).join(", ")}`);
    return parts.join(" ");
  }
  if (spec.kind === "diagram") {
    const join = spec.layout === "loop" ? " joined by wires to " : " then ";
    const names = spec.parts.map((p) => `${p.label}${p.off ? " (not working)" : ""}`);
    const shape = spec.layout === "chain" ? names.join(join) : `${names.join(join)}${join}back to ${spec.parts[0].label}`;
    const broken = spec.gap !== undefined ? `, with a break between ${spec.parts[spec.gap].label} and ${spec.parts[(spec.gap + 1) % spec.parts.length].label}` : "";
    return `a picture${spec.title ? ` titled "${spec.title}"` : ""}: ${shape}${broken}`;
  }
  if (spec.kind === "graph") {
    const bits = [`a coordinate graph, x from ${spec.xmin} to ${spec.xmax} and y from ${spec.ymin} to ${spec.ymax}`];
    if (spec.points.length) bits.push(`points ${spec.points.map((p) => `(${p.x}, ${p.y})`).join(" ")}`);
    if (spec.lines.length) bits.push(`lines ${spec.lines.map((l) => `y = ${l.m}x + ${l.b}`).join(" and ")}`);
    return bits.join(", ");
  }
  return `fraction bars: ${spec.bars.map((b) => `${b.shaded} of ${b.parts} parts shaded`).join("; ")}`;
}

/** The raw argument shape (what the model sends and what parseWidget accepts), so a validated spec can travel again. */
export function widgetToArgs(spec: WidgetSpec): Record<string, unknown> {
  if (spec.kind === "number_line") {
    return { widget: "number_line", min: spec.min, max: spec.max, step: spec.step, format: spec.format, ...(spec.format === "fraction" ? { denominator: spec.denominator } : {}), marks: spec.marks, ...(spec.target !== undefined ? { target: spec.target } : {}) };
  }
  if (spec.kind === "diagram") return { widget: "diagram", layout: spec.layout, title: spec.title, parts: spec.parts.map((p) => ({ ...p })), ...(spec.gap !== undefined ? { gap: spec.gap } : {}) };
  if (spec.kind === "graph") return { widget: "graph", xmin: spec.xmin, xmax: spec.xmax, ymin: spec.ymin, ymax: spec.ymax, points: spec.points.map((p) => ({ ...p })), lines: spec.lines.map((l) => ({ ...l })) };
  return { widget: "fraction_bars", bars: spec.bars.map((b) => ({ ...b })), ...(spec.target ? { target_num: spec.target.num, target_den: spec.target.den } : {}) };
}
