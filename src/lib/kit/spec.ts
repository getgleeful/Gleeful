/**
 * The "show it" kit: teaching MOVES that work with any topic (docs/SHOW_KIT.md). The tutor picks a move and names the
 * things in everyday words; code decides everything else (which picture, where it stands, how it moves, what is right).
 *   count  put N of one thing on the table; the child taps each one to count it
 *   share  N of one thing dealt into G equal groups, one each per tap (division); leftovers stay in the pile
 *   sort   2 to 6 things, each belonging to one of 2 or 3 named groups; the child sends each to a group
 * The model sends words and small whole numbers only: no coordinates, code, markup or URLs. Pure data, client and server.
 */
import { resolveThing } from "./things";

export const KIT_MOVES = ["count", "share", "sort"] as const;
export type KitMove = (typeof KIT_MOVES)[number];
export const KIT_LIMITS = { count: 20, share: 24, groups: 6, sortItems: 6, bins: 3, word: 18, bin: 16 } as const;

/** One thing on the table. `thing` is a library id (a picture exists) or null (shown as a labelled card). `label` is what the child reads. */
export interface KitItem { label: string; thing: string | null }
export type KitSpec =
  | { move: "count"; item: KitItem; n: number }
  | { move: "share"; item: KitItem; n: number; groups: number; groupName: string }
  | { move: "sort"; bins: string[]; items: (KitItem & { bin: number })[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
/** An everyday word or two for a child to read: letters (any alphabet), spaces, hyphens, apostrophes. Nothing else gets on screen. */
export function kitWord(v: unknown, max: number): string | null {
  if (typeof v !== "string" || /[\u0000-\u001f\u007f-\u009f]/.test(v)) return null; // no line breaks or control characters, even ones a trim would hide
  const w = v.replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  if (!w || Array.from(w).length > max || !/^[\p{L}\p{M}][\p{L}\p{M}' -]*$/u.test(w)) return null;
  return w;
}
function item(word: unknown): KitItem | null {
  const label = kitWord(word, KIT_LIMITS.word);
  if (!label) return null;
  return { label, thing: resolveThing(label)?.id ?? null };
}

export type KitResult = { ok: true; spec: KitSpec } | { ok: false; error: string };
const err = (error: string): KitResult => ({ ok: false, error });

export function parseKit(args: unknown): KitResult {
  if (!isObj(args)) return err("things must be an object");
  const L = KIT_LIMITS;
  switch (args.move) {
    case "count": {
      const it = item(args.thing), n = int(args.count, 1, L.count);
      if (!it) return err(`thing must be one or two everyday words (letters only, up to ${L.word} characters)`);
      if (n === null) return err(`count must be a whole number from 1 to ${L.count}`);
      return { ok: true, spec: { move: "count", item: it, n } };
    }
    case "share": {
      const it = item(args.thing), n = int(args.count, 2, L.share), groups = int(args.groups, 2, L.groups);
      if (!it) return err(`thing must be one or two everyday words (letters only, up to ${L.word} characters)`);
      if (n === null) return err(`count must be a whole number from 2 to ${L.share}`);
      if (groups === null) return err(`groups must be a whole number from 2 to ${L.groups}`);
      if (groups > n) return err("there must be at least one thing for each group");
      const groupName = args.group_name === undefined ? "groups" : kitWord(args.group_name, L.bin);
      if (!groupName) return err(`group_name must be a short word such as friends or baskets (up to ${L.bin} characters)`);
      return { ok: true, spec: { move: "share", item: it, n, groups, groupName } };
    }
    case "sort": {
      if (!Array.isArray(args.bins) || args.bins.length < 2 || args.bins.length > L.bins) return err(`bins must be 2 or ${L.bins} group names`);
      const bins: string[] = [];
      for (const b of args.bins) {
        const w = kitWord(b, L.bin);
        if (!w || bins.some((x) => x.toLowerCase() === w.toLowerCase())) return err(`each bin needs its own short name (letters only, up to ${L.bin} characters)`);
        bins.push(w);
      }
      if (!Array.isArray(args.items) || args.items.length < 2 || args.items.length > L.sortItems) return err(`items must be 2 to ${L.sortItems} things`);
      const items: (KitItem & { bin: number })[] = [];
      for (const raw of args.items) {
        if (!isObj(raw)) return err("each item needs a thing and a bin");
        const it = item(raw.thing), bin = int(raw.bin, 0, bins.length - 1);
        if (!it || bin === null) return err(`each item needs a thing (everyday word) and a bin number from 0 to ${bins.length - 1}`);
        if (items.some((x) => x.label.toLowerCase() === it.label.toLowerCase())) return err("each item must be a different thing");
        items.push({ ...it, bin });
      }
      if (new Set(items.map((i) => i.bin)).size < 2) return err("the items must not all belong to the same bin");
      return { ok: true, spec: { move: "sort", bins, items } };
    }
    default:
      return err(`move must be one of ${KIT_MOVES.join(", ")}`);
  }
}

/** Back to the model-facing argument shape (the scripted brain and tests build commands this way). */
export function kitToArgs(s: KitSpec): Record<string, unknown> {
  if (s.move === "count") return { move: s.move, thing: s.item.label, count: s.n };
  if (s.move === "share") return { move: s.move, thing: s.item.label, count: s.n, groups: s.groups, group_name: s.groupName };
  return { move: s.move, bins: s.bins, items: s.items.map((i) => ({ thing: i.label, bin: i.bin })) };
}

/** Everyday words the tutor asked to show that we have no picture for (shown as cards). Lower case, for the gap report. */
export function kitGaps(s: KitSpec): string[] {
  const items = s.move === "sort" ? s.items : [s.item];
  return [...new Set(items.filter((i) => i.thing === null).map((i) => gapLabel(i.label)).filter((w): w is string => w !== null))];
}
/** A gap is stored only as plain lower-case English letters, at most three short words: an object name, nothing else. */
export function gapLabel(label: string): string | null {
  const w = label.toLowerCase().replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim().replace(/^(a|an|the|some) /, "");
  return /^[a-z]{2,20}( [a-z]{2,20}){0,2}$/.test(w) ? w : null;
}

export const kitShareEach = (s: Extract<KitSpec, { move: "share" }>) => Math.floor(s.n / s.groups);
export const kitShareLeft = (s: Extract<KitSpec, { move: "share" }>) => s.n % s.groups;

/** A sentence for screen readers and tests. */
export function describeKit(s: KitSpec): string {
  if (s.move === "count") return `${s.n} ${s.item.label} to count`;
  if (s.move === "share") return `${s.n} ${s.item.label} to share between ${s.groups} ${s.groupName}`;
  return `${s.items.length} things to sort into ${s.bins.join(", ")}`;
}
