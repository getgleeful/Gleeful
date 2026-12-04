-- =============================================================================
-- Gleeful: top-ups (US$25 one-time = 5 extra hours in the CURRENT paid period) — 4 Dec 2026
-- =============================================================================
-- WHY
--   A parent on a paid plan can buy extra live-lesson time for this month. Dodo Payments tells our server by signed
--   webhook (payment.succeeded for the top-up product). One row per paid top-up, keyed by Dodo's payment id, so a
--   replayed webhook or a refund finds exactly that purchase.
--   The bonus belongs to ONE period (period_end = the subscription's period end when it was bought): when the plan
--   renews the period end changes and the bonus simply stops counting. Nothing is deleted.
-- WHO MAY TOUCH THIS TABLE
--   * anon and authenticated (browser roles): NOTHING. RLS on, no policy, every grant revoked.
--   * billing_writer: select, insert, and update of (minutes, refunded) only. No delete, no re-keying, no moving a
--     top-up to another person or period.
-- NO SECURITY DEFINER, no trigger. Apply after 20261204072551_billing_events_email_idx.sql. NOT applied live by the builder.
-- =============================================================================

create table public.billing_topups (
  payment_id  text primary key check (payment_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  email_norm  text not null check (email_norm = lower(email_norm) and length(email_norm) between 3 and 254),
  period_end  timestamptz not null,
  minutes     integer not null check (minutes between 0 and 300),
  refunded    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index billing_topups_period_idx on public.billing_topups (email_norm, period_end);
comment on table public.billing_topups is 'Paid top-ups: extra minutes for one period, keyed by the Dodo payment id. Server-only (billing_writer). No card data.';

alter table public.billing_topups enable row level security;
revoke all on table public.billing_topups from public, anon, authenticated;
grant select, insert on table public.billing_topups to billing_writer;
grant update (minutes, refunded) on table public.billing_topups to billing_writer;
create policy "billing_writer reads topups"   on public.billing_topups for select to billing_writer using (true);
create policy "billing_writer adds topups"    on public.billing_topups for insert to billing_writer with check (true);
create policy "billing_writer updates topups" on public.billing_topups for update to billing_writer using (true) with check (true);
