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
/** How often the plan is billed. The ALLOWANCE resets monthly either way (annual plans: monthly windows). */
export type BillingInterval = "month" | "year";
export const isInterval = (x: unknown): x is BillingInterval => x === "month" || x === "year";

/** Annual prices (founder, 4 Dec 2026): Solo US$300/yr, Family US$850/yr; same 7-day card-required trial. */
export const PLANS: Readonly<Record<PlanId, { priceUsd: number; annualUsd: number; monthlyMinutes: number; maxChildren: number }>> = Object.freeze({
  solo: Object.freeze({ priceUsd: 29, annualUsd: 300, monthlyMinutes: 600, maxChildren: 1 }),
  family: Object.freeze({ priceUsd: 79, annualUsd: 850, monthlyMinutes: 2400, maxChildren: 4 }),
});
/** Honest saving of annual vs 12 monthly payments, rounded: Solo 348 -> 300 = 14%, Family 948 -> 850 = 10%. */
export function annualSavingPercent(plan: PlanId): number {
  const twelve = PLANS[plan].priceUsd * 12;
  return Math.round(((twelve - PLANS[plan].annualUsd) / twelve) * 100);
}
export const TRIAL_DAYS = 7;
/** Top-up packs (founder, 4 Dec 2026): one-time extra hours for the CURRENT allowance window, at most 4 packs per window. */
export type TopupPack = "topup5" | "topup10";
export const TOPUP_PACKS: Readonly<Record<TopupPack, { minutes: number; priceUsd: number }>> = Object.freeze({
  topup5: Object.freeze({ minutes: 300, priceUsd: 25 }),
  topup10: Object.freeze({ minutes: 600, priceUsd: 40 }),
});
export const TOPUP_MAX_PER_WINDOW = 4;
/**
 * "About 5 hours · US$25" / "About 10 hours · US$40 (best value)". "About": hours are counted from lesson activity at an
 * ESTIMATED 2.7 turns a minute, so a pack is never sold as exact minutes. The 10-hour pack is US$4/h vs US$5/h.
 */
export function topupPackLabel(pack: TopupPack): string {
  const p = TOPUP_PACKS[pack];
  return `About ${p.minutes / 60} hours · US$${p.priceUsd}${pack === "topup10" ? " (best value)" : ""}`;
}
/** Shown next to every pack offer. */
export const HOURS_ESTIMATE_NOTE = "Hours are estimated from lesson activity.";
/** "US$29/month" or "US$300/yr — about 14% off" (vs 12 monthly payments). */
export function planPriceLabel(plan: PlanId, interval: BillingInterval): string {
  return interval === "year" ? `US$${PLANS[plan].annualUsd}/yr — about ${annualSavingPercent(plan)}% off` : `US$${PLANS[plan].priceUsd}/month`;
}
export const isTopupPack = (x: unknown): x is TopupPack => x === "topup5" || x === "topup10";

const MONTH_MS_GUARD = 13; // at most 13 monthly boundaries in a yearly period

/** Same day-of-month n months later (UTC, same time of day); a day the month lacks is clamped (Jan 31 + 1 = Feb 28/29). */
export function addMonthsClamped(d: Date, n: number): Date {
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
}

/**
 * The allowance window that contains `now`. Monthly plans and trials: the billing period itself (ends at periodEnd).
 * Annual plans: month slices anchored to the period start (each boundary is start + k months, day clamped), the last
 * one cut at periodEnd. Start unknown: periodEnd minus 12 months. Pure.
 */
export function allowanceWindow(sub: { status: SubStatus; periodEnd: string | null; periodStart?: string | null; interval?: BillingInterval; wasTrial?: boolean }, now: Date): { start: string | null; end: string } | null {
  if (!sub.periodEnd) return null;
  const pe = new Date(sub.periodEnd);
  if (!Number.isFinite(pe.getTime())) return null;
  if (sub.interval !== "year" || sub.status === "trialing" || (sub.status === "canceled" && sub.wasTrial)) return { start: sub.periodStart ?? null, end: pe.toISOString() };
  const ps = sub.periodStart ? new Date(sub.periodStart) : null;
  // A start more than 13 months before the end is stale (from an older period): derive it instead.
  const start = ps && Number.isFinite(ps.getTime()) && ps.getTime() < pe.getTime() && ps.getTime() >= addMonthsClamped(pe, -13).getTime() ? ps : addMonthsClamped(pe, -12);
  let from = start;
  for (let k = 1; k <= MONTH_MS_GUARD; k++) {
    const next = addMonthsClamped(start, k);
    const end = next.getTime() < pe.getTime() ? next : pe;
    if (now.getTime() < end.getTime() || end.getTime() === pe.getTime()) return { start: from.toISOString(), end: end.toISOString() };
    from = next;
  }
  return { start: from.toISOString(), end: pe.toISOString() };
}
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
  /** Paid top-up minutes for the CURRENT allowance window (after any refund). Gone when the window ends. */
  bonusMinutes?: number;
  /** Top-ups bought in the current window and not refunded (for the 4-per-window limit). */
  topups?: number;
  /** Monthly (default) or yearly billing. */
  interval?: BillingInterval;
  /** Start of the current billing period, when known (anchors annual windows). */
  periodStart?: string | null;
  /** End of the current allowance window (= periodEnd for monthly plans and trials). Usage and top-ups are keyed by it. */
  windowEnd?: string;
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
  if ((sub.topups ?? 0) >= TOPUP_MAX_PER_WINDOW) return "limit";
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

/**
 * "Start my plan now" (Kiko, 12 Dec 2026): a TRIAL whose 2 trial hours are used up may end the trial early and pay for the plan
 * today, which starts a fresh month with the plan's full hours. Only a trialing row still inside its trial, with the cap reached.
 */
export function canStartNow(sub: Subscription | null, usedTurns: number, now: Date): boolean {
  if (!sub || sub.status !== "trialing" || !isPlanId(sub.plan)) return false;
  const end = sub.periodEnd ? Date.parse(sub.periodEnd) : NaN;
  if (!Number.isFinite(end) || end <= now.getTime() + START_NOW_LEAD_MS) return false;
  const d = decide(sub, usedTurns, now);
  return !d.allowed && d.reason === "cap_reached";
}
/** Dodo only takes a FUTURE billing date: the trial ends this long after the click (checked in Dodo test mode, 12 Dec 2026). */
export const START_NOW_LEAD_MS = 2 * 60_000;

/** One /admin row's share of the monthly revenue estimate, unrounded: paying people x list price per month (annual = yearly price / 12). A row that is not paying earns 0. */
export function rowMonthlyUsd(r: { plan: PlanId; status: string; interval?: BillingInterval; count: number }): number {
  if (r.status !== "active") return 0;
  return r.count * (r.interval === "year" ? PLANS[r.plan].annualUsd / 12 : PLANS[r.plan].priceUsd);
}
