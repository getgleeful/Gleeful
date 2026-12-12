import "server-only";
import { paymentsMode } from "@/lib/billing/config";
import { annualReady, pgStore } from "@/lib/billing/store";
import { HOURS_ESTIMATE_NOTE, PLANS, TOPUP_MAX_PER_WINDOW, decide, TRIAL_DAYS, TRIAL_MINUTES, annualSavingPercent, topupOffer, topupPackLabel, canStartNow, type BillingInterval, type TopupOffer, type TopupPack } from "@/lib/billing/plans";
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
export default async function BillingSection({ email, justReturned = false, topupReturned = false, interval = "month", startNote = null }: { email: string | null; justReturned?: boolean; topupReturned?: boolean; interval?: BillingInterval; startNote?: "starting" | "failed" | "unknown" | null }) {
  const mode = paymentsMode();
  if (mode === "off") return null;
  let body: ReturnType<typeof summarize> | null = null;
  let hasSub = false;
  let canUse = false; // a plan or trial with time left: show the way into a lesson
  let offer: Offer = "none";
  let topup: TopupOffer = "none";
  let bar: UsageBar | null = null;
  let startNow = false; // a trial with its 2 hours used: offer to start the plan today (Kiko, 12 Dec 2026)
  let planName = "";
  let yearly = false;
  if (email) {
    try {
      const { sub, usedTurns } = await pgStore.lookup(email);
      body = summarize(sub, usedTurns, new Date());
      hasSub = sub !== null;
      canUse = sub !== null && decide(sub, usedTurns, new Date()).allowed;
      offer = offerFor(sub, body, justReturned);
      topup = topupOffer(sub, usedTurns, new Date());
      bar = usageBar(sub, usedTurns, new Date());
      startNow = startNote !== "starting" && startNote !== "unknown" && canStartNow(sub, usedTurns, new Date());
      planName = sub ? (sub.plan === "family" ? "Family" : "Solo") : "";
      yearly = sub?.interval === "year";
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
  const paidOnly = offer === "paid";
  const pickHeading = paidOnly ? "Choose a plan (no new free trial)" : "Pick your plan";
  // An annual plan's price per month, in words: exact when it divides evenly (US$25), otherwise rounded with "about".
  const perMonth = (plan: "solo" | "family") => { const m = PLANS[plan].annualUsd / 12; return Number.isInteger(m) ? `US$${m}` : `About US$${Math.round(m)}`; };
  const hours = (plan: "solo" | "family") => Math.round(PLANS[plan].monthlyMinutes / 60);
  // What each plan includes: numbers from plans.ts only, nothing that is not measured or enforced by the billing code.
  const includes: Record<"solo" | "family", string[]> = {
    solo: ["1 child", `Up to ${hours("solo")} hours with the tutor every month`, "Leo or Mia, your child picks each lesson", "Cancel any time"],
    family: [`Up to ${PLANS.family.maxChildren} children`, `Up to ${hours("family")} hours every month, shared`, "Leo or Mia, each child picks", "Cancel any time"],
  };
  if (topupOn) { includes.solo.push("Add extra hours if you run out"); includes.family.push("Add extra hours if you run out"); }
  return (
    <section aria-labelledby="plan-h" data-testid="billing">
      {canUse && (
        // The first thing a parent sees once a trial or plan is on (right after paying too): the way into a lesson.
        <div className="pa-ready" data-testid="ready">
          <p className="pa-ready-h">{justReturned ? "You're in. The classroom is ready." : "The classroom is ready."}</p>
          <p className="pa-ready-sub">Leo and Mia are waiting. Hand the device to your child and press the button.</p>
          <a className="pa-cta" href="/learn" data-testid="go-learn">Go to the classroom</a>
        </div>
      )}
      <h2 id="plan-h">Plan and time</h2>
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
          {startNote === "starting" && (
            <p role="status" data-testid="start-now-starting">Your plan is starting. Dodo Payments charges your card in the next couple of minutes, then your fresh hours appear here. Refresh this page in a few minutes.</p>
          )}
          {startNote === "unknown" && (
            <p role="status" data-testid="start-now-unknown">We asked Dodo Payments to start your plan but didn&apos;t hear back. It may still go through: please don&apos;t press the button again. Refresh this page in a few minutes.</p>
          )}
          {startNote === "failed" && (
            <p role="alert" data-testid="start-now-failed">We couldn&apos;t start your plan from here, and nothing new was charged. If it is already starting, it shows here in a few minutes. Otherwise please try again later, or keep your trial: it turns into your plan on its own when it ends.</p>
          )}
          {startNow && (
            <div className="pa-ready" data-testid="start-now">
              <p className="pa-ready-h">Your 2 free trial hours are used up.</p>
              <p className="pa-ready-sub">{(() => {
                const p = PLANS[planName === "Family" ? "family" : "solo"];
                // Annual trials pay the annual price (review 12 Dec 2026): the words follow the plan the parent actually chose.
                const price = yearly ? `US$${p.annualUsd}, then yearly` : `US$${p.priceUsd}, then monthly`;
                return `Start your ${planName} plan now instead of waiting for the trial to end. Your card is charged today (${price}), and your child gets a fresh ${Math.round(p.monthlyMinutes / 60)} hours right away.`;
              })()}</p>
              <form action="/api/billing/start-now" method="post">
                <button type="submit" className="pa-cta" data-testid="start-now-btn">Start my plan now</button>
              </form>
            </div>
          )}
          {offer === "confirming" && (
            // Back from Dodo's checkout before its webhook arrived: no buy buttons, so nobody pays twice.
            <p role="status" data-testid="billing-confirming">Confirming with Dodo Payments. Refresh this page in a minute. <a href="/parent" data-testid="billing-show-plans">Still not updated after a few minutes? Show plans</a></p>
          )}
          {(offer === "trial" || offer === "paid") && (
            <>
              {offer === "paid"
                ? <p className="fine">You have had a plan before, so there is no new free trial: the live AI teacher starts once your first payment goes through. Checkout is on Dodo Payments&apos; secure page, for this e-mail: <b>{email}</b>.</p>
                : <p className="fine">Checkout is on Dodo Payments&apos; secure page, for this e-mail: <b>{email}</b>.</p>}
              {annualOn && (
                <p className="interval-toggle" data-testid="interval-toggle">
                  <a href="/parent#plan-h" aria-current={shown === "month" ? "true" : undefined}>Monthly</a>{" · "}
                  <a href="/parent?interval=year#plan-h" aria-current={shown === "year" ? "true" : undefined}>Annual <span className="pa-save">Save up to {Math.max(annualSavingPercent("solo"), annualSavingPercent("family"))}%</span></a>
                </p>
              )}
              {sells("solo") || sells("family") ? (
                <>
                  <h3 className="pa-pick-h">{pickHeading}</h3>
                  <div className="pa-plans" data-testid="billing-buy">
                    {(["solo", "family"] as const).filter(sells).map((plan) => (
                      <article key={plan} className={`pa-plan pa-plan-${plan}`} data-testid={`buy-${plan}`}>
                        <h4>{plan === "solo" ? "Solo" : "Family"}{shown === "year" && <span className="pa-save" data-testid={`save-${plan}`}>Save {annualSavingPercent(plan)}%</span>}</h4>
                        <p className="pa-plan-for">{plan === "solo" ? "For one child" : "For brothers and sisters"}</p>
                        <p className="pa-price"><span className="pa-num">US${shown === "year" ? PLANS[plan].annualUsd : PLANS[plan].priceUsd}</span><span className="pa-per">{shown === "year" ? " a year" : " a month"}</span></p>
                        <p className="fine">{shown === "year" ? <><b>{perMonth(plan)} a month</b>, instead of US${PLANS[plan].priceUsd}. Billed once a year.</> : "Billed monthly."}{paidOnly ? "" : ` ${TRIAL_DAYS} days free first.`}</p>
                        <a className={plan === "solo" ? "pa-cta" : "pa-cta pa-cta-2"} href={planHref(plan, shown)} rel="noopener">{paidOnly ? `Choose ${plan === "solo" ? "Solo" : "Family"}` : "Start 7-day free trial"}</a>
                        <ul className="pa-inc">{includes[plan].map((x) => <li key={x}>{x}</li>)}</ul>
                      </article>
                    ))}
                  </div>
                  {!paidOnly && <p className="fine" data-testid="trial-terms">The free trial lasts {TRIAL_DAYS} days and includes up to {TRIAL_MINUTES / 60} hours with the tutor. Your card is charged on day {TRIAL_DAYS + 1} unless you cancel before then.</p>}
                </>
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
