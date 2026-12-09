import "server-only";
import { billingConfigured, db } from "@/lib/billing/store";
import { later } from "@/lib/events/later";
import { gapLabel } from "./spec";
import { GAP_TOP_SQL, GAP_UPSERT_SQL } from "./gapsSql";

export interface GapRow { label: string; asks: number; firstAt: string; lastAt: string }
export interface GapDeps { configured: () => boolean; run: (label: string) => Promise<void> }
const defaults: GapDeps = { configured: billingConfigured, run: async (label) => { await db().unsafe(GAP_UPSERT_SQL, [label]); } };

/** At most this many gap writes a minute per warm instance: a burst of lessons cannot turn into a burst of database writes. */
export const GAP_WRITES_PER_MINUTE = 30;
let bucket = { minute: 0, n: 0 };
export const resetGapThrottleForTest = () => { bucket = { minute: 0, n: 0 }; };

/**
 * Count the things the tutor wanted to show and we had no picture of. Best effort, after the response, never throws.
 * Only an object name is kept (lower-case letters, at most three short words, see gapLabel): never who asked or what a child typed.
 * `skip`: words that must not be stored even if they pass the shape (the child's own first name).
 */
export function recordGaps(labels: readonly string[], skip: readonly string[] = [], deps: GapDeps = defaults, now: number = Date.now()): void {
  try {
    if (!deps.configured()) return;
    const no = new Set(skip.map((s) => s.toLowerCase()));
    const clean = [...new Set(labels.map(gapLabel).filter((l): l is string => l !== null && !l.split(" ").some((w) => no.has(w))))].slice(0, 6);
    for (const label of clean) {
      const minute = Math.floor(now / 60_000);
      if (bucket.minute !== minute) bucket = { minute, n: 0 };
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
