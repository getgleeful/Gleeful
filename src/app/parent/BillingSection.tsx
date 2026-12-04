import "server-only";
import { paymentsMode } from "@/lib/billing/config";
import { pgStore } from "@/lib/billing/store";
import { PLANS } from "@/lib/billing/plans";
import { offerFor, summarize, type Offer } from "@/lib/billing/summary";
import { activeProvider } from "@/lib/billing/active";
import { checkoutHref, portalHref } from "@/lib/billing/links";

/** Parent-area plan and usage. Renders nothing while PAYMENTS_MODE is off. Server component: no billing data reaches the browser except these words. */
export default async function BillingSection({ email, justReturned = false }: { email: string | null; justReturned?: boolean }) {
  const mode = paymentsMode();
  if (mode === "off") return null;
  let body: ReturnType<typeof summarize> | null = null;
  let hasSub = false;
  let offer: Offer = "none";
  if (email) {
    try {
      const { sub, usedTurns } = await pgStore.lookup(email);
      body = summarize(sub, usedTurns, new Date());
      hasSub = sub !== null;
      offer = offerFor(sub, body, justReturned);
    } catch { body = null; }
  }
  // The buttons go through /api/checkout (same site), which creates the Dodo checkout for this e-mail and redirects to it.
  const connected = activeProvider() !== null;
  const solo = connected ? checkoutHref("solo") : null;
  const family = connected ? checkoutHref("family") : null;
  const portal = connected && hasSub ? portalHref : null;
  return (
    <section aria-labelledby="plan-h" data-testid="billing">
      <h2 id="plan-h">Plan and time</h2>
      {mode === "sandbox" && <p className="warn" data-testid="billing-sandbox">Test mode: this is for testing the checkout. Only use test cards here.</p>}
      {!body ? (
        <p role="status" data-testid="billing-unavailable">{email ? "We can't check your plan right now, so the live AI teacher is paused. Please try again in a little while." : "Your account has no verified e-mail, so a plan can't be matched to it."}</p>
      ) : (
        <>
          <h3 data-testid="billing-headline">{body.headline}</h3>
          <p data-testid="billing-detail">{body.detail}</p>
          {offer === "confirming" && (
            // Back from Dodo's checkout before its webhook arrived: no buy buttons, so nobody pays twice.
            <p role="status" data-testid="billing-confirming">Confirming with Dodo Payments. Refresh this page in a minute. <a href="/parent" data-testid="billing-show-plans">Still not updated after a few minutes? Show plans</a></p>
          )}
          {(offer === "trial" || offer === "paid") && (
            <>
              {offer === "paid"
                ? <p className="fine">You have had a plan before, so there is no new free trial: the live AI teacher starts once your first payment goes through. Checkout is on Dodo Payments&apos; secure page, for this e-mail: <b>{email}</b>.</p>
                : <p className="fine">Checkout is on Dodo Payments&apos; secure page, for this e-mail: <b>{email}</b>. A card is needed to start the 7-day free trial; you are charged on day 8 unless you cancel.</p>}
              {solo || family ? (
                <p data-testid="billing-buy">
                  {solo && <a className="ghost" href={solo} rel="noopener">{offer === "paid" ? "Choose a plan (no new free trial)" : "Start 7-day free trial"} · Solo · US${PLANS.solo.priceUsd}/month</a>}{" "}
                  {family && <a className="ghost" href={family} rel="noopener">{offer === "paid" ? "Choose a plan (no new free trial)" : "Start 7-day free trial"} · Family · US${PLANS.family.priceUsd}/month</a>}
                </p>
              ) : <p className="fine">Checkout isn&apos;t connected yet.</p>}
            </>
          )}
          {portal && <p><a href={portal} rel="noopener" data-testid="billing-portal">Manage billing or cancel (Dodo Payments)</a></p>}
        </>
      )}
    </section>
  );
}
