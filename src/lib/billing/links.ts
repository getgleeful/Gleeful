export type CheckoutPlan = "solo" | "family";
export const isCheckoutPlan = (p: unknown): p is CheckoutPlan => p === "solo" || p === "family";
/** What /api/checkout sells: a plan, or the one-time top-up. */
export const isCheckoutItem = (p: unknown): p is CheckoutPlan | "topup" => isCheckoutPlan(p) || p === "topup";
/** The top-up button (same-origin hop, like the plans). */
export const topupHref = "/api/checkout?plan=topup";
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
