-- =============================================================================
-- Gleeful: top-ups (one-time packs: 5 h US$25 or 10 h US$40, for the CURRENT allowance window) — 4 Dec 2026
-- =============================================================================
-- WHY
--   A parent on a paid plan can buy extra live-lesson time for this month. Dodo Payments tells our server by signed
--   webhook (payment.succeeded for the top-up product). One row per paid top-up, keyed by Dodo's payment id, so a
--   replayed webhook or a refund finds exactly that purchase.
--   The bonus belongs to ONE allowance window (period_end = the end of the window it was bought in: the billing period
--   for monthly plans, the monthly slice for annual plans). When the window ends the bonus stops counting. Nothing is deleted.
--   bought_minutes = the pack (300 or 600); minutes = what still counts (a refund lowers it, never above the pack).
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
  bought_minutes integer not null check (bought_minutes in (300, 600)),
  minutes     integer not null check (minutes >= 0 and minutes <= bought_minutes),
  check (credited or minutes = 0),
  refunded    boolean not null default false,
  -- false = paid but NOT credited (no active paid plan, the window's limit reached, or a payment we could not read
  -- fully): kept so /admin lists it for a refund. Such a row never adds minutes.
  credited    boolean not null default true,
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
