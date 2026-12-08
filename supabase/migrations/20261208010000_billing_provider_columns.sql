-- =============================================================================
-- Gleeful: provider-neutral names for the two provider id columns (8 Dec 2026)
-- =============================================================================
-- WHY
--   subscriptions.freemius_user_id and freemius_subscription_id were created for the first payment provider (removed
--   4 Dec 2026). They now hold the Dodo Payments customer id and subscription id. Rename them so no old vendor name
--   remains in the schema. Data is unchanged (the live table had 0 rows when this was written).
-- WHAT CHANGES FOR ACCESS: nothing. A column rename keeps its column-level grants (billing_writer may still update
--   exactly these two columns, as before). No table, policy, function, trigger or role changes. Browser roles still have
--   no access at all.
-- ORDER: apply this at the same moment as the deploy of the code that uses the new names (src/lib/billing/store.ts).
--   Old code fails against the new names and new code fails against the old, so there is a short window to avoid.
-- Historical migrations (20261123120000_billing.sql) are not edited: they are already applied.
-- =============================================================================

alter table public.subscriptions rename column freemius_user_id to provider_customer_id;
alter table public.subscriptions rename column freemius_subscription_id to provider_subscription_id;
alter table public.subscriptions rename constraint subscriptions_freemius_user_id_check to subscriptions_provider_customer_id_check;
alter table public.subscriptions rename constraint subscriptions_freemius_subscription_id_check to subscriptions_provider_subscription_id_check;

comment on table public.subscriptions is 'One row per buyer e-mail: current plan and status from the payment provider''s (Dodo Payments) webhooks. Server-only (billing_writer); no browser role can read or write it.';
comment on column public.subscriptions.provider_customer_id is 'The payment provider''s customer id (Dodo: cus_...).';
comment on column public.subscriptions.provider_subscription_id is 'The payment provider''s subscription id (Dodo: sub_...).';
