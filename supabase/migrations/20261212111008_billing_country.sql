-- =============================================================================
-- Gleeful: the buyer's billing country on subscriptions (12 Dec 2026)
-- =============================================================================
-- WHY
--   The founder wants "Buyers by country" on /admin. Dodo's subscription and payment webhooks carry the billing
--   address the buyer gave at checkout (confirmed on real test deliveries, 12 Dec 2026: data.billing.country = "PH").
--   We keep ONLY the country, as its 2-letter ISO code. No street, city, state or postcode is stored anywhere.
-- WHAT CHANGES FOR ACCESS
--   One nullable column. billing_writer (the server's narrow role) may UPDATE it, as it may the other plan fields.
--   Browser roles (anon, authenticated) still have no privilege on this table at all. RLS stays on. No function,
--   trigger or policy change. Existing rows keep NULL ("not known") until the buyer's next webhook.
-- =============================================================================

alter table public.subscriptions
  add column country text check (country is null or country ~ '^[A-Z]{2}$');
comment on column public.subscriptions.country is 'Billing country of the buyer, 2-letter ISO code from the payment provider''s webhook. Country only; no other address field is stored. NULL = not known yet.';

grant update (country) on table public.subscriptions to billing_writer;
