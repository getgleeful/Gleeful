import type { BillingInterval, PlanId, SubStatus } from "./plans";

/**
 * The one small seam between Gleeful and a payment provider (merchant of record).
 * Everything after this seam (the store, the ordering rules, the gate, usage, /admin) only sees `BillingChange`,
 * so swapping provider means writing one adapter, not touching the database path.
 */

/** What happened, in OUR words. The ordering rules in store.ts decide on these, never on a vendor's raw event name. */
export type ChangeKind =
  | "trial_started" // a new subscription in its free trial
  | "purchased" // a new subscription that is paid (no trial, or reactivated)
  | "renewed" // a period was paid (includes the first charge after a trial)
  | "payment_ok" // a payment succeeded; repairs a trial or a failed payment, or starts a NEW subscription on an ended row
  | "plan_changed" // same subscription, different product: keeps the current status (a trial stays a trial)
  | "on_hold" // Dodo stopped renewals after failed payments (its grace period is over)
  | "canceled"
  | "expired"
  | "refunded"
  | "topup" // a paid one-time top-up (adds minutes to the current period; never changes the plan or status)
  | "topup_refunded" // a refund of one top-up payment (removes its minutes, never below what was used)
  | "topup_refused"; // money taken for a top-up pack we will not credit (mixed cart, quantity != 1): recorded for a refund

export const KIND_STATUS: Readonly<Record<ChangeKind, SubStatus>> = Object.freeze({
  trial_started: "trialing",
  purchased: "active",
  renewed: "active",
  payment_ok: "active",
  plan_changed: "active", // placeholder: the store applies statusFor() (keeps the row's own status) before recording
  on_hold: "past_due",
  canceled: "canceled",
  expired: "canceled",
  refunded: "refunded",
  topup: "active", // placeholder: top-ups never change the subscription status; recorded with status NULL
  topup_refunded: "active", // placeholder, as above
  topup_refused: "active", // placeholder, as above
});

export interface BillingChange {
  /** Idempotency key: the provider's delivery id (Dodo: the `webhook-id` header). */
  eventId: string;
  /** The vendor's raw event name, stored for history only. */
  type: string;
  kind: ChangeKind;
  /** Lower-case buyer e-mail. Null only for a stop that names a customer id instead (the store resolves it). */
  email: string | null;
  plan: PlanId | null;
  status: SubStatus;
  /** ISO time the trial or paid period ends, or null when the event did not say. */
  periodEnd: string | null;
  /** When the provider says the event happened (ISO), or null. Used to ignore stale, out-of-order events. */
  eventAt: string | null;
  /** Provider customer id (needed for the customer portal). */
  customerId: string | null;
  /** Provider subscription id (so an old subscription's events cannot touch a newer one). */
  subscriptionId: string | null;
  /** subscription.active without a created_at: on a row with the SAME subscription id it is a reactivation, not a trial. */
  maybeReactivation?: boolean;
  /** Billing country the buyer gave at checkout, 2-letter ISO code (Dodo: data.billing.country). Country only; no other address field leaves the parser. */
  country?: string;
  /** Provider payment id (top-ups and their refunds are keyed by it). */
  paymentId?: string | null;
  /** Billing interval of the product named by the event (null = the event named no subscription product). */
  interval?: BillingInterval | null;
  /** Start of the billing period, when the event says (anchors annual allowance windows). UNVERIFIED source field. */
  periodStart?: string | null;
  /** Minutes a paid top-up adds (300 or 600). */
  topupMinutes?: number;
}

/** What a checkout sells: a monthly or annual plan, or a one-time top-up pack. */
export type CheckoutItem = "solo" | "family" | "solo_annual" | "family_annual" | "topup5" | "topup10";

export type CheckoutResult = { ok: true; url: string } | { ok: false; reason: "upstream" | "bad_response" };

/** "started": the provider accepted the new date. "refused": nothing was changed (not in its trial any more, already started,
 *  set to cancel, or the provider said no). "unknown": the change was sent but no answer came back (it may have gone through). */
export type StartNowResult = "started" | "refused" | "unknown";

export interface PaymentProvider {
  readonly name: string;
  /** Creates a hosted checkout for one plan, prefilled with the buyer's verified e-mail. Returns the URL to redirect to. */
  createCheckout(input: { plan: CheckoutItem; email: string; returnUrl: string }): Promise<CheckoutResult>;
  /** True when this item's product is configured (annual plans and top-up packs are optional). */
  offers(item: CheckoutItem): boolean;
  /** Ends a trial early: moves the subscription's next billing date to `at` (a few minutes ahead), so the plan is charged then.
   *  True only when the provider accepted it. The webhook then turns the row into the paid plan, as on any renewal. */
  startNow(subscriptionId: string, at: Date, trialEnd: string): Promise<StartNowResult>;
  /** A short-lived customer-portal link (manage card, cancel), or null. */
  createPortal(customerId: string, returnUrl: string): Promise<string | null>;
  /** Signature, timestamp and id check over the RAW body. Never throws. */
  verifyWebhook(rawBody: string, headers: Headers, now: Date): { ok: true; eventId: string } | { ok: false };
  /** Maps a verified, parsed event to our change, or null for anything we do not act on or cannot read fully. */
  parseWebhook(json: unknown, eventId: string): BillingChange | null;
}
