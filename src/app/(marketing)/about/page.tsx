import type { Metadata } from "next";
import { ABOUT_STATUS, ABOUT_STEPS, ABOUT_TRUST } from "@/components/landing/aboutCopy";
import { InfoHero } from "@/components/landing/InfoPage";
import { InfoFooter } from "@/components/landing/InfoFooter";
import SiteHeader from "@/components/landing/SiteHeader";
import { pageSeo } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: { absolute: "About | Gleeful" },
  ...pageSeo("/about", "About | Gleeful", "How Gleeful works and how it treats kids and parents: what the tutor does, what is kept, and what a parent can control."),
};

/** /about, 12 Dec 2026: the seaside picture hero, how it works in four steps, then the promises to parents. Words: aboutCopy.ts. */
export default function About() {
  return (
    <div className="lp lp-v2 lp-info">
      <a className="lp-skip" href="#main">Skip to content</a>
      <SiteHeader />
      <main id="main">
        <InfoHero tone="seaside" title="Ask. Watch. Explore.">Every question becomes a place to explore. Lessons come alive, and learning finally feels like play.</InfoHero>

        <section className="lp-wrap lp-ab" aria-labelledby="how-h">
          <h2 id="how-h" className="lp-ab-h">How it works</h2>
          <ol className="lp-ab-steps">
            {ABOUT_STEPS.map((s, i) => (
              <li key={s.title}><span className="lp-ab-n" aria-hidden="true">{i + 1}</span><h3>{s.title}</h3><p>{s.body}</p></li>
            ))}
          </ol>
        </section>

        <section className="lp-wrap lp-ab" aria-labelledby="trust-h">
          <h2 id="trust-h" className="lp-ab-h">Built for kids. Answerable to parents.</h2>
          <ul className="lp-ab-trust">
            {ABOUT_TRUST.map((t) => <li key={t.title}><h3>{t.title}</h3><p>{t.body}</p></li>)}
          </ul>
          <div className="lp-ab-end">
            <a className="lp-btn lp-btn-main" href="/">Try a free question</a>
            <p className="lp-ab-fine" data-testid="about-status">{ABOUT_STATUS} See the <a href="/privacy">privacy notice</a>.</p>
          </div>
        </section>
      </main>
      <InfoFooter />
    </div>
  );
}
