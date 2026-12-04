import { ANNUAL_PRICE_USD, PLANS, TOPUPS, type PlanId } from "@/lib/billing/plans";

/**
 * Monthly / Annual plans (founder, 4 Dec 2026), used on the landing ("What does it cost?") and /pricing.
 * The switch is two native radio buttons and CSS (:has), so it works with no JavaScript and by keyboard (arrow keys).
 * Monthly is the default. Each card ALWAYS shows both prices: the chosen one large, the other on the line below, so a
 * browser without :has, or a visitor who never touches the switch, still sees both.
 * All numbers come from src/lib/billing/plans.ts.
 */
const pct = (id: PlanId) => Math.round((1 - ANNUAL_PRICE_USD[id] / (PLANS[id].priceUsd * 12)) * 100);
export const PLAN_ROWS = (["solo", "family"] as const).map((id) => ({
  id,
  name: id === "solo" ? "Solo" : "Family",
  who: id === "solo" ? "For one child." : `For up to ${PLANS.family.maxChildren} children.`,
  month: PLANS[id].priceUsd,
  year: ANNUAL_PRICE_USD[id],
  off: pct(id),
  hours: Math.round(PLANS[id].monthlyMinutes / 60),
}));
export const TOPUP_LINE = `Need more? Add ${TOPUPS.map((t) => `${t.hours} hours for US$${t.usd}`).join(" or ")}.`;
export const HOURS_LINE = "Hours reset every month, on annual plans too.";

export default function PlanPicker({ id = "bill" }: { id?: string }) {
  return (
    <div className="lp-bill" data-testid="plan-picker">
      <fieldset className="lp-bill-seg">
        <legend className="lp-sr">Pay monthly or yearly</legend>
        <input className="lp-bill-r" type="radio" name={id} id={`${id}-m`} value="monthly" defaultChecked data-testid="bill-monthly" />
        <label htmlFor={`${id}-m`}>Monthly</label>
        <input className="lp-bill-r lp-bill-y" type="radio" name={id} id={`${id}-y`} value="annual" data-testid="bill-annual" />
        <label htmlFor={`${id}-y`}>Annual</label>
      </fieldset>
      <div className="lp-plans2">
        {PLAN_ROWS.map((p) => (
          <article key={p.id} className="lp-plan2" data-testid={`plan-${p.id}`}>
            <h3>{p.name}</h3>
            <p className="lp-plan2-price lp-when-m"><span>US${p.month}</span> a month</p>
            <p className="lp-plan2-price lp-when-y"><span>US${p.year}</span> a year</p>
            <p className="lp-plan2-alt lp-when-m">or US${p.year} a year, about {p.off}% less</p>
            <p className="lp-plan2-alt lp-when-y">Monthly: US${p.month}. Save about {p.off}%.</p>
            <p className="lp-plan2-who">{p.who} Up to {p.hours} hours a month with the tutor.</p>
          </article>
        ))}
      </div>
      <p className="lp-bill-fine">{HOURS_LINE} {TOPUP_LINE}</p>
    </div>
  );
}
