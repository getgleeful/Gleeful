export type CheckoutPlan = "solo" | "family";
export const isCheckoutPlan = (p: unknown): p is CheckoutPlan => p === "solo" || p === "family";
/** The plan buttons: `/api/checkout?plan=solo&interval=year`. Monthly is the default and has no interval parameter. */
export const planHref = (plan: CheckoutPlan, interval: "month" | "year") => interval === "year" ? `/api/checkout?plan=${plan}&interval=year` : `/api/checkout?plan=${plan}`;
/** The top-up buttons (same-origin hop, like the plans). */
export const topupHref = (pack: "topup5" | "topup10") => `/api/checkout?plan=${pack}`;
/** Reads /api/checkout's query into what to sell. `plan=topup` is the old name of the 5-hour pack. Null = not sold. */
export function checkoutItemFrom(plan: string | null, interval: string | null): "solo" | "family" | "solo_annual" | "family_annual" | "topup5" | "topup10" | null {
  if (plan === "topup" || plan === "topup5") return interval === null ? "topup5" : null;
  if (plan === "topup10") return interval === null ? "topup10" : null;
  if (!isCheckoutPlan(plan)) return null;
  if (interval === null || interval === "month") return plan;
  return interval === "year" ? (plan === "solo" ? "solo_annual" : "family_annual") : null;
}
/** Where a top-up checkout sends the parent back to (not the subscription "confirming" marker). */
export const topupReturnUrl = (site: string) => `${site}/parent?billing=topup`;
/** Same-origin hop the parent page links to: the server creates the hosted checkout, counts the click, then redirects. */
export const checkoutHref = (plan: CheckoutPlan) => `/api/checkout?plan=${plan}`;
/** Same-origin hop to the payment provider's customer portal (manage card, cancel). */
export const portalHref = "/api/billing/portal";
/** Where checkout sends the parent back to. Only this marker shows "Confirming" on the parent page. */
export const returnUrl = (site: string) => `${site}/parent?billing=return`;
/** Where the customer portal sends the parent back to. Its own marker: coming back from the portal never means "confirming a purchase". */
export const portalReturnUrl = (site: string) => `${site}/parent?billing=portal`;
/** Only the checkout marker means "just bought, the webhook may not have arrived yet". */
export const isCheckoutReturn = (billing: unknown) => billing === "return";
