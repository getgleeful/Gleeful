import "server-only";
import { billingConfigured, db } from "@/lib/billing/store";
import { later } from "@/lib/events/later";
import { gapLabel } from "./spec";
import { GAP_TOP_SQL, GAP_UPSERT_SQL, WORLD_GAP_TOP_SQL, WORLD_GAP_UPSERT_SQL } from "./gapsSql";

export interface GapRow { label: string; asks: number; firstAt: string; lastAt: string }
export interface GapDeps { configured: () => boolean; run: (label: string) => Promise<void> }
const defaults: GapDeps = { configured: billingConfigured, run: async (label) => { await db().unsafe(GAP_UPSERT_SQL, [label]); } };
const worldDefaults: GapDeps = { configured: billingConfigured, run: async (label) => { await db().unsafe(WORLD_GAP_UPSERT_SQL, [label]); } };

/** At most this many gap writes a minute per warm instance: a burst of lessons cannot turn into a burst of database writes. */
export const GAP_WRITES_PER_MINUTE = 30;
type Bucket = { minute: number; n: number };
// Each list has its own counter, so a burst of one can never starve the other (reviewer, 9 Dec).
const buckets: { visual: Bucket; world: Bucket } = { visual: { minute: 0, n: 0 }, world: { minute: 0, n: 0 } };
export const resetGapThrottleForTest = () => { buckets.visual = { minute: 0, n: 0 }; buckets.world = { minute: 0, n: 0 }; };
/** A label about a person in the child's life ("my friend sam", "grandma maria") is never stored, whatever its shape. */
const PERSONAL = /\b(my|me|mine|i|friend|friends|mom|mum|mommy|mama|dad|daddy|papa|brother|sister|grandma|grandpa|lola|lolo|tita|tito|ate|kuya|aunt|uncle|cousin|teacher|baby|classmate)\b/;

/**
 * Count the things the tutor wanted to show and we had no picture of. Best effort, after the response, never throws.
 * Only an object name is kept (lower-case letters, at most three short words, see gapLabel): never who asked or what a child typed.
 * `skip`: words that must not be stored even if they pass the shape (the child's own first name).
 */
export function recordGaps(labels: readonly string[], skip: readonly string[] = [], deps: GapDeps = defaults, now: number = Date.now()): void {
  record(labels, skip, deps, now, "visual");
}

function record(labels: readonly string[], skip: readonly string[], deps: GapDeps, now: number, list: "visual" | "world"): void {
  try {
    if (!deps.configured()) return;
    const no = new Set(skip.map((s) => s.toLowerCase()));
    const clean = [...new Set(labels.map(gapLabel).filter((l): l is string => l !== null && !PERSONAL.test(l) && !l.split(" ").some((w) => no.has(w))))].slice(0, 6);
    for (const label of clean) {
      const minute = Math.floor(now / 60_000);
      if (buckets[list].minute !== minute) buckets[list] = { minute, n: 0 };
      const bucket = buckets[list];
      if (bucket.n >= GAP_WRITES_PER_MINUTE) return;
      bucket.n++;
      later(() => deps.run(label));
    }
  } catch { /* analytics never breaks a lesson */ }
}

/** The most asked-for missing things, for /admin. */
export async function topGaps(limit = 50): Promise<GapRow[]> {
  const rows = await db().unsafe<{ label: string; asks: number; first_at: Date; last_at: Date }[]>(GAP_TOP_SQL, [Math.min(200, Math.max(1, limit))]);
  return rows.map((r) => ({ label: r.label, asks: Number(r.asks), firstAt: r.first_at.toISOString(), lastAt: r.last_at.toISOString() }));
}

/**
 * "Worlds to build next": the topic a child asked about that no world shows yet, as the tutor named it (wishWorld). Same rules,
 * same shared write cap and the same label shape as recordGaps; the child's own name is skipped.
 */
export function recordWorldGaps(labels: readonly string[], skip: readonly string[] = [], deps: GapDeps = worldDefaults, now: number = Date.now()): void {
  record(labels, skip, deps, now, "world");
}

/** The most asked-for topics with no world yet, for /admin. */
export async function topWorldGaps(limit = 50): Promise<GapRow[]> {
  const rows = await db().unsafe<{ label: string; asks: number; first_at: Date; last_at: Date }[]>(WORLD_GAP_TOP_SQL, [Math.min(200, Math.max(1, limit))]);
  return rows.map((r) => ({ label: r.label, asks: Number(r.asks), firstAt: r.first_at.toISOString(), lastAt: r.last_at.toISOString() }));
}
