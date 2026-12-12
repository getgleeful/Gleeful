import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentsMode } from "./config";
import { TOPUP_PACKS, type BillingInterval, type PlanId, type TopupPack } from "./plans";
import { KIND_STATUS, type BillingChange, type ChangeKind, type CheckoutItem, type CheckoutResult, type PaymentProvider } from "./provider";

/**
 * Dodo Payments adapter (merchant of record). Server-only: the API key and webhook secret never leave this file's callers.
 *
 * Sources read 4 Dec 2026 (docs.dodopayments.com):
 *  - Checkout Sessions: POST {base}/checkouts, `Authorization: Bearer <key>`, body `product_cart[{product_id, quantity}]`,
 *    `customer{email}`, `return_url`, `feature_flags{...}`, `metadata`; response `{session_id, checkout_url}`.
 *    Base URLs https://test.dodopayments.com and https://live.dodopayments.com.
 *  - Trials and card: the trial length and "Start the trial without a card" live ON THE PRODUCT. With that box unticked
 *    (founder set it so, 4 Dec 2026) the hosted checkout collects a card for the free trial. `subscription_data.trial_period_days`
 *    would OVERRIDE the product's trial, so we deliberately send no `subscription_data` at all: nothing here can shorten,
 *    remove or make card-free the trial the founder configured.
 *  - Webhooks: Standard Webhooks. Headers webhook-id, webhook-timestamp (unix seconds), webhook-signature
 *    ("v1,<base64>" entries, space-separated). Signed content `${id}.${timestamp}.${rawBody}`, HMAC-SHA256 with the
 *    base64-decoded secret after removing "whsec_". 5-minute tolerance. Envelope `{business_id, type, timestamp, data}`.
 *  - Customer portal: POST {base}/customers/{customer_id}/customer-portal/session (from Dodo's own TypeScript SDK source).
 *
 * UNVERIFIED (Dodo publishes no full JSON sample for these; confirm against one real test-mode delivery, Dashboard >
 * Webhooks > the event's payload, before PAYMENTS_MODE=live). Each is read defensively; anything missing fails closed:
 *  - Subscription payload: data.subscription_id, data.product_id, data.customer.customer_id, data.customer.email,
 *    data.next_billing_date, data.trial_period_days, data.created_at (names from Dodo's SDK model; no sample JSON).
 *  - Payment payload: data.subscription_id, data.total_amount (lowest denomination), data.product_id (may be absent),
 *    data.customer.{customer_id,email}.
 *  - Refund payload: data.subscription_id (a refund only ends access when it names the CURRENT subscription; without it
 *    the refund is logged as "not acted on". The founder cancels the subscription in Dodo when refunding, and that
 *    subscription.cancelled is what reliably ends access), data.customer.email.
 *  - Refund payload: data.is_partial (true = partial refund, ignored).
 *  - Portal response field `link`.
 *  - checkout_url host is under dodopayments.com.
 *  - feature_flags.allow_customer_editing_email=false locks the prefilled e-mail.
 */

const DAY = 86_400_000;
const TOLERANCE_MS = 5 * 60_000;
const BASE = { test_mode: "https://test.dodopayments.com", live_mode: "https://live.dodopayments.com" } as const;
export type DodoEnv = keyof typeof BASE;

export interface DodoConfig {
  env: DodoEnv;
  baseUrl: string;
  apiKey: string;
  webhookKey: Buffer;
  products: Products;
}
/** Product ids: monthly plans (required), annual plans and top-up packs (optional; null = not offered). */
export type Products = Readonly<Record<PlanId, string> & { soloAnnual?: string | null; familyAnnual?: string | null; topup5?: string | null; topup10?: string | null }>;

/** The product id that sells a checkout item, or null when it is not configured. */
export function productFor(products: Products, item: CheckoutItem): string | null {
  switch (item) {
    case "solo": return products.solo;
    case "family": return products.family;
    case "solo_annual": return products.soloAnnual ?? null;
    case "family_annual": return products.familyAnnual ?? null;
    case "topup5": return products.topup5 ?? null;
    case "topup10": return products.topup10 ?? null;
  }
}

/** What a product id means: a plan with its interval, a top-up pack, or nothing we sell. */
export function productMeaning(products: Products, id: string | null): { plan: PlanId; interval: BillingInterval } | { pack: TopupPack } | null {
  if (!id) return null;
  if (id === products.solo) return { plan: "solo", interval: "month" };
  if (id === products.family) return { plan: "family", interval: "month" };
  if (products.soloAnnual && id === products.soloAnnual) return { plan: "solo", interval: "year" };
  if (products.familyAnnual && id === products.familyAnnual) return { plan: "family", interval: "year" };
  if (products.topup5 && id === products.topup5) return { pack: "topup5" };
  if (products.topup10 && id === products.topup10) return { pack: "topup10" };
  return null;
}

/** Decodes "whsec_<base64>" (or bare base64). Null if it is not a usable key (under 16 bytes). */
export function webhookKey(secret: string | undefined): Buffer | null {
  const s = (secret ?? "").trim().replace(/^whsec_/, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
  const k = Buffer.from(s, "base64");
  return k.length >= 16 ? k : null;
}

export const PRODUCT_ID = /^pdt_[A-Za-z0-9]{6,60}$/;

/**
 * Everything Dodo needs, or null (callers answer 503). DODO_ENV must match PAYMENTS_MODE (sandbox = test_mode,
 * live = live_mode) so a "Test mode" page can never take real money and a live site never runs on test keys.
 */
export function dodoConfig(mode: PaymentsMode, env: Record<string, string | undefined> = process.env): DodoConfig | null {
  if (mode === "off") return null;
  const de = (env.DODO_ENV ?? "").trim();
  if (de !== "test_mode" && de !== "live_mode") return null;
  if ((mode === "sandbox") !== (de === "test_mode")) return null;
  const apiKey = (env.DODO_API_KEY ?? "").trim();
  if (apiKey.length < 16 || /\s/.test(apiKey)) return null;
  const key = webhookKey(env.DODO_WEBHOOK_SECRET);
  if (!key) return null;
  const solo = (env.DODO_PRODUCT_SOLO ?? "").trim();
  const family = (env.DODO_PRODUCT_FAMILY ?? "").trim();
  if (!PRODUCT_ID.test(solo) || !PRODUCT_ID.test(family) || solo === family) return null;
  // Optional products: missing = not offered, everything else unaffected. Present but malformed or a duplicate id =
  // whole config off (a typo must be noticed, and one id must never mean two things).
  // DODO_PRODUCT_TOPUP (the first name of the 5-hour pack) is still read when DODO_PRODUCT_TOPUP_5 is not set.
  const opt = (v: string | undefined) => (v ?? "").trim();
  const soloAnnual = opt(env.DODO_PRODUCT_SOLO_ANNUAL), familyAnnual = opt(env.DODO_PRODUCT_FAMILY_ANNUAL);
  const topup5 = opt(env.DODO_PRODUCT_TOPUP_5) || opt(env.DODO_PRODUCT_TOPUP), topup10 = opt(env.DODO_PRODUCT_TOPUP_10);
  const all = [solo, family, soloAnnual, familyAnnual, topup5, topup10].filter(Boolean);
  if (all.some((p) => !PRODUCT_ID.test(p)) || new Set(all).size !== all.length) return null;
  return { env: de, baseUrl: BASE[de], apiKey, webhookKey: key, products: Object.freeze({ solo, family, soloAnnual: soloAnnual || null, familyAnnual: familyAnnual || null, topup5: topup5 || null, topup10: topup10 || null }) };
}

/** Standard Webhooks check. Constant-time compare; never throws. */
export function verifyDodoSignature(rawBody: string, headers: Headers, key: Buffer, now: Date): { ok: true; eventId: string } | { ok: false } {
  const id = headers.get("webhook-id") ?? "";
  const ts = headers.get("webhook-timestamp") ?? "";
  const sig = headers.get("webhook-signature") ?? "";
  // The id becomes our idempotency key (billing_events.event_id, 1-80 chars).
  if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(id) || !/^\d{1,12}$/.test(ts) || !sig || sig.length > 2000 || key.length < 16) return { ok: false };
  if (Math.abs(now.getTime() - Number(ts) * 1000) > TOLERANCE_MS) return { ok: false };
  const want = createHmac("sha256", key).update(`${id}.${ts}.${rawBody}`, "utf8").digest();
  let match = false;
  for (const part of sig.split(" ")) {
    const comma = part.indexOf(",");
    if (comma < 1 || part.slice(0, comma) !== "v1") continue;
    const b64 = part.slice(comma + 1);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) continue;
    const given = Buffer.from(b64, "base64");
    if (given.length === want.length && timingSafeEqual(given, want)) match = true; // keep looping: no early exit timing
  }
  return match ? { ok: true, eventId: id } : { ok: false };
}

function str(v: unknown, max = 200): string | null {
  return typeof v === "string" && v.length > 0 && v.length <= max ? v : null;
}
function rec(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}
function iso(v: unknown): string | null {
  const s = str(v, 40);
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
const ID = /^[A-Za-z0-9_-]{1,40}$/; // fits subscriptions.*_id columns (<= 40 chars)
const idOf = (v: unknown) => { const s = str(v, 40); return s && ID.test(s) ? s : null; };
const EMAIL = /^[\x21-\x7e]+@[\x21-\x7e]+\.[\x21-\x7e]+$/; // ASCII only: the database lower-cases with its own rules

const GRANTS: ReadonlySet<ChangeKind> = new Set(["trial_started", "purchased", "renewed", "payment_ok", "plan_changed", "topup", "topup_refused"]);

/**
 * Dodo event -> our change. Null for anything we do not act on or cannot read completely (fail closed: unknown never
 * grants access). Mapping (founder's list, 4 Dec 2026):
 *  subscription.active    -> trial_started if still inside its trial (trial_period_days > 0 and created_at + days is
 *                            after the event time; no created_at = trial, flagged maybeReactivation), else purchased
 *  subscription.renewed   -> renewed          payment.succeeded -> payment_ok (subscription payments over 0 only)
 *  subscription.plan_changed -> plan_changed (product_id -> plan, the row keeps its status)
 *  subscription.on_hold / subscription.failed -> on_hold
 *  subscription.cancelled -> canceled         subscription.expired -> expired
 *  refund.succeeded       -> refunded, only with a subscription_id (scoped to that subscription);
 *                            with no subscription_id but a payment_id -> topup_refunded (store matches the top-up)
 *  payment.succeeded for the top-up product (product_id or product_cart[].product_id) with an amount > 0 and a
 *                            payment_id -> topup (adds the pack's 300 or 600 minutes to the CURRENT allowance window)
 *  Subscription products map to (plan, interval): monthly or annual Solo/Family. plan_changed between them carries
 *  the new interval.
 * Not mapped on purpose: payment.failed and subscription.past_due (Dodo retries inside its grace period and access
 * continues; subscription.on_hold says when it is over), updated, paused.
 */
/**
 * The product(s) a payment is for. UNVERIFIED: Dodo's payment payload may carry `product_id` directly or only a
 * `product_cart: [{product_id, quantity}]` (one-time checkouts); both are read.
 */
export function paymentProducts(data: Record<string, unknown>): { ids: string[]; quantityOk: boolean } {
  const out = new Set<string>(); // the same id in product_id and product_cart counts once
  let quantityOk = true;
  const direct = str(data.product_id, 80);
  if (direct) out.add(direct);
  if (Array.isArray(data.product_cart)) for (const it of data.product_cart.slice(0, 20)) {
    const r = rec(it);
    const p = str(r?.product_id, 80);
    if (p) out.add(p);
    // A quantity other than 1 (two packs in one payment?) is not something we sell: refuse rather than guess.
    if (r && r.quantity !== undefined && r.quantity !== 1) quantityOk = false;
  }
  return { ids: [...out], quantityOk };
}

export function mapDodoEvent(json: unknown, eventId: string, products: Products): BillingChange | null {
  const e = rec(json);
  if (!e) return null;
  const type = str(e.type, 80);
  const data = rec(e.data);
  if (!type || !data || !eventId) return null;
  const eventAt = iso(e.timestamp);
  const productId = str(data.product_id, 80);
  const meaning = productMeaning(products, productId);
  const plan: PlanId | null = meaning && "plan" in meaning ? meaning.plan : null;
  const interval: BillingInterval | null = meaning && "plan" in meaning ? meaning.interval : null;
  let topupMinutes = 0;
  const subscriptionId = idOf(data.subscription_id);
  const paymentId = idOf(data.payment_id); // UNVERIFIED field location for payments and refunds

  let kind: ChangeKind;
  let maybeReactivation = false;
  switch (type) {
    case "subscription.active": {
      const days = typeof data.trial_period_days === "number" && Number.isFinite(data.trial_period_days) ? data.trial_period_days : 0;
      const created = iso(data.created_at);
      const at = eventAt ? Date.parse(eventAt) : Date.now();
      // No created_at with a trial configured: treat as a trial (the smaller allowance), never as a paid month.
      kind = days > 0 && (!created || Date.parse(created) + days * DAY > at) ? "trial_started" : "purchased";
      if (kind === "trial_started" && !created) maybeReactivation = true;
      break;
    }
    case "subscription.renewed": kind = "renewed"; break;
    case "payment.succeeded": {
      const amount = data.total_amount;
      // A one-time top-up: its own product, a real amount, a payment id to key it by. Never a subscription payment.
      const bought = paymentProducts(data);
      const packs = bought.ids.map((p) => productMeaning(products, p));
      if (packs.some((x) => x && "pack" in x)) {
        // No payment id or no real amount: nothing to credit or refund. Ignored (logged by the webhook).
        if (!paymentId || typeof amount !== "number" || !(amount > 0)) return null;
        const first = packs.find((x): x is { pack: TopupPack } => Boolean(x && "pack" in x))!;
        topupMinutes = TOPUP_PACKS[first.pack].minutes;
        // Exactly one top-up product, quantity 1, is credited. Anything mixed or multiplied took money we will not
        // credit: recorded as "paid, not credited" so the founder refunds it (/admin).
        kind = bought.quantityOk && packs.length === 1 ? "topup" : "topup_refused";
        break;
      }
      // A 0 payment (e.g. a card check at trial start) must never turn a trial into a paid month.
      if (!subscriptionId || typeof amount !== "number" || !(amount > 0)) return null;
      kind = "payment_ok";
      break;
    }
    case "subscription.plan_changed": kind = "plan_changed"; break;
    case "subscription.on_hold":
    case "subscription.failed": kind = "on_hold"; break;
    case "subscription.cancelled": kind = "canceled"; break;
    case "subscription.expired": kind = "expired"; break;
    // A partial (goodwill) refund must not switch the teacher off. UNVERIFIED field `is_partial`; absent = full refund rule.
    // A refund with no subscription but a payment id may be a top-up refund: the store matches it by payment id
    // (unknown payment id = "not acted on"). UNVERIFIED: that a top-up refund carries payment_id and no subscription_id.
    case "refund.succeeded":
      if (data.is_partial === true) return null;
      if (subscriptionId) { kind = "refunded"; break; }
      if (paymentId) { kind = "topup_refunded"; break; }
      return null;
    default: return null;
  }

  const customer = rec(data.customer);
  const rawEmail = str(customer?.email, 254)?.toLowerCase() ?? null;
  const email = rawEmail && EMAIL.test(rawEmail) ? rawEmail : null;
  const customerId = idOf(customer?.customer_id);
  // Billing country only (VERIFIED on real test deliveries, 12 Dec 2026: subscription and payment payloads both carry
  // data.billing = { city, country, state, street, zipcode }). The other four fields are never read.
  // Checked BEFORE upper-casing: "ß".toUpperCase() is "SS", which would otherwise pass as South Sudan.
  const rawCountry = str(rec(data.billing)?.country, 2);
  const country = rawCountry && /^[A-Za-z]{2}$/.test(rawCountry) ? rawCountry.toUpperCase() : null;
  const grant = GRANTS.has(kind);
  if (grant && !email) return null; // a grant must name the buyer
  if (!grant && !email && !subscriptionId && !(kind === "topup_refunded" && paymentId)) return null; // a stop must name someone
  // A new trial or purchase needs a known product. Renewals and payments may still repair a row the store knows.
  if ((kind === "trial_started" || kind === "purchased") && !plan) return null;
  if ((kind === "renewed" || kind === "plan_changed") && !plan) return null;
  return {
    eventId, type, kind, email, plan, status: KIND_STATUS[kind],
    // A plan change passes Dodo's dates too: the store keeps the current period for a same-interval change and takes
    // the new period when the interval switches (grantPeriodEnd).
    periodEnd: grant && kind !== "payment_ok" && kind !== "topup" && kind !== "topup_refused" ? iso(data.next_billing_date) : null,
    eventAt, customerId, subscriptionId,
    ...(kind === "topup" || kind === "topup_refunded" || kind === "topup_refused" ? { paymentId } : {}),
    ...(kind === "topup" || kind === "topup_refused" ? { topupMinutes } : {}),
    ...(interval ? { interval } : {}),
    // UNVERIFIED field: previous_billing_date = start of the current billing period (anchors annual monthly windows).
    ...(grant && kind !== "topup" && kind !== "topup_refused" && iso(data.previous_billing_date) ? { periodStart: iso(data.previous_billing_date) } : {}),
    ...(maybeReactivation ? { maybeReactivation } : {}),
    ...(country ? { country } : {}),
  };
}

type Fetch = typeof fetch;
const TIMEOUT_MS = 8000;

/** Only an https page on Dodo's own domain is ever used as a redirect target, whatever the API returns. */
export function safeDodoUrl(v: unknown): string | null {
  const s = str(v, 2000);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && (u.hostname === "dodopayments.com" || u.hostname.endsWith(".dodopayments.com")) && !u.username && !u.password ? u.toString() : null;
  } catch { return null; }
}

/** The exact body we send for a checkout. Exported so tests pin it. */
export function checkoutBody(cfg: Pick<DodoConfig, "products">, plan: CheckoutItem, email: string, returnUrl: string) {
  const productId = productFor(cfg.products, plan);
  if (!productId) throw new Error("product_unconfigured");
  return {
    product_cart: [{ product_id: productId, quantity: 1 }],
    customer: { email },
    return_url: returnUrl,
    // Lock the e-mail we match the plan to (UNVERIFIED that false makes it read-only on the hosted page).
    feature_flags: { allow_customer_editing_email: false },
    metadata: { plan },
    // Deliberately NO subscription_data (would override the product's 7-day card-required trial), NO confirm,
    // NO payment_method_id: the buyer enters the card on Dodo's page.
  };
}

export function dodoProvider(cfg: DodoConfig, fetchImpl: Fetch = fetch): PaymentProvider {
  const headers = { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json", accept: "application/json" };
  return {
    name: "dodo",
    offers: (item) => Boolean(productFor(cfg.products, item)),
    async createCheckout({ plan, email, returnUrl }): Promise<CheckoutResult> {
      if (!productFor(cfg.products, plan)) return { ok: false, reason: "upstream" };
      let res: Response;
      try {
        res = await fetchImpl(`${cfg.baseUrl}/checkouts`, { method: "POST", headers, body: JSON.stringify(checkoutBody(cfg, plan, email, returnUrl)), signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
      } catch { return { ok: false, reason: "upstream" }; }
      if (!res.ok) return { ok: false, reason: "upstream" };
      let j: unknown;
      try { j = await res.json(); } catch { return { ok: false, reason: "bad_response" }; }
      const url = safeDodoUrl(rec(j)?.checkout_url);
      return url ? { ok: true, url } : { ok: false, reason: "bad_response" };
    },
    async startNow(subscriptionId, at, trialEnd) {
      // PATCH /subscriptions/{id} { next_billing_date }: tried in test mode 12 Dec 2026 on a trial: Dodo charged the plan at that time,
      // sent the renewal webhooks, and the period restarted (fresh month). Dodo refuses a date in the past.
      // Never charge twice (review 12 Dec 2026): first read the subscription from Dodo and go on ONLY while its next billing date is still
      // the trial end we stored, it is active and not set to cancel. A second click, a late webhook or an already-renewed plan all fail
      // this check (the date has already moved), so nothing is sent.
      const end = Date.parse(trialEnd);
      if (!ID.test(subscriptionId) || !(at.getTime() > Date.now()) || !Number.isFinite(end)) return "refused";
      const url = `${cfg.baseUrl}/subscriptions/${encodeURIComponent(subscriptionId)}`;
      try {
        const g = await fetchImpl(url, { method: "GET", headers, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
        if (!g.ok) return "refused";
        const s = rec(await g.json());
        const next = typeof s?.next_billing_date === "string" ? Date.parse(s.next_billing_date) : NaN;
        if (s?.status !== "active" || s?.cancel_at_next_billing_date === true || !Number.isFinite(next) || Math.abs(next - end) > 5 * 60_000) return "refused";
      } catch { return "refused"; }
      try {
        const res = await fetchImpl(url, { method: "PATCH", headers, body: JSON.stringify({ next_billing_date: at.toISOString() }), signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
        return res.ok ? "started" : "refused";
      } catch { return "unknown"; } // sent, but no answer: it may have gone through
    },
    async createPortal(customerId, returnUrl) {
      if (!ID.test(customerId)) return null;
      try {
        const q = new URLSearchParams({ return_url: returnUrl });
        const res = await fetchImpl(`${cfg.baseUrl}/customers/${encodeURIComponent(customerId)}/customer-portal/session?${q}`, { method: "POST", headers, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
        if (!res.ok) return null;
        return safeDodoUrl(rec(await res.json())?.link); // UNVERIFIED field name `link`
      } catch { return null; }
    },
    verifyWebhook: (raw, h, now) => verifyDodoSignature(raw, h, cfg.webhookKey, now),
    parseWebhook: (json, eventId) => mapDodoEvent(json, eventId, cfg.products),
  };
}
