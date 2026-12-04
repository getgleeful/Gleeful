import type { Metadata } from "next";
import { AI_NOUN } from "@/components/landing/copy";
import { HOURS_ESTIMATE_NOTE, PLANS, annualSavingPercent, topupPackLabel } from "@/lib/billing/plans";
import { productCatalog } from "@/lib/billing/catalog";

export const metadata: Metadata = { title: "Pricing · Gleeful", description: "Gleeful prices at launch, in US dollars. Payments are not switched on yet." };

/** Monthly / Annual toggle: plain links (`?billing=annual`), no script. Prices come from the one place they live (plans.ts). */
export default async function Pricing({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  // Only offer what can be bought: the Annual switch and the packs appear when their products are configured.
  const cat = productCatalog();
  const annualOn = cat.soloAnnual || cat.familyAnnual;
  const annual = annualOn && (await searchParams)?.billing === "annual";
  const hasAnnual = (plan: "solo" | "family") => (plan === "solo" ? cat.soloAnnual : cat.familyAnnual);
  const packs = (["topup5", "topup10"] as const).filter((p) => cat[p]);
  const price = (plan: "solo" | "family") => annual && hasAnnual(plan)
    ? <><span className="lp-amt">US${PLANS[plan].annualUsd}</span> <span className="lp-per">a year — about {annualSavingPercent(plan)}% off</span></>
    : <><span className="lp-amt">US${PLANS[plan].priceUsd}</span> <span className="lp-per">a month</span></>;
  return (
    <div className="lp">
      <header className="lp-nav"><a className="lp-mark" href="/">gleeful</a><nav aria-label="Main"><a href="/faq">FAQ</a><a href="/sign-in">Sign in</a></nav><a className="lp-btn lp-btn-nav" href="/">Try free</a></header>
      <main className="lp-section lp-pricing" style={{ paddingTop: 120 }}>
        <div className="lp-wrap">
          <h1 className="lp-h2">Prices at launch.</h1>
          <p className="lp-lede">One price in every country, in US dollars. At launch: a 7-day free trial with a card, charged on day 8 unless you cancel. Cancel any time. Payments aren&apos;t switched on yet, so nothing is charged today.</p>
          {annualOn && (
            <p className="lp-toggle" data-testid="pricing-toggle">
              <a href="/pricing" aria-current={annual ? undefined : "true"}>Monthly</a> · <a href="/pricing?billing=annual" aria-current={annual ? "true" : undefined}>Annual</a>
            </p>
          )}
          <div className="lp-plans">
            <article className="lp-plan"><h2>Solo</h2><p className="lp-price">{price("solo")}</p><p>For one child. Up to 10 hours a month with the {AI_NOUN}.</p></article>
            <article className="lp-plan lp-plan-family"><h2>Family</h2><p className="lp-price">{price("family")}</p><p>For brothers and sisters. Up to 40 hours a month with the {AI_NOUN}, shared.</p></article>
          </div>
          {annual && <p className="lp-fine-note" data-testid="pricing-annual-note">Annual plans are billed once a year, compared with 12 monthly payments (Solo US${PLANS.solo.priceUsd * 12}, Family US${PLANS.family.priceUsd * 12}). The hours still reset every month.</p>}
          {packs.length > 0 && <p className="lp-fine-note" data-testid="pricing-packs">Need more time in a month? Paid plans can add {packs.map(topupPackLabel).join(" or ")}. Unused extra hours end when that month&apos;s hours reset. {HOURS_ESTIMATE_NOTE}</p>}
          <p className="lp-join-alt"><a href="/sign-in">Start the 7-day free trial</a> · <a href="/faq">Questions?</a></p>
        </div>
      </main>
    </div>
  );
}
