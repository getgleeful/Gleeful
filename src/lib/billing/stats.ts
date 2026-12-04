import "server-only";
import { PLANS, TOPUP_PACKS, type BillingInterval, type PlanId } from "./plans";
import { db, billingConfigured } from "./store";

/** Raw counts straight from the database; shaped for /admin. No e-mail, no id, nothing about any one person. */
export interface BillingStats {
  /** People by current status, plan and billing interval, right now. */
  current: { plan: PlanId; status: string; interval?: BillingInterval; count: number }[];
  /** Events that actually changed something, counted per window (people can appear once per event). */
  windows: { label: string; trialsStarted: number; cancelledTrials: number; trialToPaid: number; directPaid: number; paidCancelled: number; refunds: number; failedPayments: number }[];
  /** ESTIMATE: active people x list price per month (annual plans at the yearly price / 12). Before fees, tax and refunds. */
  estMonthlyUsd: number;
  /** One-time top-ups bought in the last 30 days and not refunded (separate from the monthly figure). Null = table not there yet. */
  topups30d: { count: number; usd: number } | null;
  generatedAt: string;
}

export const WINDOWS = [{ label: "Last 7 days", days: 7 }, { label: "Last 30 days", days: 30 }, { label: "All time", days: 36500 }] as const;

export function estimateMonthlyUsd(current: { plan: PlanId; status: string; interval?: BillingInterval; count: number }[]): number {
  const perMonth = (r: { plan: PlanId; interval?: BillingInterval }) => r.interval === "year" ? PLANS[r.plan].annualUsd / 12 : PLANS[r.plan].priceUsd;
  return Math.round(current.filter((r) => r.status === "active").reduce((sum, r) => sum + r.count * perMonth(r), 0));
}

/** Top-up revenue from pack sizes (300 = the 5-hour pack, 600 = the 10-hour pack). */
export function topupUsd(rows: { bought_minutes: number; n: number }[]): { count: number; usd: number } {
  let count = 0, usd = 0;
  for (const r of rows) {
    const pack = Object.values(TOPUP_PACKS).find((p) => p.minutes === r.bought_minutes);
    if (!pack) continue;
    count += r.n; usd += r.n * pack.priceUsd;
  }
  return { count, usd };
}

export async function loadBillingStats(now: Date = new Date()): Promise<BillingStats | null> {
  if (!billingConfigured()) return null;
  const sql = db();
  let cur: { plan: string; status: string; interval?: string; n: number }[];
  try {
    cur = await sql<{ plan: string; status: string; interval: string; n: number }[]>`select plan, status, billing_interval as interval, count(*)::int as n from public.subscriptions group by plan, status, billing_interval order by plan, status, billing_interval`;
  } catch (e) {
    if ((e as { code?: unknown })?.code !== "42703") throw e; // interval column not there yet: everyone is monthly
    cur = await sql<{ plan: string; status: string; n: number }[]>`select plan, status, count(*)::int as n from public.subscriptions group by plan, status order by plan, status`;
  }
  const current = cur.filter((r) => r.plan === "solo" || r.plan === "family").map((r) => ({ plan: r.plan as PlanId, status: r.status, interval: (r.interval === "year" ? "year" : "month") as BillingInterval, count: r.n }));
  let topups30d: BillingStats["topups30d"] = null;
  try {
    topups30d = topupUsd(await sql<{ bought_minutes: number; n: number }[]>`select bought_minutes, count(*)::int as n from public.billing_topups where credited and not refunded and created_at >= ${new Date(now.getTime() - 30 * 86_400_000).toISOString()} group by bought_minutes`);
  } catch (e) {
    if ((e as { code?: unknown })?.code !== "42P01") throw e;
  }
  // One round trip for all three windows (each trip to the database costs time on a serverless function).
  const labels = WINDOWS.map((w) => w.label);
  const sinces = WINDOWS.map((w) => new Date(now.getTime() - w.days * 86_400_000).toISOString());
  const rows = await sql<Record<string, number | string>[]>`
    select w.label,
      count(e.event_id) filter (where e.status = 'trialing' and e.prev_status is null)::int                       as trials_started,
      count(e.event_id) filter (where e.status = 'canceled' and e.prev_status = 'trialing')::int                  as cancelled_trials,
      count(e.event_id) filter (where e.status = 'active'   and e.prev_status = 'trialing')::int                  as trial_to_paid,
      count(e.event_id) filter (where e.status = 'active'   and e.prev_status is null)::int                       as direct_paid,
      count(e.event_id) filter (where e.status = 'canceled' and e.prev_status in ('active', 'past_due'))::int     as paid_cancelled,
      count(e.event_id) filter (where e.status = 'refunded')::int                                                 as refunds,
      count(e.event_id) filter (where e.status = 'past_due')::int                                                 as failed_payments
    from (values (${labels[0]}::text, ${sinces[0]}::timestamptz), (${labels[1]}::text, ${sinces[1]}::timestamptz), (${labels[2]}::text, ${sinces[2]}::timestamptz)) as w(label, since)
    left join public.billing_events e on e.applied and e.received_at >= w.since
    group by w.label`;
  const windows = labels.map((label) => {
    const r = rows.find((x) => x.label === label) ?? {};
    const n = (k: string) => Number(r[k] ?? 0);
    return { label, trialsStarted: n("trials_started"), cancelledTrials: n("cancelled_trials"), trialToPaid: n("trial_to_paid"), directPaid: n("direct_paid"), paidCancelled: n("paid_cancelled"), refunds: n("refunds"), failedPayments: n("failed_payments") };
  });
  return { current, windows, estMonthlyUsd: estimateMonthlyUsd(current), topups30d, generatedAt: now.toISOString() };
}
