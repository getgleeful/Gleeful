import type { Metadata } from "next";
import { faqItems } from "@/components/landing/content";
import { productCatalog } from "@/lib/billing/catalog";
import SiteHeader from "@/components/landing/SiteHeader";

export const metadata: Metadata = { title: "FAQ · Gleeful", description: "Questions parents ask about Gleeful." };

export default function Faq() {
  return (
    <div className="lp">
      <SiteHeader />
      <main className="lp-section lp-faq" style={{ paddingTop: 120 }}>
        <div className="lp-wrap lp-wrap-narrow">
          <h1 className="lp-h2">Questions parents ask.</h1>
          {faqItems(productCatalog()).map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}{f.link && <> <a href={f.link.href}>{f.link.label}</a></>}</p></details>)}
        </div>
      </main>
    </div>
  );
}
