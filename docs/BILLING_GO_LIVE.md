# Billing go-live checklist: Dodo Payments (4 Dec 2026)

Status: code done and tested with fakes (no real Dodo call made yet). `PAYMENTS_MODE` is off, nothing is charged.
How it works: parent clicks "Start 7-day free trial" → our server creates a Dodo checkout for their verified e-mail → they enter a card on Dodo's page (the product's trial needs one) → Dodo sends signed webhooks → we record the plan → the live teacher works while the trial/plan is valid and time is left. Dodo is merchant of record; we never see card details.

### Dodo products (4 Dec 2026; EdTech tax category, USD, tax exclusive; subscriptions: 7-day trial, card required)
| Product | Price | test_mode | live_mode |
|---|---|---|---|
| Solo (monthly) | $29/mo | pdt_0NtKxiqZ40CeCJV26kR0U | pdt_0NtKy2jcy7hupo1oWvRxy |
| Family (monthly) | $79/mo | pdt_0NtKxqd7zMzp0qmFYxl0A | pdt_0NtKy8s81kMAu5ywzMmL4 |
| Solo Annual | $300/yr | pdt_0NtLCidvN5asW5r3lXVR6 | pdt_0NtLD83JR14YwLLOXsLrj |
| Family Annual | $850/yr | pdt_0NtLCrJygqQfTzovnC0TR | pdt_0NtLDMJsptnZr7gH0LMyD |
| Extra 5 hours | $25 one-time | pdt_0NtLBO40u4jmMSFuaZx6e | pdt_0NtLBFZepUzJOdtXT4ZbA |
| Extra 10 hours | $40 one-time | pdt_0NtLCYecatXv0BPhJhUWU | pdt_0NtLCzlMS8umc4LAfaHV7 |

## 1. Vercel env vars (names only; Production, server-side, never `NEXT_PUBLIC_`)
| Name | Test round (Preview or Production) | Live |
|---|---|---|
| `PAYMENTS_MODE` | `sandbox` | `live` |
| `DODO_ENV` | `test_mode` | `live_mode` |
| `DODO_API_KEY` | test-mode API key | live-mode API key |
| `DODO_WEBHOOK_SECRET` | `whsec_...` of the TEST webhook endpoint | `whsec_...` of the LIVE webhook endpoint |
| `DODO_PRODUCT_SOLO` | `pdt_0NtKxiqZ40CeCJV26kR0U` | `pdt_0NtKy2jcy7hupo1oWvRxy` |
| `DODO_PRODUCT_FAMILY` | `pdt_0NtKxqd7zMzp0qmFYxl0A` | `pdt_0NtKy8s81kMAu5ywzMmL4` |
| `DODO_PRODUCT_SOLO_ANNUAL` (optional; unset = no Annual option) | `pdt_0NtLCidvN5asW5r3lXVR6` | `pdt_0NtLD83JR14YwLLOXsLrj` |
| `DODO_PRODUCT_FAMILY_ANNUAL` (optional) | `pdt_0NtLCrJygqQfTzovnC0TR` | `pdt_0NtLDMJsptnZr7gH0LMyD` |
| `DODO_PRODUCT_TOPUP_5` (optional; unset = no 5-hour pack. The old name `DODO_PRODUCT_TOPUP` still works if this is unset) | `pdt_0NtLBO40u4jmMSFuaZx6e` | `pdt_0NtLBFZepUzJOdtXT4ZbA` |
| `DODO_PRODUCT_TOPUP_10` (optional; unset = no 10-hour pack) | `pdt_0NtLCYecatXv0BPhJhUWU` | `pdt_0NtLCzlMS8umc4LAfaHV7` |
| `BILLING_DATABASE_URL` | already set (billing_writer pooler string) | same |
| `NEXT_PUBLIC_SITE_URL` | `https://getgleeful.com` (checkout returns to `/parent`) | same |

Rules the code enforces: `sandbox` only works with `test_mode`, `live` only with `live_mode`; any missing or wrong required value, any malformed optional product id, or the same id used for two products = checkout and webhook switched off (503), never a half-working state.
**Symptom of a wrong or missing Dodo variable while `PAYMENTS_MODE` is on:** the parent page says "Checkout isn't connected yet", the buy link answers "Checkout isn't available right now", and Dodo's webhook log shows 503s. Meanwhile the gate is ON, so parents without a plan cannot use the live teacher. Fix the variable (compare names and test/live pairs with the table) or set `PAYMENTS_MODE=off`, then redeploy. Dodo retries 503s for about a day, and you can replay them from its webhook log.
Delete the old `FREEMIUS_*` variables from Vercel. Redeploy after changing env.
Note: `sandbox` on the production site also gates real parents (they need a trial to use the live teacher). Prefer a Preview deployment for the test round, or accept that.

### 1a. Search indexing (founder, 4 Dec 2026: every public page indexable)
- Set `SITE_INDEXING=on` (and `NEXT_PUBLIC_SITE_URL=https://<the real domain>`) in the Vercel Production env BEFORE the production build or redeploy. It is read at BUILD time (meta robots, robots.txt and the noindex headers are baked in); setting it only at runtime gives a header/meta mismatch.
- Public and indexable: `/`, `/pricing`, `/faq`, `/about`, `/privacy`, `/terms`, `/refunds`, `/learn`. Private and noindex: `/admin`, `/api`, `/auth`, `/feedback`, `/parent`, `/sign-in`, `/start`, `/tester`, `/voice-lab`. After the deploy: open `/robots.txt` and `/sitemap.xml` and check them.

### 1c. Public promises (what the site says, and what has to be true first)
The public pages already say all of this. While any row is not true, a visitor can click a promise that does not work yet. **Do not promote the site (ads, posts, links, SITE_INDEXING=on) until every row is true.** The words on the page are generated from the same constants the server enforces (`src/lib/billing/plans.ts`: PLANS, TRIAL_DAYS, TRIAL_MINUTES, TOPUP_PACKS); change a number there, never in a page.
| Public promise (where it appears) | What makes it true | Checked by |
|---|---|---|
| "7 days free, card required" (landing, /pricing, /faq, /refunds, /terms, paywall, llms.txt) | `PAYMENTS_MODE=live` with `DODO_ENV=live_mode`; live Dodo Solo and Family products with a 7-day trial and card required (table above); `DODO_API_KEY` and `DODO_WEBHOOK_SECRET` of the LIVE account; the webhook endpoint live | A real checkout in live mode with a test card or a 100% code, then the plan appears in /parent |
| "Up to 2 hours of tutoring in the trial" (same pages) | `TRIAL_MINUTES` in plans.ts (enforced by the server when it counts time) and the payments gate on (`PAYMENTS_MODE` not off) | `tests/landingShell.test.ts` (copy equals the constant), billing server tests |
| Prices in US dollars (Solo 29, Family 79; annual 300 and 850) | Dodo product prices equal `config/pricing.json` and plans.ts | `tests/landingShell.test.ts`, the Dodo products table |
| Annual switch | `DODO_PRODUCT_SOLO_ANNUAL` and `DODO_PRODUCT_FAMILY_ANNUAL` set and migration 3 (billing_interval) applied; otherwise the switch is hidden | `scripts/plans-catalog-smoke.mjs` on a server with the vars |
| Extra hour packs | `DODO_PRODUCT_TOPUP_5` / `_10` set and migration 2 (top-ups) applied; otherwise the packs are hidden | same smoke |
| "Sign in" and "Start trial" lead to a working account page | Supabase URL and publishable key set (accounts available), the auth redirect URLs include the real domain, the parental-consent migration applied. Otherwise /sign-in says "Sign-in is taking a short break" | Open /sign-in on the live domain and sign in once |
| "Cancel any time", "Manage billing" | Dodo customer portal reachable from /parent (needs the live webhook so the customer id is recorded); refund and support mailbox `support@getgleeful.com` receives mail | Cancel a test subscription |
| Pages can be found in search | `SITE_INDEXING=on` and `NEXT_PUBLIC_SITE_URL` set BEFORE the production build (step 1a) | /robots.txt and /sitemap.xml |

## 1b. Database: three new migrations to apply, in order, BEFORE deploying this code and BEFORE setting the annual product env vars (not applied yet)
1. `supabase/migrations/20261204072551_billing_events_email_idx.sql` (an index only; changes no access).
2. `supabase/migrations/20261204075230_billing_topups.sql` (the top-up table, 5- or 10-hour packs; browser roles get nothing, `billing_writer` adds and marks refunds only).
3. `supabase/migrations/20261204080952_billing_interval.sql` (annual plans: `billing_interval` month/year, default month, and `period_start` on subscriptions).
Until (3) is applied, checkout refuses Annual ("Annual plans aren't available yet") and the parent page hides the Annual switch, so set `DODO_PRODUCT_SOLO_ANNUAL` / `_FAMILY_ANNUAL` only after it. If they are missing, parents can still use their plans (reading falls back to monthly, no top-up hours), but webhooks that write plans or top-ups fail with 500 until applied (Dodo retries; you can replay from its log). I can apply them with the Supabase connector when you say go.

## 2. Dodo dashboard
1. Developer → Webhooks → Add endpoint, in BOTH test and live mode: URL `https://getgleeful.com/api/dodo/webhook` (for a Preview test, the preview URL + `/api/dodo/webhook`).
2. Tick these events: `subscription.active`, `subscription.renewed`, `subscription.plan_changed`, `subscription.on_hold`, `subscription.failed`, `subscription.cancelled`, `subscription.expired`, `payment.succeeded`, `refund.succeeded`. Top-ups need no extra events: they arrive as `payment.succeeded` and `refund.succeeded`. (Not `payment.failed`: Dodo retries a failed card inside its grace period and the parent keeps access; `subscription.on_hold` is what pauses it.)
3. Copy that endpoint's signing secret into `DODO_WEBHOOK_SECRET`.
4. Settings → Subscriptions: turn ON "Prevent Trial Misuse" (one free trial per e-mail, matching our own rule). Leave "Allow Subscription Pause" off.
5. Products: keep "Start the trial without a card" OFF (card on file at trial start) and trial = 7 days. Our checkout never overrides this.
6. Customer portal: make sure it is enabled (parents use "Manage billing or cancel" on the parent page).

## 3. Test round (test mode, test card `4242 4242 4242 4242`)
1. Sign in as a parent, Parent area → Plan and time → Start 7-day free trial (Solo). Check Dodo asks for a card and the e-mail is your account's.
2. Back on the parent page: "Free trial" with the end date. /admin shows 1 trial started.
3. In Dodo (test mode) → Webhooks → the delivery log: every event 200. Send me ONE delivered `subscription.active` and one `payment.succeeded` payload (copy from the log) so I can confirm the UNVERIFIED field names in `src/lib/billing/dodo.ts`. If the Vercel log shows `[billing] event not acted on subscription.active`, stop: a field name differs.
4. Manage billing → cancel → parent page says "Cancelled" (works until the trial end).
5. **Cancelling keeps access until the paid period ends.** A normal cancel (by the parent or by you) leaves the live teacher on until the end of the trial or the month already paid, unless Dodo then sends "expired" earlier. To end access at once (for example right after a refund), cancel with immediate effect in Dodo if it offers that option (UNVERIFIED: not confirmed in Dodo's docs).
   **No partial or goodwill refunds.** Refund the whole payment or nothing: a partial refund is ignored by our side but is still money back, and if Dodo does not mark it as partial it switches the teacher off for that family. For a goodwill gesture, use a discount code on the next payment instead.
   **Refunds:** when you refund in Dodo, ALSO cancel that subscription in Dodo. Cancelling stops future charges; access continues until the paid period ends unless Dodo sends `subscription.expired` (or you cancel with immediate effect, if Dodo offers it). A refund alone only ends access when Dodo's refund message names the current subscription (not confirmed yet), otherwise the Vercel log says `[billing] event not acted on refund.succeeded`.
6. Refund test needs a real charge (a trial has none). If Dodo test mode lets you charge the test subscription now (e.g. change its next billing date), do that, then refund it in Dodo → parent page says "Refunded", teacher off. Otherwise the refund is first checked in the live step below.

## Before going live: clear test rows from the database (Supabase SQL editor)
The subscriptions table must hold only real Dodo customers. Check, then delete anything that did not come from Dodo (Freemius sandbox rows, hand-made test rows). Dodo customer ids start with `cus_`:
```sql
select email_norm, plan, status, freemius_user_id from public.subscriptions where freemius_user_id is null or freemius_user_id !~ '^cus_';
-- if every row listed is a test row:
delete from public.subscriptions where freemius_user_id is null or freemius_user_id !~ '^cus_';
```
(The column keeps its old name; it holds the Dodo customer id.) Test-mode Dodo rows also start with `cus_`: delete those by e-mail if you used test e-mails. Run this as the database owner, not `billing_writer` (it cannot delete).

## Annual plans (Solo US$300/yr ≈ 14% off, Family US$850/yr ≈ 10% off vs 12 monthly payments)
- Same 7-day card-required trial (set on the products). Billed once a year, but the hours reset EVERY MONTH: 10 h (Solo) or 40 h (Family) per monthly window, anchored to the day the yearly period started (Jan 31 start → Feb 28/29, Mar 31, …; the last window ends with the year).
- Parent page and /pricing have a Monthly / Annual switch. Switching interval later is done in the customer portal (Dodo sends `subscription.plan_changed`; we read the new product as plan + interval).
- Test: start an Annual trial with the test card, check the parent page says "Free trial" and the checkout showed the yearly price.
- Test the interval switch in the customer portal: on a test PAID plan, switch Monthly → Annual, then Annual → Monthly. After each switch, write down what Dodo charged (or credited) and the subscription's next billing date in the Dodo dashboard, and check the parent page's "resets <date>". If switching back and forth is cheap (for example Annual → Monthly refunds most of the year, or a switch gives a free month), turn OFF plan/interval switching in Dodo's customer-portal settings and let parents cancel and re-buy instead. Send me what you saw. Send me one annual `subscription.active` / `renewed` payload so I can confirm `previous_billing_date` (UNVERIFIED; used as the start of the year).

## Top-ups (one-time: 5 hours US$25, 10 hours US$40 "best value"; this month only)
- Shown only to parents on a PAID active plan (not during the trial), at most 4 packs per monthly window (both sizes count). Hours are added to the current month and end when the month's hours reset; the parent page says so next to the buttons.
- Test: on a test-mode PAID plan (not a trial), click "5 hours · US$25" (then "10 hours · US$40"), pay with the test card, refresh: the minutes go up by 300 (then 600). Send me the delivered `payment.succeeded` for the top-up so I can confirm where Dodo puts the product id (UNVERIFIED: `product_id` or `product_cart[].product_id`) and `payment_id`.
- If a top-up was paid but could not be credited (no active paid plan, 4 packs already this month, or a payment for more than one pack), /admin lists it under "Top-up paid, not credited · Needs a refund". Refund it in Dodo; after Dodo's refund message arrives the entry shows "Refunded". A Vercel log line `[billing] event not acted on payment.succeeded` with nothing on /admin means a field name differs: send it to me.
- Refunding a top-up removes its unused hours (never the hours already used). Refund the whole top-up, never part of it.

## Runbook: a paying parent is stuck (plan shows "Trial ended" / "Plan ended" after their card was charged)
Cause: the webhook for that payment did not arrive or failed (Vercel was down, a setting was wrong, the database was unreachable).
1. Dodo dashboard → Webhooks → the endpoint → delivery log. Find that customer's latest `subscription.renewed` (or `subscription.active` / `payment.succeeded`) and press **Replay** (resend). Our side is idempotent: a replay changes nothing if it was already applied.
2. Refresh their parent page. If it still shows ended, send me the delivery's status code from the log.
3. Last resort (SQL editor, as the database owner), only after checking in Dodo that the subscription is active and paid:
```sql
update public.subscriptions set status = 'active', period_end = '<next billing date from Dodo, e.g. 2027-01-08T00:00:00Z>', updated_at = now()
where email_norm = '<their e-mail, lower case>';
```

## 4. Live: one real purchase + refund (only after step 3 passes and you decide)
1. Switch the env to the Live column above, redeploy.
2. Buy Solo with your own card and e-mail → trial shows. Card is not charged until day 8.
3. Cancel during the trial in Manage billing (no charge), OR let it charge on day 8, then refund it in Dodo AND cancel the subscription in Dodo → the parent page says "Refunded" or "Cancelled" and the refund shows on your card. Send me what the parent page said, so we know whether Dodo's refund message names the subscription.
4. If anything is off: set `PAYMENTS_MODE=off` and redeploy. That switches every billing path off at once.

## Still open (founder)
- Launch copy: the public pages no longer say "Payments are not switched on yet" (removed 4 Dec 2026; the founder wants launch prep, not staging notes). So do NOT promote the site until `PAYMENTS_MODE` is on and a test checkout has worked. Tests fail if the line comes back.
- Lawyer review of terms, privacy and consent; Vercel Pro before charging.
- `maxChildren` per plan (Solo 1, Family 4) is not enforced yet.

## Landing copy to change at go-live (landing, 4 Dec 2026)
Change these in the same commit that sets `PAYMENTS_MODE=live`, with the tests named:
- `PAYMENTS_OFF_LINE` is gone (4 Dec 2026). Nothing to change for it at go-live.
- `TRIAL_LINE` / the annual trial line in `scenes.ts` must match the real Dodo product setup (trial length, card at checkout, prices from `src/lib/billing/plans.ts`).
- "3 free questions ... no card needed" (`TRIES_LIVE`) stays only if the landing taste still gives free tries without a card at launch.
