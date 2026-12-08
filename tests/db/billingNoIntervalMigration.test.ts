/**
 * M6: a deploy BEFORE 20261204080952_billing_interval.sql is applied. The store asks information_schema whether the
 * columns exist and, when they do not, reads and writes the monthly statements below (src/lib/billing/store.ts).
 * Run here on real Postgres (PGlite) with every migration EXCEPT that one, as billing_writer.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const MIGRATIONS = process.env.MIGRATIONS_DIR || path.join(ROOT, "supabase/migrations");
let db: PGlite;
const asWriter = (sql: string, params: unknown[] = []) => db.transaction(async (tx) => { await tx.query("set local role billing_writer"); return (await tx.query(sql, params)).rows; });

beforeAll(async () => {
  db = new PGlite();
  await db.exec(fs.readFileSync(path.join(ROOT, "tests/db/supabase-stub.sql"), "utf8"));
  for (const f of fs.readdirSync(MIGRATIONS).filter((x) => x.endsWith(".sql") && !x.includes("billing_interval")).sort()) await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), "utf8"));
}, 60_000);

describe("annual-plan columns missing: the store falls back to monthly and never fails a webhook", () => {
  it("the column check says no", async () => {
    const r = await asWriter(`select count(*)::int as n from information_schema.columns where table_schema = 'public' and table_name = 'subscriptions' and column_name in ('billing_interval', 'period_start')`);
    expect(r).toEqual([{ n: 0 }]);
  });
  it("the fallback row lock and upsert work", async () => {
    await asWriter(`select status, plan, period_end, last_event_at, provider_subscription_id as sub_id from public.subscriptions where email_norm = $1 for update`, ["m6@c.test"]);
    await asWriter(`insert into public.subscriptions (email_norm, plan, status, period_end, provider_customer_id, provider_subscription_id, last_event_at)
      values ($1, 'solo', 'active', now() + interval '30 days', 'cus_1', 'sub_1', now())
      on conflict (email_norm) do update set plan = excluded.plan, status = excluded.status, period_end = excluded.period_end, last_event_at = excluded.last_event_at,
        provider_customer_id = coalesce(excluded.provider_customer_id, public.subscriptions.provider_customer_id),
        provider_subscription_id = coalesce(excluded.provider_subscription_id, public.subscriptions.provider_subscription_id), updated_at = now()`, ["m6@c.test"]);
    expect(await asWriter(`select plan, status from public.subscriptions where email_norm = 'm6@c.test'`)).toEqual([{ plan: "solo", status: "active" }]);
  });
  it("the full statements fail with 42703 there (so the check is what keeps webhooks working)", async () => {
    let code: unknown = null;
    try { await asWriter(`select billing_interval from public.subscriptions`); } catch (e) { code = (e as { code?: unknown }).code; }
    expect(code).toBe("42703");
  });
  it("with the migration applied, the check says yes", async () => {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, fs.readdirSync(MIGRATIONS).find((x) => x.includes("billing_interval"))!), "utf8"));
    expect(await asWriter(`select count(*)::int as n from information_schema.columns where table_schema = 'public' and table_name = 'subscriptions' and column_name in ('billing_interval', 'period_start')`)).toEqual([{ n: 2 }]);
  });
});
