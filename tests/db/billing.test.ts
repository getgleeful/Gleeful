/**
 * Billing tables: the real migrations on real Postgres (PGlite). `npm run mutate` also runs this file against
 * deliberately weakened copies of 20261123120000_billing.sql; every weakening must turn it red.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const MIGRATIONS = process.env.MIGRATIONS_DIR || path.join(ROOT, "supabase/migrations");
const A = "00000000-0000-4000-8000-0000000000d1";
let db: PGlite;
type Who = "anon" | "authenticated" | "service_role" | "billing_writer";

async function as<T = Record<string, unknown>>(role: Who, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [A]);
    await tx.query(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
async function refused(p: Promise<unknown>, re?: RegExp) {
  let err: unknown = null;
  try { await p; } catch (e) { err = e; }
  expect(err, "expected the database to refuse").not.toBeNull();
  if (re) expect(String((err as Error).message)).toMatch(re);
}
const SUB = `insert into public.subscriptions (email_norm, plan, status, period_end) values ($1, $2, $3, now() + interval '7 days')`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(fs.readFileSync(path.join(ROOT, "tests/db/supabase-stub.sql"), "utf8"));
  for (const f of fs.readdirSync(MIGRATIONS).filter((x) => x.endsWith(".sql")).sort()) await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), "utf8"));
  await db.query(`insert into auth.users (id, email) values ($1, 'a@c.test')`, [A]);
}, 60_000);

const TABLES = ["subscriptions", "billing_events", "billing_usage", "feedback", "billing_topups"];

describe("billing: the browser roles get nothing", () => {
  for (const role of ["anon", "authenticated"] as const) {
    for (const t of TABLES) {
      it(`${role} cannot read ${t}`, async () => { await refused(as(role, `select * from public.${t}`), /permission denied/); });
    }
    it(`${role} cannot grant themselves a plan`, async () => { await refused(as(role, SUB, ["a@c.test", "family", "active"]), /permission denied/); });
    it(`${role} cannot reset their usage`, async () => {
      await refused(as(role, `update public.billing_usage set turns = 0`), /permission denied/);
      await refused(as(role, `delete from public.billing_usage`), /permission denied/);
    });
  }
  it("RLS is on for every billing table", async () => {
    const r = await db.query<{ relname: string; relrowsecurity: boolean }>(`select relname, relrowsecurity from pg_class where relname = any($1::text[]) and relkind = 'r'`, [TABLES]);
    expect(r.rows.length).toBe(TABLES.length);
    for (const row of r.rows) expect(row.relrowsecurity, row.relname).toBe(true);
  });
  it("no SECURITY DEFINER function exists in public", async () => {
    const r = await db.query<{ n: number }>(`select count(*)::int as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.prosecdef`);
    expect(r.rows[0].n).toBe(0);
  });
});

describe("billing: billing_writer can do exactly its job", () => {
  it("adds and reads a subscription, changes its status, never deletes it", async () => {
    await as("billing_writer", SUB, ["fam@c.test", "family", "trialing"]);
    expect((await as("billing_writer", `select * from public.subscriptions where email_norm = 'fam@c.test'`)).length).toBe(1);
    await as("billing_writer", `update public.subscriptions set status = 'active', plan = 'solo', last_event_at = now() where email_norm = 'fam@c.test'`);
    expect((await as<{ status: string }>("billing_writer", `select status from public.subscriptions where email_norm = 'fam@c.test'`))[0].status).toBe("active");
    await refused(as("billing_writer", `delete from public.subscriptions`), /permission denied/);
  });
  it("cannot re-key a subscription to another e-mail", async () => {
    await refused(as("billing_writer", `update public.subscriptions set email_norm = 'other@c.test' where email_norm = 'fam@c.test'`), /permission denied/);
  });
  it("records a webhook event once; a replay of the same id is refused by the key", async () => {
    await as("billing_writer", `insert into public.billing_events (event_id, type, email_norm) values ('evt_1', 'subscription.created', 'fam@c.test')`);
    await refused(as("billing_writer", `insert into public.billing_events (event_id, type, email_norm) values ('evt_1', 'subscription.created', 'fam@c.test')`), /duplicate key/);
    await refused(as("billing_writer", `update public.billing_events set type = 'x'`), /permission denied/);
    await refused(as("billing_writer", `delete from public.billing_events`), /permission denied/);
  });
  it("counts usage up, never down by hand or past a negative", async () => {
    const q = `insert into public.billing_usage (email_norm, period_end, turns) values ('fam@c.test', '2026-12-01T00:00:00Z', 1) on conflict (email_norm, period_end) do update set turns = public.billing_usage.turns + 1`;
    await as("billing_writer", q);
    await as("billing_writer", q);
    expect((await as<{ turns: number }>("billing_writer", `select turns from public.billing_usage where email_norm = 'fam@c.test'`))[0].turns).toBe(2);
    await refused(as("billing_writer", `update public.billing_usage set turns = -5`), /check constraint/);
    await refused(as("billing_writer", `update public.billing_usage set period_end = now()`), /permission denied/);
    await refused(as("billing_writer", `delete from public.billing_usage`), /permission denied/);
  });
  it("runs the Dodo store statements: upsert with provider ids, lookup by subscription id, subscription id for ordering", async () => {
    // The columns keep their original names; they hold the Dodo customer and subscription ids (src/lib/billing/store.ts).
    const up = `insert into public.subscriptions (email_norm, plan, status, period_end, provider_customer_id, provider_subscription_id, last_event_at)
      values ($1, 'solo', 'trialing', now() + interval '7 days', $2, $3, now())
      on conflict (email_norm) do update set plan = excluded.plan, status = excluded.status, period_end = excluded.period_end, last_event_at = excluded.last_event_at,
        provider_customer_id = coalesce(excluded.provider_customer_id, public.subscriptions.provider_customer_id),
        provider_subscription_id = coalesce(excluded.provider_subscription_id, public.subscriptions.provider_subscription_id), updated_at = now()`;
    await as("billing_writer", up, ["dodo@c.test", "cus_0NtKxiqZ40CeCJV26kR0U", "sub_0NtKxiqZ40CeCJV26kR0U"]);
    await as("billing_writer", up, ["dodo@c.test", null, null]);
    expect(await as("billing_writer", `select email_norm from public.subscriptions where provider_subscription_id = $1 limit 2`, ["sub_0NtKxiqZ40CeCJV26kR0U"])).toEqual([{ email_norm: "dodo@c.test" }]);
    expect(await as("billing_writer", `select provider_customer_id as id from public.subscriptions where email_norm = $1`, ["dodo@c.test"])).toEqual([{ id: "cus_0NtKxiqZ40CeCJV26kR0U" }]);
    expect(await as("billing_writer", `select status, provider_subscription_id as sub_id from public.subscriptions where email_norm = $1 for update`, ["dodo@c.test"])).toEqual([{ status: "trialing", sub_id: "sub_0NtKxiqZ40CeCJV26kR0U" }]);
  });
  it("lookup: a cancelled trial is recognised from the last applied grant (keeps the trial cap)", async () => {
    await as("billing_writer", SUB, ["ct@c.test", "solo", "canceled"]);
    await as("billing_writer", `insert into public.billing_events (event_id, type, email_norm, status, prev_status, applied, received_at) values ('ct1', 'subscription.active', 'ct@c.test', 'trialing', null, true, now() - interval '2 days'), ('ct2', 'subscription.cancelled', 'ct@c.test', 'canceled', 'trialing', true, now() - interval '1 day'), ('ct3', 'payment.succeeded', 'ct@c.test', 'active', 'canceled', false, now())`);
    const q = `select s.plan, s.status, s.period_end, u.turns,
        (select e.status from public.billing_events e where e.email_norm = s.email_norm and e.applied and e.status in ('trialing', 'active')
          order by e.received_at desc limit 1) as last_grant
      from public.subscriptions s
      left join public.billing_usage u on u.email_norm = s.email_norm and u.period_end = s.period_end
      where s.email_norm = $1`;
    expect((await as<{ last_grant: string }>("billing_writer", q, ["ct@c.test"]))[0].last_grant).toBe("trialing");
  });
  it("N6: the lookup has its partial index on billing_events (email_norm, received_at desc) where applied", async () => {
    const ix = (await db.query<{ indexdef: string }>(`select indexdef from pg_indexes where schemaname = 'public' and indexname = 'billing_events_email_applied_idx'`)).rows;
    expect(ix).toHaveLength(1);
    expect(ix[0].indexdef).toMatch(/\(email_norm, received_at DESC\) WHERE applied/);
    // the index changes no access: browser roles still read nothing
    await refused(as("anon", `select * from public.billing_events`), /permission denied/);
  });
  it("sees nothing else in the database", async () => {
    for (const t of ["public.learners", "public.parental_consents", "public.lesson_sessions", "public.attempts", "public.brain_usage", "auth.users"]) {
      await refused(as("billing_writer", `select * from ${t}`), /permission denied/);
    }
  });
});

describe("billing: bad data never lands", () => {
  it("rejects unknown plans and statuses, upper-case or malformed e-mails", async () => {
    await refused(as("billing_writer", SUB, ["x1@c.test", "platinum", "active"]), /check constraint/);
    await refused(as("billing_writer", SUB, ["x2@c.test", "solo", "free_forever"]), /check constraint/);
    await refused(as("billing_writer", SUB, ["X3@C.TEST", "solo", "active"]), /check constraint/);
    await refused(as("billing_writer", SUB, ["not-an-email", "solo", "active"]), /check constraint/);
    await refused(as("billing_writer", SUB, [`${"a".repeat(260)}@c.test`, "solo", "active"]), /check constraint/);
  });
  it("rejects an oversized event id", async () => {
    await refused(as("billing_writer", `insert into public.billing_events (event_id, type, email_norm) values ($1, 't', 'a@c.test')`, ["e".repeat(81)]), /check constraint/);
  });
});

describe("billing events carry what /admin counts", () => {
  const ev = (id: string, status: string | null, prev: string | null, applied = true) =>
    as("billing_writer", `insert into public.billing_events (event_id, type, email_norm, status, prev_status, applied) values ($1, 't', 'fam@c.test', $2, $3, $4)`, [id, status, prev, applied]);
  it("records status, previous status and whether it changed anything", async () => {
    await ev("evt_s1", "trialing", null);
    await ev("evt_s2", "canceled", "trialing", false);
    const r = await as<{ status: string; prev_status: string | null; applied: boolean }>("billing_writer", `select status, prev_status, applied from public.billing_events where event_id = 'evt_s2'`);
    expect(r[0]).toEqual({ status: "canceled", prev_status: "trialing", applied: false });
  });
  it("refuses a status we do not use", async () => {
    await refused(ev("evt_s3", "lifetime", null), /check constraint/);
    await refused(ev("evt_s4", "active", "vip"), /check constraint/);
  });
  it("the browser roles still cannot read them", async () => {
    await refused(as("anon", `select status from public.billing_events`), /permission denied/);
    await refused(as("authenticated", `select status from public.billing_events`), /permission denied/);
  });
});

describe("feedback inbox", () => {
  const add = (msg: string, email: string | null = null, page: string | null = null) =>
    as("billing_writer", `insert into public.feedback (message, contact_email, page) values ($1, $2, $3)`, [msg, email, page]);
  it("billing_writer adds and reads, never edits or deletes", async () => {
    await add("The Mars lesson froze.", "mum@c.test", "/feedback");
    expect((await as("billing_writer", `select * from public.feedback`)).length).toBeGreaterThanOrEqual(1);
    await refused(as("billing_writer", `update public.feedback set message = 'x'`), /permission denied/);
    await refused(as("billing_writer", `delete from public.feedback`), /permission denied/);
  });
  it("refuses an e-mail that a mail client would split into two recipients", async () => {
    await refused(add("hi", "x,y@b.co"), /check constraint/);
  });
  it("nobody in the browser can read, write or delete anyone's message", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await refused(as(role, `select * from public.feedback`), /permission denied/);
      await refused(as(role, `insert into public.feedback (message) values ('hi')`), /permission denied/);
      await refused(as(role, `delete from public.feedback`), /permission denied/);
    }
  });
  it("rejects empty, oversized, badly-formed e-mail and odd page values", async () => {
    await refused(add("   "), /check constraint/);
    await refused(add("x".repeat(2001)), /check constraint/);
    await refused(add("hi", "not-an-email"), /check constraint/);
    await refused(add("hi", null, "https://evil.example"), /check constraint/);
    await refused(add("hi", null, "/UPPER"), /check constraint/);
    await add("x".repeat(2000));
  });
});

describe("billing_topups (top-ups: 5 extra hours in the current period)", () => {
  const ADD = `insert into public.billing_topups (payment_id, email_norm, period_end, minutes, bought_minutes) values ($1, $2, $3, 300, 300) on conflict (payment_id) do nothing returning payment_id`;
  const P1 = "2026-12-31T00:00:00Z";
  const BONUS = `select coalesce(sum(minutes), 0)::int as bonus, (count(*) filter (where not refunded))::int as n from public.billing_topups where email_norm = $1 and period_end = $2`;
  it("RLS on, and the browser roles cannot read, add or change a top-up", async () => {
    expect((await db.query<{ r: boolean }>(`select relrowsecurity as r from pg_class where oid = 'public.billing_topups'::regclass`)).rows[0].r).toBe(true);
    for (const role of ["anon", "authenticated"] as const) {
      await refused(as(role, `select * from public.billing_topups`), /permission denied/);
      await refused(as(role, ADD, ["pay_x", "a@c.test", P1]), /permission denied/);
    }
  });
  it("billing_writer adds once per payment id; the lookup sums this period only (rollover drops the bonus)", async () => {
    expect(await as("billing_writer", ADD, ["pay_1", "tu@c.test", P1])).toHaveLength(1);
    expect(await as("billing_writer", ADD, ["pay_1", "tu@c.test", P1])).toHaveLength(0); // replay
    await as("billing_writer", ADD, ["pay_2", "tu@c.test", P1]);
    expect((await as<{ bonus: number; n: number }>("billing_writer", BONUS, ["tu@c.test", P1]))[0]).toEqual({ bonus: 600, n: 2 });
    expect((await as<{ bonus: number; n: number }>("billing_writer", BONUS, ["tu@c.test", "2027-01-31T00:00:00Z"]))[0]).toEqual({ bonus: 0, n: 0 });
  });
  it("the provider id columns are provider-neutral, still writer-updatable, and the old names are gone", async () => {
    const cols = await as<{ column_name: string }>("billing_writer", `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'subscriptions' and column_name ~ '(freemius|provider_)' order by 1`);
    expect(cols.map((c) => c.column_name)).toEqual(["provider_customer_id", "provider_subscription_id"]);
    await as("billing_writer", `update public.subscriptions set provider_customer_id = provider_customer_id where false`);
    await refused(as("billing_writer", `select freemius_user_id from public.subscriptions`), /does not exist|permission denied/);
    expect(await as("anon", `select 1 from information_schema.column_privileges where table_name = 'subscriptions' and grantee = 'anon' limit 1`)).toEqual([]);
  });
  it("a refund lowers minutes and marks it refunded; it cannot move, re-key or delete a top-up", async () => {
    await as("billing_writer", `update public.billing_topups set minutes = 120, refunded = true where payment_id = 'pay_2'`);
    expect((await as<{ bonus: number; n: number }>("billing_writer", BONUS, ["tu@c.test", P1]))[0]).toEqual({ bonus: 420, n: 1 });
    await refused(as("billing_writer", `update public.billing_topups set period_end = now() where payment_id = 'pay_1'`), /permission denied/);
    await refused(as("billing_writer", `update public.billing_topups set email_norm = 'x@c.test' where payment_id = 'pay_1'`), /permission denied/);
    await refused(as("billing_writer", `delete from public.billing_topups`), /permission denied/);
  });
  it("bad data never lands: more than the pack or negative minutes, a pack that is not 5 or 10 hours, odd payment ids, upper-case e-mail", async () => {
    await refused(as("billing_writer", `update public.billing_topups set minutes = 301 where payment_id = 'pay_1'`), /check constraint/);
    await refused(as("billing_writer", `insert into public.billing_topups (payment_id, email_norm, period_end, minutes, bought_minutes) values ('pay_9', 'tu@c.test', now(), 450, 450)`), /check constraint/);
    await as("billing_writer", `insert into public.billing_topups (payment_id, email_norm, period_end, minutes, bought_minutes) values ('pay_10', 'tu10@c.test', now(), 600, 600)`);
    await refused(as("billing_writer", `update public.billing_topups set bought_minutes = 600 where payment_id = 'pay_1'`), /permission denied/);
    await refused(as("billing_writer", `update public.billing_topups set minutes = -1 where payment_id = 'pay_1'`), /check constraint/);
    await refused(as("billing_writer", ADD, ["pay x;--", "tu@c.test", P1]), /check constraint/);
    await refused(as("billing_writer", ADD, ["pay_3", "TU@c.test", P1]), /check constraint/);
  });
  it("paid but not credited: credited = false keeps 0 minutes, counts for nothing, and a refund marks it done", async () => {
    await as("billing_writer", `insert into public.billing_topups (payment_id, email_norm, period_end, minutes, bought_minutes, credited) values ('pay_nc', 'nc@c.test', now(), 0, 300, false) on conflict (payment_id) do nothing`);
    await refused(as("billing_writer", `insert into public.billing_topups (payment_id, email_norm, period_end, minutes, bought_minutes, credited) values ('pay_nc2', 'nc@c.test', now(), 300, 300, false)`), /check constraint/);
    await refused(as("billing_writer", `update public.billing_topups set credited = true where payment_id = 'pay_nc'`), /permission denied/);
    await as("billing_writer", `update public.billing_topups set minutes = 0, refunded = true where payment_id = 'pay_nc'`);
    expect(await as("billing_writer", `select created_at is not null as at, email_norm, refunded from public.billing_topups where not credited order by created_at desc limit 20`)).toEqual([{ at: true, email_norm: "nc@c.test", refunded: true }]);
    expect((await as<{ n: number }>("billing_writer", `select (count(*) filter (where credited and not refunded))::int as n from public.billing_topups where email_norm = 'nc@c.test'`))[0].n).toBe(0);
  });
  it("the refund statements the store runs work as billing_writer", async () => {
    const r = await as("billing_writer", `select minutes, period_end, refunded from public.billing_topups where payment_id = $1 and email_norm = $2 for update`, ["pay_1", "tu@c.test"]);
    expect(r).toHaveLength(1);
    await as("billing_writer", `select (select coalesce(sum(minutes), 0)::int from public.billing_topups where email_norm = $1 and period_end = $2) as bonus, coalesce((select turns from public.billing_usage where email_norm = $1 and period_end = $2), 0)::int as turns`, ["tu@c.test", P1]);
    await as("billing_writer", `select email_norm from public.billing_topups where payment_id = $1`, ["pay_1"]);
  });
});

describe("billing country on subscriptions (country only)", () => {
  it("unknown by default; billing_writer can set a 2-letter code and nothing else; browsers get nothing", async () => {
    await as("billing_writer", SUB, ["ctry@c.test", "solo", "trialing"]);
    expect((await as<{ country: string | null }>("billing_writer", `select country from public.subscriptions where email_norm = 'ctry@c.test'`))[0].country).toBeNull();
    // The store's own statement, as the store's role.
    await as("billing_writer", `update public.subscriptions set country = $1 where email_norm = $2 and country is distinct from $1`, ["PH", "ctry@c.test"]);
    expect((await as<{ country: string }>("billing_writer", `select country from public.subscriptions where email_norm = 'ctry@c.test'`))[0].country).toBe("PH");
    for (const bad of ["ph", "PHL", "P", "P1", "", "Philippines"]) await refused(as("billing_writer", `update public.subscriptions set country = $1 where email_norm = 'ctry@c.test'`, [bad]), /check constraint/);
    await as("billing_writer", `update public.subscriptions set country = null where email_norm = 'ctry@c.test'`);
    for (const role of ["anon", "authenticated"] as const) {
      await refused(as(role, `select country from public.subscriptions`), /permission denied/);
      await refused(as(role, `update public.subscriptions set country = 'US'`), /permission denied/);
    }
  });
  it("the grant is for this one column: the writer still cannot re-key a row, and the /admin count runs as the writer", async () => {
    await refused(as("billing_writer", `update public.subscriptions set email_norm = 'x@c.test' where email_norm = 'ctry@c.test'`), /permission denied/);
    expect(await as("anon", `select 1 from information_schema.column_privileges where table_name = 'subscriptions' and column_name = 'country' and grantee in ('anon', 'authenticated') limit 1`)).toEqual([]);
    await as("billing_writer", `select country, count(*)::int as buyers, (count(*) filter (where status in ('trialing', 'active') and period_end > now()))::int as active from public.subscriptions group by country order by buyers desc, country nulls last limit 60`);
  });
});

describe("annual plans: billing_interval and period_start on subscriptions", () => {
  it("existing rows are monthly by default; billing_writer can set the interval and start; nothing else may", async () => {
    await as("billing_writer", SUB, ["yr@c.test", "family", "active"]);
    expect((await as<{ billing_interval: string; period_start: string | null }>("billing_writer", `select billing_interval, period_start from public.subscriptions where email_norm = 'yr@c.test'`))[0]).toEqual({ billing_interval: "month", period_start: null });
    await as("billing_writer", `update public.subscriptions set billing_interval = 'year', period_start = now() where email_norm = 'yr@c.test'`);
    await refused(as("billing_writer", `update public.subscriptions set billing_interval = 'week' where email_norm = 'yr@c.test'`), /check constraint/);
    for (const role of ["anon", "authenticated"] as const) await refused(as(role, `select billing_interval from public.subscriptions`), /permission denied/);
  });
  it("the store's statements run as billing_writer: lookup row, usage per window, upsert with interval and start", async () => {
    await as("billing_writer", `select s.plan, s.status, s.period_end, s.billing_interval, s.period_start, (select e.status from public.billing_events e where e.email_norm = s.email_norm and e.applied and e.status in ('trialing', 'active') order by e.received_at desc limit 1) as last_grant from public.subscriptions s where s.email_norm = $1`, ["yr@c.test"]);
    await as("billing_writer", `select turns from public.billing_usage where email_norm = $1 and period_end = $2`, ["yr@c.test", "2027-01-15T00:00:00Z"]);
    await as("billing_writer", `select status, plan, period_end, last_event_at, provider_subscription_id as sub_id, billing_interval, period_start from public.subscriptions where email_norm = $1 for update`, ["yr@c.test"]);
    await as("billing_writer", `insert into public.subscriptions (email_norm, plan, status, period_end, provider_customer_id, provider_subscription_id, last_event_at, billing_interval, period_start)
      values ($1, 'solo', 'active', now() + interval '1 year', null, null, now(), 'year', now())
      on conflict (email_norm) do update set plan = excluded.plan, status = excluded.status, period_end = excluded.period_end, last_event_at = excluded.last_event_at,
        billing_interval = excluded.billing_interval, period_start = excluded.period_start,
        provider_customer_id = coalesce(excluded.provider_customer_id, public.subscriptions.provider_customer_id),
        provider_subscription_id = coalesce(excluded.provider_subscription_id, public.subscriptions.provider_subscription_id), updated_at = now()`, ["yr@c.test"]);
    expect((await as<{ billing_interval: string }>("billing_writer", `select billing_interval from public.subscriptions where email_norm = 'yr@c.test'`))[0].billing_interval).toBe("year");
  });
});
