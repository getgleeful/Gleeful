import type { Metadata } from "next";
import { faqItems } from "@/components/landing/content";
import { productCatalog } from "@/lib/billing/catalog";
import SiteHeader from "@/components/landing/SiteHeader";
import { pageSeo } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: { absolute: "Questions parents ask | Gleeful" },
  ...pageSeo("/faq", "Questions parents ask | Gleeful", "Questions parents ask about Gleeful: what a child does, privacy, tutoring time, the free trial and how to cancel."),
};

export default function Faq() {
  return (
    <div className="lp">
      <a className="lp-skip" href="#main">Skip to content</a>
      <SiteHeader />
      <main id="main" className="lp-section lp-faq" style={{ paddingTop: 120 }}>
        <div className="lp-wrap lp-wrap-narrow">
          <h1 className="lp-h2">Questions parents ask.</h1>
          {faqItems(productCatalog()).map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}{f.link && <> <a href={f.link.href}>{f.link.label}</a></>}</p></details>)}
        </div>
      </main>
    </div>
  );
}
