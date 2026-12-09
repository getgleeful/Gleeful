-- =============================================================================
-- Gleeful: "things we could not show" (the show-it kit's gap list, for /admin)
-- =============================================================================
-- When the tutor asks to put a thing on the show table and we have no picture of it (it is shown as a name card or plain counters),
-- the NAME OF THE THING is counted here, so the founder can see what to build next (founder, 9 Dec 2026).
--
-- WHAT A ROW IS: an everyday object name chosen by the tutor ("dog", "toy car"), how many times it was asked for, and when.
-- WHAT IT NEVER HOLDS: who asked. No parent id, no child id, no session, no address, no sentence a child typed.
-- The label is held to a strict shape by a CHECK: lower-case English letters, one to three short words. Nothing else fits.
--
-- WHO MAY TOUCH IT
--   * anon, authenticated (browser roles): NOTHING (RLS on, no policy, every grant revoked).
--   * billing_writer (server-only role, no BYPASSRLS): SELECT, INSERT, and UPDATE of the two counting columns only.
--     No delete. Clearing a built item is done by hand in the SQL Editor.
--
-- The write caps (5,000 different labels in total; see src/lib/kit/gapsSql.ts) live in the app's INSERT statement, like the
-- events table. NO SECURITY DEFINER, no trigger, nothing on auth.*. Apply AFTER 20261123120000_billing.sql (billing_writer).
-- =============================================================================

create table public.visual_gaps (
  label    text primary key check (label ~ '^[a-z]{2,20}( [a-z]{2,20}){0,2}$'),
  asks     integer not null default 1 check (asks >= 1),
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now()
);
comment on table public.visual_gaps is 'Object names the tutor wanted to show but we have no picture of (counts only, no person attached). Server-only (billing_writer).';

alter table public.visual_gaps enable row level security;
revoke all on table public.visual_gaps from public, anon, authenticated;
grant select, insert on table public.visual_gaps to billing_writer;
grant update (asks, last_at) on table public.visual_gaps to billing_writer;
create policy "billing_writer reads gaps"  on public.visual_gaps for select to billing_writer using (true);
create policy "billing_writer adds gaps"   on public.visual_gaps for insert to billing_writer with check (true);
create policy "billing_writer counts gaps" on public.visual_gaps for update to billing_writer using (true) with check (true);
