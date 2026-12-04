/**
 * Plans, trial and monthly allowance rules. Pure functions: no I/O, no secrets, safe to import anywhere.
 *
 * Money and limits come from the founder's decisions (23 Nov 2026): Solo US$29/mo up to 10 h, Family US$79/mo up to 40 h,
 * 7-day card-required trial capped at 2 h of live teaching. These are the sellable promises, so they live in ONE place.
 *
 * HONEST STATUS: usage is counted in model turns (the server sees those), converted to hours with an ESTIMATE of
 * 2.7 turns per live minute (config/pricing.json "assumptions.turnsPerMinute"). It is a brake that protects margin,
 * not a stopwatch. Revisit when real sessions give a measured number.
 */
export type PlanId = "solo" | "family";
export type SubStatus = "trialing" | "active" | "past_due" | "canceled" | "refunded";

export const PLANS: Readonly<Record<PlanId, { priceUsd: number; monthlyMinutes: number; maxChildren: number }>> = Object.freeze({
  solo: Object.freeze({ priceUsd: 29, monthlyMinutes: 600, maxChildren: 1 }),
  family: Object.freeze({ priceUsd: 79, monthlyMinutes: 2400, maxChildren: 4 }),
});
export const TRIAL_DAYS = 7;
/** Top-up (founder, 4 Dec 2026): US$25 one-time = 5 extra hours in the CURRENT paid period, at most 4 per period. */
export const TOPUP = Object.freeze({ priceUsd: 25, minutes: 300, maxPerPeriod: 4 });
export const TRIAL_MINUTES = 120;
/** ESTIMATE (see header). */
export const TURNS_PER_MINUTE = 2.7;

export function isPlanId(x: unknown): x is PlanId {
  return typeof x === "string" && Object.hasOwn(PLANS, x);
}

export function turnsForMinutes(minutes: number): number {
  return Math.floor(minutes * TURNS_PER_MINUTE);
}

export interface Subscription {
  plan: PlanId;
  status: SubStatus;
  /** ISO time the trial ends (trialing) or the paid period ends (active/past_due/canceled). */
  periodEnd: string | null;
  /** True when a canceled row was still a trial when it was cancelled: it keeps the TRIAL allowance until the trial end. */
  wasTrial?: boolean;
  /** Paid top-up minutes for the CURRENT period (after any refund). Gone when the period end changes (renewal). */
  bonusMinutes?: number;
  /** Top-ups bought in the current period and not refunded (for the 4-per-period limit). */
  topups?: number;
}

/** The allowance (minutes) that applies to this row: the trial cap for a trial, also after it was cancelled. */
export function capMinutes(sub: Subscription): number {
  const base = sub.status === "trialing" || (sub.status === "canceled" && sub.wasTrial) ? TRIAL_MINUTES : PLANS[sub.plan].monthlyMinutes;
  const bonus = Number.isFinite(sub.bonusMinutes) && sub.bonusMinutes! > 0 ? Math.floor(sub.bonusMinutes!) : 0;
  return base + bonus;
}

/**
 * May this parent buy a top-up now? Only a PAID active plan with time left in its period, under the per-period limit.
 * "prominent" when this month's allowance is used up. Pure (used by the parent page and the checkout route).
 */
export type TopupOffer = "none" | "available" | "prominent" | "limit";
export function topupOffer(sub: Subscription | null, usedTurns: number, now: Date): TopupOffer {
  if (!sub || sub.status !== "active" || !isPlanId(sub.plan)) return "none";
  const end = sub.periodEnd ? Date.parse(sub.periodEnd) : NaN;
  if (!Number.isFinite(end) || end <= now.getTime()) return "none";
  if ((sub.topups ?? 0) >= TOPUP.maxPerPeriod) return "limit";
  const d = decide(sub, usedTurns, now);
  return !d.allowed && d.reason === "cap_reached" ? "prominent" : "available";
}

export type Decision =
  | { allowed: true; turnsLeft: number; capTurns: number }
  | { allowed: false; reason: "no_subscription" | "inactive" | "expired" | "cap_reached" };

/**
 * Can this parent use the live tutor right now?
 * - no subscription row, refunded: no.
 * - trialing: yes until the trial end, and until the 2 h trial allowance is used.
 * - active: yes until the plan's monthly allowance is used.
 * - past_due: no (payment failed; they can fix it in the Dodo customer portal).
 * - canceled: yes only until the period they already paid for ends (a cancelled TRIAL keeps the 2 h trial cap).
 * `usedTurns` is the usage inside the CURRENT period only (the caller resets it each period).
 */
export function decide(sub: Subscription | null, usedTurns: number, now: Date): Decision {
  if (!sub) return { allowed: false, reason: "no_subscription" };
  if (!isPlanId(sub.plan)) return { allowed: false, reason: "no_subscription" };
  if (sub.status === "refunded" || sub.status === "past_due") return { allowed: false, reason: "inactive" };
  const end = sub.periodEnd ? Date.parse(sub.periodEnd) : NaN;
  if (sub.status === "trialing" || sub.status === "canceled") {
    if (!Number.isFinite(end) || end <= now.getTime()) return { allowed: false, reason: "expired" };
  }
  // An active plan always has a period end (the database allows null, the app must not treat it as unlimited).
  if (sub.status === "active" && (!Number.isFinite(end) || end <= now.getTime())) return { allowed: false, reason: "expired" };
  const capTurns = turnsForMinutes(capMinutes(sub));
  const used = Number.isFinite(usedTurns) && usedTurns > 0 ? Math.floor(usedTurns) : 0;
  if (used >= capTurns) return { allowed: false, reason: "cap_reached" };
  return { allowed: true, turnsLeft: capTurns - used, capTurns };
}
