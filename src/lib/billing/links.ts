export type CheckoutPlan = "solo" | "family";
export const isCheckoutPlan = (p: unknown): p is CheckoutPlan => p === "solo" || p === "family";
/** Same-origin hop the parent page links to: the server creates the hosted checkout, counts the click, then redirects. */
export const checkoutHref = (plan: CheckoutPlan) => `/api/checkout?plan=${plan}`;
/** Same-origin hop to the payment provider's customer portal (manage card, cancel). */
export const portalHref = "/api/billing/portal";
/** Where checkout and the portal send the parent back to (a page that exists). */
export const returnUrl = (site: string) => `${site}/parent?billing=return`;
