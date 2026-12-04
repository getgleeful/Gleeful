import type { Metadata } from "next";
import PlanPicker from "@/components/landing/PlanPicker";
import { productCatalog } from "@/lib/billing/catalog";

export const metadata: Metadata = { title: "Pricing · Gleeful", description: "Gleeful prices at launch, in US dollars. Payments are not switched on yet." };

/**
 * One plans implementation (PlanPicker, shared with the landing). Only offers what can be bought: the Annual switch and the
 * hour packs appear when their products are configured (productCatalog). `?billing=annual` opens on Annual.
 */
export default async function Pricing({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  const catalog = productCatalog();
  const initial = (await searchParams)?.billing === "annual" ? "year" : "month";
  return (
    <div className="lp">
      <header className="lp-nav"><a className="lp-mark" href="/">gleeful</a><nav aria-label="Main"><a href="/faq">FAQ</a><a href="/sign-in">Sign in</a></nav><a className="lp-btn lp-btn-nav" href="/">Try free</a></header>
      <main className="lp-section lp-pricing" style={{ paddingTop: 120 }}>
        <div className="lp-wrap">
          <h1 className="lp-h2">Prices at launch.</h1>
          <p className="lp-lede">One price in every country, in US dollars. At launch every plan starts with a 7-day free trial. Card required; you are charged on day 8 unless you cancel, and you can cancel any time.</p>
          <PlanPicker catalog={catalog} initial={initial} headingLevel={2} />
          <p className="lp-join-alt"><a href="/faq">Questions?</a></p>
        </div>
      </main>
    </div>
  );
}
