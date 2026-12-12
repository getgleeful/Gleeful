import { HOURS_ESTIMATE_NOTE, PLANS, TRIAL_DAYS, annualSavingPercent, TOPUP_PACKS, type BillingInterval, type PlanId, type TopupPack } from "@/lib/billing/plans";
import { TASTE_MAX_TURNS } from "@/lib/taste/protocol";
import { Icon } from "./icons";
import Cutout from "./Cutout";
import { TRIAL_CAP, TRIAL_MONEY, TRIAL_MONEY_YEAR } from "./scenes";
import { TrialCta } from "./AccountLinks";
import { topupHref } from "@/lib/billing/links";

/**
 * The plans block, ONE implementation and ONE look for the landing's plans beat and /pricing (founder, 4 Dec 2026, target mockup):
 * a dark Monthly / Annual pill, two big cards (Solo warm cream, Family soft mint) with Leo leaning on Solo and Mia on Family, the
 * hours line, "Need extra hours?" for the packs, and a dark trial bar with the button and the card-required line.
 * - Only offers what can be bought: the caller passes the product catalog (src/lib/billing/catalog.ts, server-only), so the
 *   Annual switch, annual prices and the top-up packs appear only when their Dodo products are configured.
 * - The switch is two native radio buttons and CSS (:has): works with no JavaScript and by keyboard. Monthly by default;
 *   /pricing?billing=annual starts on Annual. Each card has BOTH prices in its text when annual exists (the chosen one large).
 * - Numbers come only from src/lib/billing/plans.ts. No launch-status words (founder, 4 Dec 2026).
 */
export type Catalog = { soloAnnual: boolean; familyAnnual: boolean; topup5: boolean; topup10: boolean };
export const NO_EXTRAS: Catalog = { soloAnnual: false, familyAnnual: false, topup5: false, topup10: false };

export const HOURS_LINE = "Hours reset every month, on annual plans too.";
const NAME: Record<PlanId, string> = { solo: "Solo", family: "Family" };
const BADGE: Record<PlanId, string> = { solo: "1 child", family: `Up to ${PLANS.family.maxChildren} kids` };
const HOURS: Record<PlanId, [string, string]> = {
  solo: [`Up to ${Math.round(PLANS.solo.monthlyMinutes / 60)} hours`, "with the tutor every month"],
  family: [`Up to ${Math.round(PLANS.family.monthlyMinutes / 60)} hours`, "shared every month"],
};

/** "stage": the landing (cut-outs load lazily, a link back to the free tries); "page": /pricing (cut-outs load first, they are above the fold). */
export default function PlanPicker({ id = "bill", catalog = NO_EXTRAS, initial = "month", headingLevel = 3, pricingLink = false, variant = "page" }: {
  id?: string; catalog?: Catalog; initial?: BillingInterval; headingLevel?: 2 | 3; pricingLink?: boolean; variant?: "page" | "stage";
}) {
  const hasAnnual = (plan: PlanId) => (plan === "solo" ? catalog.soloAnnual : catalog.familyAnnual);
  const annualOn = catalog.soloAnnual || catalog.familyAnnual;
  const year = annualOn && initial === "year";
  const packs = (["topup5", "topup10"] as const).filter((p: TopupPack) => catalog[p]);
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className={`lp-bill lp-bill-${variant}`} data-testid="plan-picker">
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
            <article key={plan} className={`lp-plan2 lp-plan2-${plan}`} data-testid={`plan-${plan}`}>
              <Cutout who={plan === "solo" ? "leo" : "mia"} eager={variant === "page"} />
              <div className="lp-plan2-top">
                <H className="lp-plan2-name">{NAME[plan]}</H>
                <span className="lp-plan2-badge"><span className="lp-dot2" aria-hidden="true" />{BADGE[plan]}</span>
              </div>
              <p className={a ? "lp-plan2-price lp-when-m" : "lp-plan2-price"}><span className="lp-cur">US$</span><span className="lp-num">{m}</span><span className="lp-per"> a month</span></p>
              {a && <p className="lp-plan2-price lp-when-y"><span className="lp-cur">US$</span><span className="lp-num">{y}</span><span className="lp-per"> a year</span></p>}
              <p className={a ? "lp-plan2-alt lp-when-m" : "lp-plan2-alt"}>{a ? `Billed monthly. Or US$${y} a year, about ${off}% off.` : "Billed monthly."}</p>
              {a && <p className="lp-plan2-alt lp-when-y">{`Billed yearly. Monthly: US$${m}. About ${off}% off.`}</p>}
              <p className="lp-plan2-who"><Icon name="check" size={18} /><span><b>{HOURS[plan][0]}</b> {HOURS[plan][1]}</span></p>
            </article>
          );
        })}
      </div>
      <div className="lp-notes">
        <p className="lp-bill-fine">{HOURS_LINE}</p>
        {packs.length > 0 && (
          <div className="lp-extra2" data-testid="pricing-packs">
            <p className="lp-extra2-h">Need extra hours?</p>
            {/* Straight to checkout (Kiko, 12 Dec 2026). /api/checkout decides: a paid plan goes to Dodo's checkout; signed out goes to
                sign-in; anyone else lands on the parent page, which says what they can buy. Same-origin link, no script. */}
            <div className="lp-extra2-row">
              {packs.map((p) => (
                <a key={p} className={`lp-extra2-btn${p === "topup10" ? " lp-extra2-best" : ""}`} href={topupHref(p)} data-testid={`buy-${p}`}>
                  <b>{TOPUP_PACKS[p].minutes / 60} extra hours</b><span>US${TOPUP_PACKS[p].priceUsd}{p === "topup10" ? " · best value" : ""}</span>
                </a>
              ))}
            </div>
            <p className="lp-extra2-fine">{`For paid plans. Extra hours end when your monthly hours reset. ${HOURS_ESTIMATE_NOTE}`}</p>
          </div>
        )}

      </div>
      <div className="lp-trial2" data-testid="trial-box">
        <p className="lp-trial-h">{`Start with ${TRIAL_DAYS} days free, ${TRIAL_CAP}.`}</p>
        <p className={annualOn ? "lp-trial-note lp-when-m" : "lp-trial-note"} data-testid="trial-note"><Icon name="lock" size={16} /> {TRIAL_MONEY}</p>
        {annualOn && <p className="lp-trial-note lp-when-y" data-testid="trial-note-year"><Icon name="lock" size={16} /> {TRIAL_MONEY_YEAR}</p>}
        <TrialCta className="lp-btn lp-btn-sun lp-cta" testid="scene-trial"> <Icon name="arrowRight" size={18} /></TrialCta>
        {variant === "stage" && <p className="lp-trial-fine lp-when-live"><a href="#beat-hello">{`Or ask Leo or Mia ${TASTE_MAX_TURNS} questions free first`}</a></p>}
      </div>
      {pricingLink && variant !== "stage" && <p className="lp-trial-fine"><a href="/pricing">Full pricing</a></p>}
    </div>
  );
}
