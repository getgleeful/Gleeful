import type { Metadata } from "next";
import { faqItems } from "@/components/landing/content";
import { InfoHero } from "@/components/landing/InfoPage";
import { InfoFooter } from "@/components/landing/InfoFooter";
import { productCatalog } from "@/lib/billing/catalog";
import SiteHeader from "@/components/landing/SiteHeader";
import { pageSeo } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: { absolute: "Questions parents ask | Gleeful" },
  ...pageSeo("/faq", "Questions parents ask | Gleeful", "Questions parents ask about Gleeful: what a child does, privacy, tutoring time, the free trial and how to cancel."),
};

/** /faq, 12 Dec 2026: the orchard picture hero, then the questions as an accordion in one readable column. Words: content.ts faqItems. */
export default function Faq() {
  return (
    <div className="lp lp-v2 lp-info">
      <a className="lp-skip" href="#main">Skip to content</a>
      <SiteHeader />
      <main id="main">
        <InfoHero tone="orchard" title="Questions parents ask">Straight answers about what your child does, privacy, time and the free trial.</InfoHero>
        <div className="lp-wrap lp-fq">
          {faqItems(productCatalog()).map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}{f.link && <> <a href={f.link.href}>{f.link.label}</a></>}</p>
            </details>
          ))}
          <p className="lp-fq-more">Still wondering about something? Write to <a href="mailto:support@getgleeful.com">support@getgleeful.com</a>.</p>
        </div>
      </main>
      <InfoFooter />
    </div>
  );
}
