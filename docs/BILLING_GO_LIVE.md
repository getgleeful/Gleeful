# Billing go-live checklist: Dodo Payments (4 Dec 2026)

Status: code done and tested with fakes (no real Dodo call made yet). `PAYMENTS_MODE` is off, nothing is charged.
How it works: parent clicks "Start 7-day free trial" → our server creates a Dodo checkout for their verified e-mail → they enter a card on Dodo's page (the product's trial needs one) → Dodo sends signed webhooks → we record the plan → the live teacher works while the trial/plan is valid and time is left. Dodo is merchant of record; we never see card details.

## 1. Vercel env vars (names only; Production, server-side, never `NEXT_PUBLIC_`)
| Name | Test round (Preview or Production) | Live |
|---|---|---|
| `PAYMENTS_MODE` | `sandbox` | `live` |
| `DODO_ENV` | `test_mode` | `live_mode` |
| `DODO_API_KEY` | test-mode API key | live-mode API key |
| `DODO_WEBHOOK_SECRET` | `whsec_...` of the TEST webhook endpoint | `whsec_...` of the LIVE webhook endpoint |
| `DODO_PRODUCT_SOLO` | `pdt_0NtKxiqZ40CeCJV26kR0U` | `pdt_0NtKy2jcy7hupo1oWvRxy` |
| `DODO_PRODUCT_FAMILY` | `pdt_0NtKxqd7zMzp0qmFYxl0A` | `pdt_0NtKy8s81kMAu5ywzMmL4` |
| `BILLING_DATABASE_URL` | already set (billing_writer pooler string) | same |
| `NEXT_PUBLIC_SITE_URL` | `https://getgleeful.com` (checkout returns to `/parent`) | same |

Rules the code enforces: `sandbox` only works with `test_mode`, `live` only with `live_mode`; any missing or wrong value = checkout and webhook switched off (503), never a half-working state.
Delete the old `FREEMIUS_*` variables from Vercel. Redeploy after changing env.
Note: `sandbox` on the production site also gates real parents (they need a trial to use the live teacher). Prefer a Preview deployment for the test round, or accept that.

## 2. Dodo dashboard
1. Developer → Webhooks → Add endpoint, in BOTH test and live mode: URL `https://getgleeful.com/api/dodo/webhook` (for a Preview test, the preview URL + `/api/dodo/webhook`).
2. Tick these events: `subscription.active`, `subscription.renewed`, `subscription.on_hold`, `subscription.failed`, `subscription.cancelled`, `subscription.expired`, `payment.succeeded`, `payment.failed`, `refund.succeeded`.
3. Copy that endpoint's signing secret into `DODO_WEBHOOK_SECRET`.
4. Settings → Subscriptions: turn ON "Prevent Trial Misuse" (one free trial per e-mail, matching our own rule). Leave "Allow Subscription Pause" off.
5. Products: keep "Start the trial without a card" OFF (card on file at trial start) and trial = 7 days. Our checkout never overrides this.
6. Customer portal: make sure it is enabled (parents use "Manage billing or cancel" on the parent page).

## 3. Test round (test mode, test card `4242 4242 4242 4242`)
1. Sign in as a parent, Parent area → Plan and time → Start 7-day free trial (Solo). Check Dodo asks for a card and the e-mail is your account's.
2. Back on the parent page: "Free trial" with the end date. /admin shows 1 trial started.
3. In Dodo (test mode) → Webhooks → the delivery log: every event 200. Send me ONE delivered `subscription.active` and one `payment.succeeded` payload (copy from the log) so I can confirm the UNVERIFIED field names in `src/lib/billing/dodo.ts`. If the Vercel log shows `[billing] event not acted on subscription.active`, stop: a field name differs.
4. Manage billing → cancel → parent page says "Cancelled" (works until the trial end).
5. Refund test needs a real charge (a trial has none). If Dodo test mode lets you charge the test subscription now (e.g. change its next billing date), do that, then refund it in Dodo → parent page says "Refunded", teacher off. Otherwise the refund is first checked in the live step below.

## 4. Live: one real purchase + refund (only after step 3 passes and you decide)
1. Switch the env to the Live column above, redeploy.
2. Buy Solo with your own card and e-mail → trial shows. Card is not charged until day 8.
3. Cancel during the trial in Manage billing (no charge), OR let it charge on day 8 and then refund it in Dodo → check "Refunded" on the parent page and the refund on your card.
4. If anything is off: set `PAYMENTS_MODE=off` and redeploy. That switches every billing path off at once.

## Still open (founder)
- Honesty: site copy says "Payments are not switched on yet" (pricing, terms, refunds, landing). Change it only when going live (and `tests/tasteArc.test.ts` with it).
- Lawyer review of terms, privacy and consent; Vercel Pro before charging.
- `maxChildren` per plan (Solo 1, Family 4) is not enforced yet.
