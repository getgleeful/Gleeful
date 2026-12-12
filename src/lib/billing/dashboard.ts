import "server-only";
import { PLANS, allowanceWindow, isPlanId, turnsForMinutes, type PlanId, type SubStatus } from "./plans";
import { db, billingConfigured } from "./store";
import { loadBillingStats, type BillingStats } from "./stats";
import { loadEventStats, type EventStats } from "@/lib/events/stats";

/** Ranges the dashboard offers. Anything else falls back to 30. */
export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];
export function parseRange(x: unknown): RangeDays {
  const n = Number(Array.isArray(x) ? x[0] : x);
  return (RANGES as readonly number[]).includes(n) ? (n as RangeDays) : 30;
}

export interface DayPoint { date: string; trialsStarted: number; paid: number; cancelled: number; refunds: number; failed: number }
export interface Totals { trialsStarted: number; paid: number; cancelled: number; refunds: number; failed: number }
export interface ActivityRow { at: string; label: string; who: string; applied: boolean }

export interface Dashboard {
  days: RangeDays;
  /** One point per day (Asia/Manila days), oldest first, zeros filled in. */
  series: DayPoint[];
  totals: Totals;
  /** Same length of time immediately before the range, for the change arrows. */
  previous: Totals;
  /** Funnel for the range: trials started, of which became paid. Real events only. */
  funnel: { trialsStarted: number; trialToPaid: number };
  stats: BillingStats;
  usage: { subscribersWithUsage: number; turnsThisPeriod: number; atOrAbove80Percent: number };
  /** Top-ups that were PAID but not credited (no active plan, limit reached, unreadable cart): the founder refunds these in Dodo. `refunded` = already done. */
  topupsNotCredited: { at: string; who: string; refunded: boolean }[];
  /** Buyers per billing country (2-letter code; null = not known yet), most first. `active` = on a trial or plan right now. */
  buyersByCountry: { country: string | null; buyers: number; active: number }[];
  recent: ActivityRow[];
  /** First-party product events (funnel, retention, sources, health). Null when the table is missing or could not be read; see eventsNote. */
  events: EventStats | null;
  eventsNote: "not_applied" | "unavailable" | null;
  generatedAt: string;
}

/** "mum@example.com" -> "m***@example.com". The founder needs to recognise a buyer, not to read a list of addresses. */
export function maskEmail(e: string): string {
  const at = e.lastIndexOf("@");
  if (at < 1) return "unknown";
  return `${e[0]}***${e.slice(at)}`;
}

/** What our own mapped statuses mean in plain words (never the vendor's raw event name). */
export function describeChange(status: string | null, prev: string | null): string {
  if (status === "trialing" && !prev) return "Started a trial";
  if (status === "active" && prev === "trialing") return "Trial became paid";
  if (status === "active" && !prev) return "Paid without a trial";
  if (status === "active" && (prev === "canceled" || prev === "past_due")) return prev === "past_due" ? "Payment recovered" : "Came back and paid";
  if (status === "canceled" && prev === "trialing") return "Cancelled during trial";
  if (status === "canceled") return "Cancelled";
  if (status === "refunded") return "Refunded";
  if (status === "past_due") return "Payment failed";
  if (status === "trialing") return "Started another trial";
  return "Other change";
}

const zero = (): Totals => ({ trialsStarted: 0, paid: 0, cancelled: 0, refunds: 0, failed: 0 });
function add(t: Totals, p: Omit<DayPoint, "date">): void {
  t.trialsStarted += p.trialsStarted; t.paid += p.paid; t.cancelled += p.cancelled; t.refunds += p.refunds; t.failed += p.failed;
}

/** Pure: turns per-day rows (covering 2x the range) into the series, the totals and the previous-period totals. */
export function shapeSeries(rows: { d: string; trials_started: number; paid: number; cancelled: number; refunds: number; failed: number }[], days: number, today: string): { series: DayPoint[]; totals: Totals; previous: Totals } {
  const byDay = new Map(rows.map((r) => [r.d, r]));
  const series: DayPoint[] = [];
  const totals = zero();
  const previous = zero();
  const end = new Date(`${today}T00:00:00Z`).getTime();
  for (let i = days * 2 - 1; i >= 0; i--) {
    const date = new Date(end - i * 86_400_000).toISOString().slice(0, 10);
    const r = byDay.get(date);
    const p = { trialsStarted: r?.trials_started ?? 0, paid: r?.paid ?? 0, cancelled: r?.cancelled ?? 0, refunds: r?.refunds ?? 0, failed: r?.failed ?? 0 };
    if (i >= days) add(previous, p);
    else { add(totals, p); series.push({ date, ...p }); }
  }
  return { series, totals, previous };
}

/**
 * Pure: usage rows matched to each subscriber's CURRENT window (same maths as the gate). People counted once; "high" =
 * at or above 80% of the plan's monthly allowance (top-up hours not included in that limit here).
 */
export function matchUsageToWindows(subs: { email: string; plan: string; status: SubStatus; periodEnd: string | null; interval: "month" | "year"; periodStart: string | null; wasTrial?: boolean }[], usage: { email: string; windowEnd: string; turns: number }[], now: Date): { people: number; turns: number; high: number } {
  const byKey = new Map(usage.map((r) => [`${r.email}|${Date.parse(r.windowEnd)}`, r.turns]));
  let people = 0, turns = 0, high = 0;
  for (const s of subs) {
    if (!isPlanId(s.plan)) continue;
    const w = allowanceWindow(s, now);
    if (!w) continue;
    const t = byKey.get(`${s.email}|${Date.parse(w.end)}`);
    if (!t) continue;
    people++; turns += t;
    if (t >= 0.8 * turnsForMinutes(PLANS[s.plan as PlanId].monthlyMinutes)) high++;
  }
  return { people, turns, high };
}

/** Everything /admin draws, from the database (no vendor calls). Sequential on the single connection. */
export async function loadDashboard(days: RangeDays, now: Date = new Date()): Promise<Dashboard | null> {
  if (!billingConfigured()) return null;
  const sql = db();
  const stats = await loadBillingStats(now);
  if (!stats) return null;
  const today = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10); // Manila date
  // Windows start at Manila midnight of their first day, the same boundary the day buckets use (no partial first day).
  const manilaMidnight = (daysBack: number) => new Date(new Date(`${today}T00:00:00+08:00`).getTime() - daysBack * 86_400_000).toISOString();
  const since = manilaMidnight(days * 2 - 1);
  // A slow database must not keep queuing work behind a page that already gave up: stop between queries.
  const stopAt = Date.now() + 4000;
  const guard = () => { if (Date.now() > stopAt) throw new Error("deadline"); };
  const rows = await sql<{ d: string; trials_started: number; paid: number; cancelled: number; refunds: number; failed: number }[]>`
    select to_char((received_at at time zone 'Asia/Manila')::date, 'YYYY-MM-DD') as d,
      count(*) filter (where status = 'trialing' and prev_status is null)::int as trials_started,
      count(*) filter (where status = 'active' and (prev_status is null or prev_status in ('trialing', 'canceled')))::int as paid,
      count(*) filter (where status = 'canceled')::int as cancelled,
      count(*) filter (where status = 'refunded')::int as refunds,
      count(*) filter (where status = 'past_due')::int as failed
    from public.billing_events where applied and received_at >= ${since}
    group by 1`;
  guard();
  const { series, totals, previous } = shapeSeries(rows, days, today);

  const f = (await sql<{ started: number; became_paid: number }[]>`
    select count(*) filter (where status = 'trialing' and prev_status is null)::int as started,
           count(*) filter (where status = 'active' and prev_status = 'trialing')::int as became_paid
    from public.billing_events where applied and received_at >= ${manilaMidnight(days - 1)}`)[0];
  guard();

  // Usage is keyed by the CURRENT allowance window (the period for monthly plans, the monthly slice for annual ones),
  // so the match is made here with the same window maths as the gate (allowanceWindow), not by a period_end join.
  type SubRow = { email_norm: string; plan: string; status: string; period_end: Date | null; billing_interval?: string; period_start?: Date | null; last_grant: string | null };
  // last_grant: a cancelled TRIAL keeps the trial as its window (same rule as the store's lookup).
  const lastGrant = () => sql`(select e.status from public.billing_events e where e.email_norm = s.email_norm and e.applied and e.status in ('trialing', 'active') order by e.received_at desc limit 1)`;
  let subs: SubRow[];
  try {
    subs = await sql<SubRow[]>`select s.email_norm, s.plan, s.status, s.period_end, s.billing_interval, s.period_start, ${lastGrant()} as last_grant from public.subscriptions s where s.period_end > now() limit 2000`;
  } catch (e) {
    if ((e as { code?: unknown })?.code !== "42703") throw e;
    subs = await sql<SubRow[]>`select s.email_norm, s.plan, s.status, s.period_end, ${lastGrant()} as last_grant from public.subscriptions s where s.period_end > now() limit 2000`;
  }
  guard();
  const usageRows = await sql<{ email_norm: string; period_end: Date; turns: number }[]>`select email_norm, period_end, turns from public.billing_usage where period_end > now() order by turns desc limit 2000`;
  guard();
  const u = matchUsageToWindows(subs.map((s) => ({ email: s.email_norm, plan: s.plan, status: s.status as SubStatus, periodEnd: s.period_end ? s.period_end.toISOString() : null, interval: s.billing_interval === "year" ? "year" as const : "month" as const, periodStart: s.period_start ? s.period_start.toISOString() : null, wasTrial: s.status === "canceled" && s.last_grant === "trialing" })), usageRows.map((r) => ({ email: r.email_norm, windowEnd: r.period_end.toISOString(), turns: r.turns })), now);
  const turnsThisPeriod = u.turns; const high = u.high;

  // Paid-but-not-credited top-ups live in billing_topups (credited = false), keyed by Dodo's payment id, so a refund
  // of that payment marks them done. Table missing (migration not applied): nothing to list.
  let topupsNotCredited: Dashboard["topupsNotCredited"] = [];
  try {
    const nc = await sql<{ created_at: Date; email_norm: string; refunded: boolean }[]>`
      select created_at, email_norm, refunded from public.billing_topups where not credited order by created_at desc limit 20`;
    topupsNotCredited = nc.map((r) => ({ at: r.created_at.toISOString(), who: maskEmail(r.email_norm), refunded: r.refunded }));
  } catch (e) {
    if ((e as { code?: unknown })?.code !== "42P01") throw e;
  }
  guard();

  // Buyers by billing country. Column missing (migration not applied yet): an empty list, never a broken page.
  let buyersByCountry: Dashboard["buyersByCountry"] = [];
  try {
    buyersByCountry = await sql<{ country: string | null; buyers: number; active: number }[]>`
      select country, count(*)::int as buyers, (count(*) filter (where status in ('trialing', 'active') and period_end > now()))::int as active
      from public.subscriptions group by country order by buyers desc, country nulls last limit 60`;
    buyersByCountry = buyersByCountry.map((r) => ({ country: r.country, buyers: r.buyers, active: r.active }));
  } catch (e) {
    if ((e as { code?: unknown })?.code !== "42703") throw e;
  }
  guard();

  const rec = await sql<{ received_at: Date; status: string | null; prev_status: string | null; email_norm: string; applied: boolean }[]>`
    select received_at, status, prev_status, email_norm, applied from public.billing_events order by received_at desc limit 12`;
  const recent = rec.map((r) => ({ at: r.received_at.toISOString(), label: describeChange(r.status, r.prev_status), who: maskEmail(r.email_norm), applied: r.applied }));

  // Product events: a missing table (migration not applied yet) or a slow read must not hide the billing numbers above.
  let events: EventStats | null = null;
  let eventsNote: Dashboard["eventsNote"] = null;
  try { events = await loadEventStats(days, now, guard); } catch (e) { eventsNote = (e as { code?: unknown })?.code === "42P01" ? "not_applied" : "unavailable"; }

  return { days, series, totals, previous, funnel: { trialsStarted: f?.started ?? 0, trialToPaid: f?.became_paid ?? 0 }, stats, usage: { subscribersWithUsage: u.people, turnsThisPeriod, atOrAbove80Percent: high }, topupsNotCredited, buyersByCountry, recent, events, eventsNote, generatedAt: now.toISOString() };
}
