import type { Metadata } from "next";
import PlanPicker from "@/components/landing/PlanPicker";

export const metadata: Metadata = { title: "Pricing · Gleeful", description: "Gleeful prices at launch, in US dollars. Payments are not switched on yet." };

export default function Pricing() {
  return (
    <div className="lp">
      <header className="lp-nav"><a className="lp-mark" href="/">gleeful</a><nav aria-label="Main"><a href="/faq">FAQ</a><a href="/sign-in">Sign in</a></nav><a className="lp-btn lp-btn-nav" href="/">Try free</a></header>
      <main className="lp-section lp-pricing" style={{ paddingTop: 120 }}>
        <div className="lp-wrap">
          <h1 className="lp-h2">Prices at launch.</h1>
          <p className="lp-lede">One price in every country, in US dollars, monthly or yearly. At launch: a 7-day free trial with a card, charged on day 8 unless you cancel. Cancel any time. Payments aren&apos;t switched on yet, so nothing is charged today.</p>
          <PlanPicker />
          <p className="lp-join-alt"><a href="/sign-in">Start the 7-day free trial</a> · <a href="/faq">Questions?</a></p>
        </div>
      </main>
    </div>
  );
}
