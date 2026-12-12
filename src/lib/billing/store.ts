import "server-only";
import postgres from "postgres";
import { TOPUP_MAX_PER_WINDOW, TRIAL_DAYS, allowanceWindow, capMinutes, isInterval, isPlanId, turnsForMinutes, type BillingInterval, type PlanId, type Subscription, type SubStatus } from "./plans";
import type { BillingChange, ChangeKind } from "./provider";

/**
 * Server-side billing storage. Talks to Postgres as the narrow `billing_writer` role (see the billing migration),
 * never as service_role, never from the browser. `BILLING_DATABASE_URL` is a server-only secret.
 */
export interface BillingStore {
  /** Current subscription and turns used in its current period. Throws when the database cannot be reached (callers fail closed). */
  lookup(email: string): Promise<{ sub: Subscription | null; usedTurns: number }>;
  /** Idempotent: a replayed event id changes nothing and returns "duplicate". */
  apply(change: BillingChange, now: Date): Promise<"applied" | "duplicate" | "ignored">;
  /** Counts one model turn against the current period. Best effort. */
  addTurn(email: string, periodEnd: string): Promise<void>;
  /** The payment provider's customer id for this buyer (customer portal), or null. */
  customerId(email: string): Promise<string | null>;
  /** The provider's subscription id for this e-mail, or null. */
  subscriptionId?(email: string): Promise<string | null>;
}

const DAY = 86_400_000;
/** ESTIMATE used only when a paid event does not say when the period ends; the next renewal event corrects it. */
const UNKNOWN_PAID_PERIOD_DAYS = 32;

/** The period end to store for a granting event: the event's own date, else a documented estimate. */
export function periodEndFor(change: BillingChange, now: Date): string | null {
  if (change.periodEnd) return change.periodEnd;
  if (change.status === "trialing") return new Date(now.getTime() + TRIAL_DAYS * DAY).toISOString();
  if (change.status === "active") return new Date(now.getTime() + (change.interval === "year" ? 366 : UNKNOWN_PAID_PERIOD_DAYS) * DAY).toISOString();
  return null;
}

let client: ReturnType<typeof postgres> | null = null;
/** The one server-only connection (narrow billing_writer role). Also used by the admin numbers and the feedback inbox. */
export function db() {
  const url = process.env.BILLING_DATABASE_URL?.trim();
  if (!url) throw new Error("billing_unconfigured");
  // max 1: one connection per serverless instance. prepare:false: required by Supabase's transaction pooler.
  // max_pipeline 1: Supabase's pooler (Supavisor before 2.10, port 6543) never answers pipelined queries in transaction mode,
  // which hung /parent for minutes (8 Dec 2026; postgres README "Connection poolers"). query_timeout 8: if the pooler or
  // network goes silent anyway, the query rejects (callers show their calm "not connected" state) instead of hanging the page.
  client ??= postgres(url, { max: 1, max_pipeline: 1, query_timeout: 8, prepare: false, ssl: "require", connect_timeout: 5, idle_timeout: 20, max_lifetime: 300 });
  return client;
}
export const billingConfigured = () => Boolean(process.env.BILLING_DATABASE_URL?.trim());

const STOPS: ReadonlySet<SubStatus> = new Set(["past_due", "canceled", "refunded"]);
/** Only these can start (or restart) access for someone who has no live plan. Renewals and payments cannot. */
const STARTS: ReadonlySet<ChangeKind> = new Set(["purchased", "trial_started"]);

export interface CurrentRow { status: SubStatus; lastEventAt: Date | null; subscriptionId?: string | null }

/**
 * What to do with a change given the row we already hold. Pure, so the ordering rules are unit-tested.
 *  - Nothing but a new trial, purchase or renewal creates a row. A payment or plan change alone never does.
 *  - An event the provider dated BEFORE the last one we applied is stale: ignored (a late retry cannot undo a refund).
 *  - A stop never touches a row that now belongs to a DIFFERENT (newer) subscription. A refund only stops access when it
 *    names the CURRENT subscription (otherwise we cannot tell what was refunded).
 *  - A trial start only ever CREATES a row: never a second trial, never a downgrade. A returning buyer's new trial
 *    (new subscription id) gives access only once its first payment arrives. Exception: subscription.active with no
 *    created_at for the SAME subscription is a reactivation.
 *  - An ended row (canceled/refunded) comes back through a new purchase, or any grant for a NEW subscription id; a
 *    refunded row also through a renewal or payment of the same subscription dated after the refund.
 *  - A payment repairs a trial (first charge) or a failed payment; a plan change keeps a trial a trial.
 */
export function ruleFor(change: BillingChange, cur: CurrentRow | null, now: Date): "grant" | "stop" | "ignore" {
  void now;
  const isStop = STOPS.has(change.status);
  if (!cur) return isStop || !change.plan || change.kind === "payment_ok" || change.kind === "plan_changed" ? "ignore" : "grant";
  if (change.eventAt && cur.lastEventAt && Date.parse(change.eventAt) < cur.lastEventAt.getTime()) return "ignore";
  const sameSub = Boolean(change.subscriptionId && cur.subscriptionId && change.subscriptionId === cur.subscriptionId);
  const otherSub = Boolean(change.subscriptionId && cur.subscriptionId && change.subscriptionId !== cur.subscriptionId);
  const ended = cur.status === "canceled" || cur.status === "refunded";
  if (change.kind === "refunded") return sameSub && cur.status !== "refunded" ? "stop" : "ignore";
  if (isStop) return cur.status === "refunded" || otherSub ? "ignore" : "stop"; // refunded is terminal against stops
  if (change.kind === "payment_ok") {
    if (otherSub) return ended ? "grant" : "ignore"; // a NEW subscription's payment on an ended row = a new purchase
    return cur.status === "trialing" || cur.status === "past_due" || (cur.status === "refunded" && sameSub) ? "grant" : "ignore";
  }
  if (change.kind === "plan_changed") return change.plan && !otherSub && (cur.status === "trialing" || cur.status === "active") ? "grant" : "ignore";
  if (!change.plan) return "ignore";
  // One trial per e-mail. A same-subscription "active" with no created_at only reactivates a row whose payment failed.
  if (change.kind === "trial_started") return change.maybeReactivation && sameSub && cur.status === "past_due" ? "grant" : "ignore";
  if (change.kind === "renewed" && cur.status === "refunded" && sameSub) return "grant"; // charged again after the refund
  if (ended && !STARTS.has(change.kind) && !otherSub) return "ignore";
  return "grant";
}

/** The status to record for a granted change: a plan change keeps the row's own status; a reactivation is active. */
export function statusFor(change: BillingChange, cur: { status: SubStatus } | null): SubStatus {
  if (!cur) return change.status;
  if (change.kind === "plan_changed") return cur.status;
  if (change.kind === "trial_started" && change.maybeReactivation) return "active";
  return change.status;
}

/**
 * The period end to store for a granted change (pure, tested):
 *  - a plan change keeps the current period (and its usage count), unless it switches monthly <-> annual: then the
 *    event's own next billing date (the billing period really changed);
 *  - else the event's own date;
 *  - else keep the current future period of the same plan and subscription (not a trial's end after the first payment);
 *  - else a documented estimate.
 */
export function grantPeriodEnd(change: BillingChange, plan: string, cur: { status: SubStatus; plan: string; periodEnd: Date | null; subscriptionId: string | null; interval?: BillingInterval } | null, now: Date): string | null {
  const intervalChanged = Boolean(change.interval && cur && change.interval !== (cur.interval ?? "month"));
  if (change.kind === "plan_changed" && cur?.periodEnd && !(intervalChanged && change.periodEnd)) return cur.periodEnd.toISOString();
  if (change.periodEnd) return change.periodEnd;
  const keep = cur?.periodEnd && cur.periodEnd.getTime() > now.getTime() && cur.plan === plan
    && !(cur.status === "trialing" && change.status === "active")
    && !(cur.subscriptionId && change.subscriptionId && cur.subscriptionId !== change.subscriptionId); // a new subscription gets its own period
  // An event without a product (a payment) says nothing about the interval: the row's own interval decides the estimate.
  return keep ? cur!.periodEnd!.toISOString() : periodEndFor({ ...change, periodEnd: null, interval: change.interval ?? cur?.interval ?? null }, now);
}

/**
 * The period start to store for a granted change (anchors annual monthly windows). Pure, tested:
 *  - the event's own previous_billing_date (UNVERIFIED field) when it has one;
 *  - else keep the stored start when it is the same subscription and interval and the new period still contains now
 *    (a re-sent or late event mid-year must not move the window key, which would orphan usage and top-ups);
 *  - else unknown (windows then derive it as period end minus 12 months).
 */
export function grantPeriodStart(change: BillingChange, cur: { periodStart: Date | null; subscriptionId: string | null; interval?: BillingInterval } | null, end: string | null, now: Date): string | null {
  if (change.periodStart) return change.periodStart;
  if (!cur?.periodStart || !end) return null;
  const sameSub = !change.subscriptionId || !cur.subscriptionId || change.subscriptionId === cur.subscriptionId;
  const sameInterval = (change.interval ?? cur.interval ?? "month") === (cur.interval ?? "month");
  const contains = cur.periodStart.getTime() <= now.getTime() && now.getTime() < Date.parse(end);
  return sameSub && sameInterval && contains ? cur.periodStart.toISOString() : null;
}

/**
 * Does the database have the annual-plan columns yet (migration 20261204080952)? Asked once per warm instance; a "no"
 * is re-asked after a minute so applying the migration takes effect without a deploy. Until then the store behaves
 * monthly and never writes the missing columns, so a deploy before the migration cannot fail every webhook.
 */
let intervalCols: { ok: boolean; at: number } | null = null;
async function hasIntervalColumns(sql: ReturnType<typeof db>, now = Date.now()): Promise<boolean> {
  if (intervalCols && (intervalCols.ok || now - intervalCols.at < 60_000)) return intervalCols.ok;
  const r = await sql<{ n: number }[]>`select count(*)::int as n from information_schema.columns where table_schema = 'public' and table_name = 'subscriptions' and column_name in ('billing_interval', 'period_start')`;
  intervalCols = { ok: r[0]?.n === 2, at: now };
  return intervalCols.ok;
}

/** May this top-up payment add minutes? Only to a PAID active plan whose period is still running, under the limit. Pure. */
export function topupRule(cur: { status: SubStatus; periodEnd: Date | null } | null, topupsThisPeriod: number, now: Date): "grant" | "ignore" {
  if (!cur || cur.status !== "active" || !cur.periodEnd || cur.periodEnd.getTime() <= now.getTime()) return "ignore";
  return topupsThisPeriod >= TOPUP_MAX_PER_WINDOW ? "ignore" : "grant";
}

/**
 * Minutes a refunded top-up keeps: its minutes are removed, but never so far that the period's allowance drops below
 * what was already used (time already taught is not taken back). A top-up for a period that is over keeps 0. Pure.
 */
export function minutesAfterTopupRefund(topup: { minutes: number; periodEnd: Date }, sub: Subscription | null, bonusThisPeriod: number, usedTurns: number): number {
  const windowEnd = sub?.windowEnd ?? sub?.periodEnd;
  if (!sub || !isPlanId(sub.plan) || !windowEnd || Date.parse(windowEnd) !== topup.periodEnd.getTime()) return 0;
  const total = capMinutes({ ...sub, bonusMinutes: bonusThisPeriod });
  const used = Number.isFinite(usedTurns) && usedTurns > 0 ? Math.floor(usedTurns) : 0;
  for (let remove = Math.max(0, topup.minutes); remove > 0; remove--) {
    if (turnsForMinutes(total - remove) >= used) return topup.minutes - remove;
  }
  return topup.minutes;
}

/** Can annual plans be sold yet? Only once the interval columns exist (otherwise the plan would be stored as monthly). Never throws. */
export async function annualReady(): Promise<boolean> {
  try { return await hasIntervalColumns(db()); } catch { return false; }
}

export const pgStore: BillingStore = {
  async lookup(email) {
    const sql = db();
    const key = email.toLowerCase();
    type Row = { plan: string; status: string; period_end: Date | null; last_grant: string | null; billing_interval?: string | null; period_start?: Date | null };
    const lastGrant = () => sql`(select e.status from public.billing_events e where e.email_norm = s.email_norm and e.applied and e.status in ('trialing', 'active') order by e.received_at desc limit 1)`;
    let r: Row | undefined;
    try {
      r = (await sql<Row[]>`select s.plan, s.status, s.period_end, s.billing_interval, s.period_start, ${lastGrant()} as last_grant from public.subscriptions s where s.email_norm = ${key}`)[0];
    } catch (e) {
      // 42703 = column missing (billing_interval migration not applied yet): monthly behaviour, never a locked gate.
      if ((e as { code?: unknown })?.code !== "42703") throw e;
      r = (await sql<Row[]>`select s.plan, s.status, s.period_end, ${lastGrant()} as last_grant from public.subscriptions s where s.email_norm = ${key}`)[0];
    }
    if (!r || !isPlanId(r.plan)) return { sub: null, usedTurns: 0 };
    const sub: Subscription = {
      plan: r.plan, status: r.status as SubStatus, periodEnd: r.period_end ? r.period_end.toISOString() : null,
      // A cancelled trial keeps the trial allowance: the last access-granting event we applied was a trial.
      ...(r.status === "canceled" && r.last_grant === "trialing" ? { wasTrial: true } : {}),
      ...(isInterval(r.billing_interval) ? { interval: r.billing_interval } : {}),
      ...(r.period_start ? { periodStart: r.period_start.toISOString() } : {}),
    };
    const w = allowanceWindow(sub, new Date());
    if (!w) return { sub, usedTurns: 0 };
    sub.windowEnd = w.end;
    // Usage and top-ups are keyed by the WINDOW end (= the period end for monthly plans, as before).
    const u = await sql<{ turns: number }[]>`select turns from public.billing_usage where email_norm = ${key} and period_end = ${w.end}`;
    try {
      const t = (await sql<{ bonus: number; n: number }[]>`select coalesce(sum(minutes), 0)::int as bonus, (count(*) filter (where credited and not refunded))::int as n
        from public.billing_topups where email_norm = ${key} and period_end = ${w.end}`)[0];
      if (t && (t.bonus > 0 || t.n > 0)) { sub.bonusMinutes = t.bonus; sub.topups = t.n; }
    } catch (e) {
      // A missing table (migration not applied yet) must not lock every family out: no bonus.
      if ((e as { code?: unknown })?.code !== "42P01") throw e;
    }
    return { sub, usedTurns: u[0]?.turns ?? 0 };
  },

  async apply(change, now) {
    const sql = db();
    let email = change.email;
    if (!email && change.kind === "topup_refunded") {
      if (!change.paymentId) return "ignored";
      const m = await sql<{ email_norm: string }[]>`select email_norm from public.billing_topups where payment_id = ${change.paymentId}`;
      if (m.length !== 1) return "ignored";
      email = m[0].email_norm;
    }
    if (!email) {
      // A stop that names only the provider's subscription id (e.g. a refund): find the one buyer it belongs to.
      if (!change.subscriptionId) return "ignored";
      const m = await sql<{ email_norm: string }[]>`select email_norm from public.subscriptions where provider_subscription_id = ${change.subscriptionId} limit 2`;
      if (m.length !== 1) return "ignored";
      email = m[0].email_norm;
    }
    change = { ...change, email };
    const withInterval = await hasIntervalColumns(sql);
    const country = change.country ?? null;
    const buyer = change.email!;
    const outcome = await sql.begin(async (tx) => {
      // Serialise this buyer (FOR UPDATE alone locks nothing when the row does not exist yet, e.g. two first events at once).
      await tx`select pg_advisory_xact_lock(hashtext(${change.email}))`;
      type CurRow = { status: string; plan: string; period_end: Date | null; last_event_at: Date | null; sub_id: string | null; billing_interval?: string; period_start?: Date | null };
      const cur = (withInterval
        ? await tx<CurRow[]>`select status, plan, period_end, last_event_at, provider_subscription_id as sub_id, billing_interval, period_start from public.subscriptions where email_norm = ${change.email} for update`
        : await tx<CurRow[]>`select status, plan, period_end, last_event_at, provider_subscription_id as sub_id from public.subscriptions where email_norm = ${change.email} for update`)[0] ?? null;
      const prev = cur ? (cur.status as SubStatus) : null;
      const curInterval: BillingInterval = cur && isInterval(cur.billing_interval) ? cur.billing_interval : "month";
      // The current allowance window (top-ups attach to it).
      const curWindow = cur ? allowanceWindow({ status: prev!, periodEnd: cur.period_end ? cur.period_end.toISOString() : null, periodStart: cur.period_start ? cur.period_start.toISOString() : null, interval: curInterval }, now) : null;
      const windowEnd = curWindow ? new Date(curWindow.end) : null;
      if (change.kind === "topup" || change.kind === "topup_refunded" || change.kind === "topup_refused") {
        // Top-ups never change the plan or status: recorded with status NULL (the /admin plan counts ignore them).
        let verdict: "grant" | "ignore" = "ignore";
        let refundRow: { minutes: number; period_end: Date; refunded: boolean } | null = null;
        let tag = "";
        const isBuy = change.kind === "topup" || change.kind === "topup_refused";
        if (isBuy && change.paymentId && (await tx`select 1 from public.billing_topups where payment_id = ${change.paymentId}`).length > 0) {
          // Same payment delivered again under a new webhook id: recorded, not applied, and tagged so /admin does not
          // list it as "paid, not credited".
          tag = ":duplicate";
        } else if (change.kind === "topup") {
          const n = windowEnd ? (await tx<{ n: number }[]>`select count(*)::int as n from public.billing_topups where email_norm = ${change.email} and period_end = ${windowEnd} and credited and not refunded`)[0].n : 0;
          verdict = change.paymentId && (change.topupMinutes === 300 || change.topupMinutes === 600) ? topupRule(cur ? { status: prev!, periodEnd: windowEnd } : null, n, now) : "ignore";
        } else if (change.kind === "topup_refunded") {
          refundRow = (await tx<{ minutes: number; period_end: Date; refunded: boolean }[]>`select minutes, period_end, refunded from public.billing_topups where payment_id = ${change.paymentId ?? ""} and email_norm = ${change.email} for update`)[0] ?? null;
          verdict = refundRow && !refundRow.refunded ? "grant" : "ignore";
        }
        const ins = await tx`insert into public.billing_events (event_id, type, email_norm, status, prev_status, applied) values (${change.eventId}, ${change.type + tag}, ${change.email}, ${null}, ${prev}, ${verdict !== "ignore"}) on conflict (event_id) do nothing returning event_id`;
        if (ins.length === 0 || tag) return "duplicate" as const;
        if (verdict === "ignore") {
          // Money taken for a pack we did not credit (no active paid plan, limit reached, or refused by the mapper):
          // kept as credited = false, 0 minutes, so /admin lists it for a refund and a later refund can be matched.
          if (isBuy && change.paymentId && (change.topupMinutes === 300 || change.topupMinutes === 600)) {
            await tx`insert into public.billing_topups (payment_id, email_norm, period_end, minutes, bought_minutes, credited) values (${change.paymentId}, ${change.email}, ${now}, 0, ${change.topupMinutes}, false) on conflict (payment_id) do nothing`;
          }
          return "ignored" as const;
        }
        if (change.kind === "topup") {
          const added = await tx`insert into public.billing_topups (payment_id, email_norm, period_end, minutes, bought_minutes) values (${change.paymentId!}, ${change.email}, ${windowEnd!}, ${change.topupMinutes!}, ${change.topupMinutes!}) on conflict (payment_id) do nothing returning payment_id`;
          return added.length ? "applied" as const : "duplicate" as const;
        }
        const sub: Subscription | null = cur && isPlanId(cur.plan) ? { plan: cur.plan as PlanId, status: prev!, periodEnd: cur.period_end ? cur.period_end.toISOString() : null, interval: curInterval, ...(curWindow ? { windowEnd: curWindow.end } : {}) } : null;
        const per = (await tx<{ bonus: number; turns: number }[]>`select (select coalesce(sum(minutes), 0)::int from public.billing_topups where email_norm = ${change.email} and period_end = ${refundRow!.period_end}) as bonus,
          coalesce((select turns from public.billing_usage where email_norm = ${change.email} and period_end = ${refundRow!.period_end}), 0)::int as turns`)[0];
        const keep = minutesAfterTopupRefund({ minutes: refundRow!.minutes, periodEnd: refundRow!.period_end }, sub, per.bonus, per.turns);
        await tx`update public.billing_topups set minutes = ${keep}, refunded = true where payment_id = ${change.paymentId!}`;
        return "applied" as const;
      }
      const verdict = ruleFor(change, cur ? { status: prev!, lastEventAt: cur.last_event_at, subscriptionId: cur.sub_id } : null, now);
      if (verdict !== "ignore") change = { ...change, status: statusFor(change, cur ? { status: prev! } : null) };
      // The event row is both the idempotency key and the history /admin counts from (what happened, what it was before, did it change anything).
      const ins = await tx`insert into public.billing_events (event_id, type, email_norm, status, prev_status, applied) values (${change.eventId}, ${change.type}, ${change.email}, ${change.status}, ${prev}, ${verdict !== "ignore"}) on conflict (event_id) do nothing returning event_id`;
      if (ins.length === 0) return "duplicate" as const;
      if (verdict === "ignore") return "ignored" as const;
      const at = change.eventAt ?? now.toISOString();
      if (verdict === "stop") {
        // A stop keeps the period it already had (the usage count is keyed by it).
        await tx`update public.subscriptions set status = ${change.status}, last_event_at = ${at}, updated_at = now() where email_norm = ${change.email}`;
        return "applied" as const;
      }
      // A payment carries no product: it keeps the plan we hold (ruleFor only grants it on an existing row).
      const plan = change.plan ?? (cur && isPlanId(cur.plan) ? cur.plan : null);
      if (!plan) return "ignored" as const;
      const end = grantPeriodEnd(change, plan, cur ? { status: prev!, plan: cur.plan, periodEnd: cur.period_end, subscriptionId: cur.sub_id, interval: curInterval } : null, now);
      const interval: BillingInterval = change.interval ?? curInterval;
      const periodStart = grantPeriodStart(change, cur ? { periodStart: cur.period_start ?? null, subscriptionId: cur.sub_id, interval: curInterval } : null, end, now);
      if (!withInterval) {
        // Migration not applied yet: monthly behaviour, the interval and start are simply not stored.
        await tx`insert into public.subscriptions (email_norm, plan, status, period_end, provider_customer_id, provider_subscription_id, last_event_at)
          values (${change.email}, ${plan}, ${change.status}, ${end}, ${change.customerId}, ${change.subscriptionId}, ${at})
          on conflict (email_norm) do update set plan = excluded.plan, status = excluded.status, period_end = excluded.period_end, last_event_at = excluded.last_event_at,
            provider_customer_id = coalesce(excluded.provider_customer_id, public.subscriptions.provider_customer_id),
            provider_subscription_id = coalesce(excluded.provider_subscription_id, public.subscriptions.provider_subscription_id),
            updated_at = now()`;
        return "applied" as const;
      }
      // provider_customer_id / provider_subscription_id hold the Dodo customer id and subscription id.
      await tx`insert into public.subscriptions (email_norm, plan, status, period_end, provider_customer_id, provider_subscription_id, last_event_at, billing_interval, period_start)
        values (${change.email}, ${plan}, ${change.status}, ${end}, ${change.customerId}, ${change.subscriptionId}, ${at}, ${interval}, ${periodStart})
        on conflict (email_norm) do update set plan = excluded.plan, status = excluded.status, period_end = excluded.period_end, last_event_at = excluded.last_event_at,
          billing_interval = excluded.billing_interval, period_start = excluded.period_start,
          provider_customer_id = coalesce(excluded.provider_customer_id, public.subscriptions.provider_customer_id),
          provider_subscription_id = coalesce(excluded.provider_subscription_id, public.subscriptions.provider_subscription_id),
          updated_at = now()`;
      return "applied" as const;
    });
    // The buyer's billing country (for /admin "Buyers by country"). Its own small statement AFTER the plan change is
    // committed, so a missing column (migration not applied yet) or any error here can never undo or fail the plan
    // change: Dodo sends the country again on the next event. Latest value wins; a stop that matched no row writes nothing.
    if (country && outcome === "applied") {
      try { await sql`update public.subscriptions set country = ${country} where email_norm = ${buyer} and country is distinct from ${country}`; }
      catch (e) { console.error(`billing country not saved: ${String((e as { code?: unknown })?.code ?? "error")}`); }
    }
    return outcome;
  },

  async subscriptionId(email) {
    const sql = db();
    const r = await sql<{ id: string | null }[]>`select provider_subscription_id as id from public.subscriptions where email_norm = ${email.toLowerCase()}`;
    return r[0]?.id ?? null;
  },
  async customerId(email) {
    const sql = db();
    const r = await sql<{ id: string | null }[]>`select provider_customer_id as id from public.subscriptions where email_norm = ${email.toLowerCase()}`;
    return r[0]?.id ?? null;
  },

  async addTurn(email, periodEnd) {
    const sql = db();
    await sql`insert into public.billing_usage (email_norm, period_end, turns) values (${email.toLowerCase()}, ${periodEnd}, 1)
      on conflict (email_norm, period_end) do update set turns = public.billing_usage.turns + 1`;
  },
};
