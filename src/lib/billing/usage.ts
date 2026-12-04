import { TURNS_PER_MINUTE, capMinutes, turnsForMinutes, type Subscription } from "./plans";

/**
 * The usage bar ("like Claude's usage level"). Pure, no I/O, no prices.
 *
 * HONEST STATUS: usage is counted in model turns and converted to minutes with an ESTIMATE of 2.7 turns per live minute
 * (plans.ts). Every line therefore starts with "About", and the parent page carries a one-line note that hours are
 * estimated from lesson activity. Never present these as exact minutes.
 */
export type UsageLevel = "calm" | "amber" | "red";

export interface UsageBar {
  /** 0..1, share of the allowance used (clamped). */
  fraction: number;
  level: UsageLevel;
  trial: boolean;
  capMinutes: number;
  /** ESTIMATE, never below 0. */
  leftMinutes: number;
  /** Parent page: "About 6 h 20 min left of 10 h · resets December 31, 2026". */
  label: string;
  /** Plain status word so colour is never the only signal. */
  status: string;
}

/** What the lesson app (child-facing) may show: no prices, no buttons, no dates. */
export interface ChildUsage {
  fraction: number;
  level: UsageLevel;
  /** "About 6 h left this month". */
  label: string;
  /** At 90% or more (not yet 100%): a gentle note for the grown-up. Null otherwise. */
  note: string | null;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

/** "6 h 20 min", "45 min", "10 h", "0 min". */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  const h = Math.floor(m / 60), r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/** Whole hours for the child view, rounded down; under an hour shows minutes. */
function roughLeft(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  return m >= 60 ? `${Math.floor(m / 60)} h` : `${m} min`;
}

/**
 * The bar for this period: allowance = plan (or trial) minutes + this period's top-up bonus; filled by turns used.
 * Null when there is nothing to measure (no plan, refunded, payment failed, or the period is over).
 */
export function usageBar(sub: Subscription | null, usedTurns: number, now: Date): UsageBar | null {
  if (!sub || sub.status === "refunded" || sub.status === "past_due" || !sub.periodEnd) return null;
  const end = Date.parse(sub.periodEnd);
  if (!Number.isFinite(end) || end <= now.getTime()) return null;
  const cap = capMinutes(sub);
  const capTurns = turnsForMinutes(cap);
  if (capTurns <= 0) return null;
  const used = Number.isFinite(usedTurns) && usedTurns > 0 ? Math.floor(usedTurns) : 0;
  const fraction = Math.min(1, used / capTurns);
  const leftMinutes = Math.max(0, Math.floor((capTurns - used) / TURNS_PER_MINUTE + 1e-9)); // 1e-9: 81/2.7 is 29.999... in floating point
  const level: UsageLevel = fraction >= 1 ? "red" : fraction >= 0.8 ? "amber" : "calm";
  const trial = sub.status === "trialing" || (sub.status === "canceled" && sub.wasTrial === true);
  // Monthly plans: the window is the period. Annual plans: the monthly window inside the year.
  const windowEnd = sub.windowEnd ?? sub.periodEnd;
  const date = fmtDate(trial ? sub.periodEnd : windowEnd);
  const finalWindow = Date.parse(windowEnd) >= end;
  const left = `About ${formatDuration(leftMinutes)} left`;
  const label = trial
    ? `${left} of your ${cap / 60 === Math.floor(cap / 60) ? `${cap / 60}-hour` : formatDuration(cap)} trial · ends ${date}`
    : `${left} of ${formatDuration(cap)} · ${sub.status === "canceled" && finalWindow ? "ends" : "resets"} ${date}`;
  const status = level === "red" ? (trial ? "Trial time used up" : "This month's time is used up") : level === "amber" ? "Running low" : "Plenty left";
  return { fraction, level, trial, capMinutes: cap, leftMinutes, label, status };
}

/** The lesson app's compact view. Derived from the same numbers; deliberately carries no price, date or button. */
export function childUsage(bar: UsageBar | null): ChildUsage | null {
  if (!bar) return null;
  const label = bar.level === "red"
    ? (bar.trial ? "About 0 min left in the free trial" : "About 0 min left this month")
    : `About ${roughLeft(bar.leftMinutes)} left ${bar.trial ? "in the free trial" : "this month"}`;
  const note = bar.fraction >= 0.9 && bar.fraction < 1 ? `Almost out of hours ${bar.trial ? "in the free trial" : "this month"} — ask a grown-up` : null;
  return { fraction: bar.fraction, level: bar.level, label, note };
}
