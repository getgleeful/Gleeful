-- =============================================================================
-- Gleeful: "worlds to build next" (topics children asked about that no world shows yet, for /admin)
-- =============================================================================
-- When a child asks about a topic none of our worlds shows, the tutor names the TOPIC ("volcanoes", "farm animals") and it is
-- counted here, so the founder can see which world to build next (founder, 9 Dec 2026: "New worlds. Every new topic!").
--
-- WHAT A ROW IS: a topic name chosen by the tutor ("volcanoes", "human heart"), how many times it was asked for, and when.
-- WHAT IT NEVER HOLDS: who asked. No parent id, no child id, no session, no address, no sentence a child typed.
-- The label is held to a strict shape by a CHECK: lower-case English letters, one to three short words. Nothing else fits.
--
-- WHO MAY TOUCH IT
--   * anon, authenticated (browser roles): NOTHING (RLS on, no policy, every grant revoked).
--   * billing_writer (server-only role, no BYPASSRLS): SELECT, INSERT, and UPDATE of the two counting columns only.
--     No delete. Clearing a built item is done by hand in the SQL Editor.
--
-- The write caps (5,000 different labels in total; see src/lib/kit/gapsSql.ts, WORLD_GAP_*) live in the app's INSERT statement, like the
-- events table. NO SECURITY DEFINER, no trigger, nothing on auth.*. Apply AFTER 20261123120000_billing.sql (billing_writer).
-- =============================================================================

create table public.world_gaps (
  label    text primary key check (label ~ '^[a-z]{2,20}( [a-z]{2,20}){0,2}$'),
  asks     integer not null default 1 check (asks >= 1),
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now()
);
comment on table public.world_gaps is 'Topics children asked about that no world shows yet, as named by the tutor (counts only, no person attached). Server-only (billing_writer).';

alter table public.world_gaps enable row level security;
revoke all on table public.world_gaps from public, anon, authenticated;
grant select, insert on table public.world_gaps to billing_writer;
grant update (asks, last_at) on table public.world_gaps to billing_writer;
create policy "billing_writer reads world gaps"  on public.world_gaps for select to billing_writer using (true);
create policy "billing_writer adds world gaps"   on public.world_gaps for insert to billing_writer with check (true);
create policy "billing_writer counts world gaps" on public.world_gaps for update to billing_writer using (true) with check (true);
