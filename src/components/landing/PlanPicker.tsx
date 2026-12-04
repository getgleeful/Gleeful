import { HOURS_ESTIMATE_NOTE, PLANS, annualSavingPercent, topupPackLabel, type BillingInterval, type PlanId, type TopupPack } from "@/lib/billing/plans";
import { Icon } from "./icons";
import { PAYMENTS_OFF_LINE, TRIAL_LINE, TRIAL_LINE_YEAR } from "./scenes";

/**
 * The plans block, ONE implementation for the landing ("What does it cost?") and /pricing (founder, 4 Dec 2026).
 * - Only offers what can be bought: the caller passes the product catalog (src/lib/billing/catalog.ts, server-only), so the
 *   Annual switch, annual prices and the top-up packs appear only when their Dodo products are configured.
 * - The switch is two native radio buttons and CSS (:has): works with no JavaScript and by keyboard. Monthly by default;
 *   /pricing?billing=annual starts on Annual. Each card shows BOTH prices when annual exists (the chosen one large, the
 *   other on the line below), so a browser without :has still shows both.
 * - The trial line follows the switch: "then from US$29 a month" or "then from US$300 a year", always "Card required".
 * Numbers come only from src/lib/billing/plans.ts.
 */
export type Catalog = { soloAnnual: boolean; familyAnnual: boolean; topup5: boolean; topup10: boolean };
export const NO_EXTRAS: Catalog = { soloAnnual: false, familyAnnual: false, topup5: false, topup10: false };

export const HOURS_LINE = "Hours reset every month, on annual plans too.";
const NAME: Record<PlanId, string> = { solo: "Solo", family: "Family" };
const WHO: Record<PlanId, string> = { solo: "For one child.", family: `For up to ${PLANS.family.maxChildren} children.` };

export default function PlanPicker({ id = "bill", catalog = NO_EXTRAS, initial = "month", headingLevel = 3, pricingLink = false }: {
  id?: string; catalog?: Catalog; initial?: BillingInterval; headingLevel?: 2 | 3; pricingLink?: boolean;
}) {
  const hasAnnual = (plan: PlanId) => (plan === "solo" ? catalog.soloAnnual : catalog.familyAnnual);
  const annualOn = catalog.soloAnnual || catalog.familyAnnual;
  const year = annualOn && initial === "year";
  const packs = (["topup5", "topup10"] as const).filter((p: TopupPack) => catalog[p]);
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className="lp-bill" data-testid="plan-picker">
      {annualOn && (
        <fieldset className="lp-bill-seg" data-testid="pricing-toggle">
          <legend className="lp-sr">Pay monthly or yearly</legend>
          <input className="lp-bill-r" type="radio" name={id} id={`${id}-m`} value="monthly" defaultChecked={!year} data-testid="bill-monthly" />
          <label htmlFor={`${id}-m`}>Monthly</label>
          <input className="lp-bill-r lp-bill-y" type="radio" name={id} id={`${id}-y`} value="annual" defaultChecked={year} data-testid="bill-annual" />
          <label htmlFor={`${id}-y`}>Annual</label>
        </fieldset>
      )}
      <div className="lp-plans2">
        {(["solo", "family"] as const).map((plan) => {
          const m = PLANS[plan].priceUsd, y = PLANS[plan].annualUsd, off = annualSavingPercent(plan), a = hasAnnual(plan);
          return (
            <article key={plan} className="lp-plan2" data-testid={`plan-${plan}`}>
              <H className="lp-plan2-name">{NAME[plan]}</H>
              <p className={a ? "lp-plan2-price lp-when-m" : "lp-plan2-price"}><span>{`US$${m}`}</span> a month</p>
              {a && <p className="lp-plan2-price lp-when-y"><span>{`US$${y}`}</span> a year</p>}
              {a && <p className="lp-plan2-alt lp-when-m">{`or US$${y} a year, about ${off}% off`}</p>}
              {a && <p className="lp-plan2-alt lp-when-y">{`Monthly: US$${m}. About ${off}% off.`}</p>}
              <p className="lp-plan2-who">{`${WHO[plan]} Up to ${Math.round(PLANS[plan].monthlyMinutes / 60)} hours a month with the tutor.`}</p>
            </article>
          );
        })}
      </div>
      {(annualOn || packs.length > 0) && (
        <p className="lp-bill-fine">
          {annualOn ? `${HOURS_LINE} ` : ""}
          {packs.length > 0 && <span data-testid="pricing-packs">{`Paid plans can add ${packs.map(topupPackLabel).join(" or ")}. Unused extra hours end when that month's hours reset. ${HOURS_ESTIMATE_NOTE}`}</span>}
        </p>
      )}
      <div className="lp-trial2" data-testid="trial-box">
        <a className="lp-btn lp-btn-ink" href="/sign-in" data-testid="scene-trial">Start 7-day free trial</a>
        <p className={annualOn ? "lp-trial-note lp-when-m" : "lp-trial-note"} data-testid="trial-note"><Icon name="lock" size={16} /> {TRIAL_LINE}</p>
        {annualOn && <p className="lp-trial-note lp-when-y" data-testid="trial-note-year"><Icon name="lock" size={16} /> {TRIAL_LINE_YEAR}</p>}
        <p className="lp-trial-fine">{PAYMENTS_OFF_LINE}{pricingLink && <> <a href="/pricing">Full pricing</a></>}</p>
      </div>
    </div>
  );
}
