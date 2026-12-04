-- =============================================================================
-- Gleeful: index for the per-buyer billing lookup (4 Dec 2026)
-- =============================================================================
-- WHY
--   Every entitlement check (/api/brain, /api/voice, parent page) runs pgStore.lookup, which now reads the buyer's
--   last applied access-granting event (to keep a cancelled trial on the trial allowance). Without an index that is a
--   scan of billing_events per lesson turn. Partial on `applied` because only applied events are read.
-- WHAT CHANGES FOR ACCESS: nothing. No table, column, grant, policy, function or trigger changes.
-- NOT APPLIED to the live database by the builder; the founder applies it (Supabase SQL editor or the connector).
-- Safe to run once; `if not exists` makes a re-run harmless.
-- =============================================================================

create index if not exists billing_events_email_applied_idx
  on public.billing_events (email_norm, received_at desc)
  where applied;
