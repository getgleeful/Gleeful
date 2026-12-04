import type { Metadata } from "next";
import PlanPicker from "@/components/landing/PlanPicker";
import PlanBackdrop from "@/components/landing/PlanBackdrop";
import { COST_H2 } from "@/components/landing/scenes";
import { productCatalog } from "@/lib/billing/catalog";
import { pageSeo } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: "Pricing",
  ...pageSeo("/pricing", "Pricing · Gleeful", "Gleeful prices in US dollars: a 7-day free trial with a card, then a monthly plan for one child or a family."),
};

/**
 * One plans implementation (PlanPicker, shared with the landing). Only offers what can be bought: the Annual switch and the
 * hour packs appear when their products are configured (productCatalog). `?billing=annual` opens on Annual.
 */
export default async function Pricing({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  const catalog = productCatalog();
  const initial = (await searchParams)?.billing === "annual" ? "year" : "month";
  return (
    <div className="lp lp-v2 lp-pricing-page">
      <header className="lp-nav"><a className="lp-logo" href="/"><img src="/brand/gleeful-wordmark-light.svg" alt="Gleeful home" width={130} height={44} /></a><nav aria-label="Main"><a href="/faq">FAQ</a><a href="/sign-in">Sign in</a></nav><a className="lp-btn lp-btn-nav lp-btn-sun" href="/">Try free</a></header>
      <main className="lp-pricing2">
        <PlanBackdrop className="lp-planbg" />
        <div className="lp-pricing2-in">
          <h1 className="lp-plans-h">{COST_H2}</h1>
          <p className="lp-plans-sub">One price in every country, in US dollars. Cancel any time.</p>
          <PlanPicker catalog={catalog} initial={initial} headingLevel={2} />
          <p className="lp-trial-fine"><a href="/faq">Questions parents ask</a></p>
        </div>
      </main>
    </div>
  );
}
