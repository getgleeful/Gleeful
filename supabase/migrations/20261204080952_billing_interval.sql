-- =============================================================================
-- Gleeful: annual plans (4 Dec 2026)
-- =============================================================================
-- WHY
--   Solo and Family can now be billed monthly or yearly (plan id stays solo/family). The allowance still resets
--   MONTHLY: annual plans use monthly windows anchored to the start of the yearly period (src/lib/billing/plans.ts,
--   allowanceWindow). Usage and top-ups stay keyed by (email_norm, period_end) in their tables; for an annual plan
--   that key is the end of the current monthly WINDOW, for a monthly plan it is the period end, as before.
-- WHAT CHANGES
--   subscriptions gains billing_interval ('month' default, so every existing row keeps its meaning) and period_start
--   (when Dodo says; null = derived as period_end minus 12 months). billing_writer may update these two columns.
--   Nothing changes for the browser roles (they still have no access at all). No SECURITY DEFINER, no trigger.
-- The app tolerates this migration missing when READING (monthly behaviour), but webhooks write the columns:
-- apply it before deploying the annual-plan code. NOT applied live by the builder.
-- =============================================================================

alter table public.subscriptions
  add column billing_interval text not null default 'month' check (billing_interval in ('month', 'year')),
  add column period_start timestamptz;
comment on column public.subscriptions.billing_interval is 'Billing interval of the plan: month or year. The allowance resets monthly either way.';
comment on column public.subscriptions.period_start is 'Start of the current billing period when the provider said; anchors the monthly windows of an annual plan.';

grant update (billing_interval, period_start) on table public.subscriptions to billing_writer;
