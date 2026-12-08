import "server-only";
import { paymentsMode } from "@/lib/billing/config";
import { annualReady, pgStore } from "@/lib/billing/store";
import { HOURS_ESTIMATE_NOTE, TOPUP_MAX_PER_WINDOW, planPriceLabel, topupOffer, topupPackLabel, type BillingInterval, type TopupOffer, type TopupPack } from "@/lib/billing/plans";
import { offerFor, summarize, type Offer } from "@/lib/billing/summary";
import { activeProvider } from "@/lib/billing/active";
import { planHref, portalHref, topupHref } from "@/lib/billing/links";
import { usageBar, type UsageBar } from "@/lib/billing/usage";
import UsageMeter from "@/components/UsageMeter";

const TOPUP_NOTE = "Adds the hours to this month. Unused top-up hours end when this month's hours reset.";

/** The top-up pick: one link per configured pack (5 h, 10 h best value). Plain links, no script. */
function TopupPick({ packs, testId }: { packs: TopupPack[]; testId: string }) {
  return (
    <div data-testid={testId}>
      <p className="topup-pick">
        {packs.map((p) => <a key={p} className="ghost" href={topupHref(p)} rel="noopener" data-testid={`topup-${p}`}>{topupPackLabel(p)}</a>)}
      </p>
      <p className="fine">{TOPUP_NOTE} {HOURS_ESTIMATE_NOTE} One-time payment on Dodo Payments&apos; secure page.</p>
    </div>
  );
}

/** Parent-area plan and usage. Renders nothing while PAYMENTS_MODE is off. Server component: no billing data reaches the browser except these words. */
export default async function BillingSection({ email, justReturned = false, topupReturned = false, interval = "month" }: { email: string | null; justReturned?: boolean; topupReturned?: boolean; interval?: BillingInterval }) {
  const mode = paymentsMode();
  if (mode === "off") return null;
  let body: ReturnType<typeof summarize> | null = null;
  let hasSub = false;
  let offer: Offer = "none";
  let topup: TopupOffer = "none";
  let bar: UsageBar | null = null;
  if (email) {
    try {
      const { sub, usedTurns } = await pgStore.lookup(email);
      body = summarize(sub, usedTurns, new Date());
      hasSub = sub !== null;
      offer = offerFor(sub, body, justReturned);
      topup = topupOffer(sub, usedTurns, new Date());
      bar = usageBar(sub, usedTurns, new Date());
    } catch { body = null; }
  }
  // The buttons go through /api/checkout (same site), which creates the Dodo checkout for this e-mail and redirects to it.
  const provider = activeProvider();
  const connected = provider !== null;
  const packs = (["topup5", "topup10"] as const).filter((p) => provider?.offers(p));
  const topupOn = packs.length > 0;
  // At 80% used or more, the top-up pick sits right next to the bar (paid plans only; topupOffer is "none" on trials).
  const topupNearBar = topupOn && bar !== null && bar.fraction >= 0.8 && (topup === "available" || topup === "prominent");
  const annualOn = Boolean(provider?.offers("solo_annual") || provider?.offers("family_annual")) && (await annualReady());
  const shown: BillingInterval = annualOn ? interval : "month";
  const sells = (plan: "solo" | "family") => connected && provider!.offers(shown === "year" ? (plan === "solo" ? "solo_annual" : "family_annual") : plan);
  const portal = connected && hasSub ? portalHref : null;
  const cta = offer === "paid" ? "Choose a plan (no new free trial)" : "Start 7-day free trial";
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
          {bar && (
            <>
              <UsageMeter fraction={bar.fraction} level={bar.level} label={bar.label} status={bar.status} testId="usage-bar" />
              {topupNearBar && <TopupPick packs={packs} testId="topup-near-bar" />}
              <p className="fine" data-testid="usage-estimate-note">Hours are estimated from lesson activity.</p>
            </>
          )}
          {offer === "confirming" && (
            // Back from Dodo's checkout before its webhook arrived: no buy buttons, so nobody pays twice.
            <p role="status" data-testid="billing-confirming">Confirming with Dodo Payments. Refresh this page in a minute. <a href="/parent" data-testid="billing-show-plans">Still not updated after a few minutes? Show plans</a></p>
          )}
          {(offer === "trial" || offer === "paid") && (
            <>
              {offer === "paid"
                ? <p className="fine">You have had a plan before, so there is no new free trial: the live AI teacher starts once your first payment goes through. Checkout is on Dodo Payments&apos; secure page, for this e-mail: <b>{email}</b>.</p>
                : <p className="fine">Checkout is on Dodo Payments&apos; secure page, for this e-mail: <b>{email}</b>. A card is needed to start the 7-day free trial; you are charged on day 8 unless you cancel.</p>}
              {annualOn && (
                <p className="interval-toggle" data-testid="interval-toggle">
                  <a href="/parent#plan-h" aria-current={shown === "month" ? "true" : undefined}>Monthly</a>{" · "}
                  <a href="/parent?interval=year#plan-h" aria-current={shown === "year" ? "true" : undefined}>Annual</a>
                </p>
              )}
              {sells("solo") || sells("family") ? (
                <p data-testid="billing-buy">
                  {sells("solo") && <a className="pa-cta" href={planHref("solo", shown)} rel="noopener">{cta} · Solo · {planPriceLabel("solo", shown)}</a>}{" "}
                  {sells("family") && <a className="pa-cta pa-cta-2" href={planHref("family", shown)} rel="noopener">{cta} · Family · {planPriceLabel("family", shown)}</a>}
                </p>
              ) : <p className="fine">Checkout isn&apos;t connected yet.</p>}
              {shown === "year" && <p className="fine" data-testid="annual-note">Annual plans are billed once a year. Your hours still reset every month (Solo 10 h, Family 40 h a month).</p>}
            </>
          )}
          {topupOn && topupReturned && (
            <p role="status" data-testid="topup-confirming">Adding your extra hours. Refresh this page in a minute.</p>
          )}
          {topupOn && (topup === "available" || topup === "prominent") && !topupNearBar && (
            <div data-prominent={topup === "prominent" ? "true" : "false"}>
              {topup === "prominent" && <p className="warn">This month&apos;s time is used up. Add more hours to keep going today.</p>}
              <TopupPick packs={packs} testId="topup" />
            </div>
          )}
          {topupOn && topup === "limit" && <p className="fine" data-testid="topup-limit">You have added the most extra hours allowed this month ({TOPUP_MAX_PER_WINDOW} top-ups). Your hours reset with this month&apos;s allowance.</p>}
          {portal && <p><a href={portal} rel="noopener" data-testid="billing-portal">Manage billing or cancel (Dodo Payments)</a></p>}
        </>
      )}
    </section>
  );
}
