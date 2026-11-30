import type { Metadata } from "next";
import { ABOUT_STATUS, ABOUT_STEPS, ABOUT_TRUST } from "@/components/landing/aboutCopy";

// Private like /learn: only "/" (and the legal pages) may be indexed. See src/lib/seo/site.ts.
export const metadata: Metadata = {
  title: "About · Gleeful",
  description: "How Gleeful works and how it treats kids and parents.",
  robots: { index: false, follow: false },
};

export default function About() {
  return (
    <div className="lp">
      <a className="lp-skip" href="#main">Skip to content</a>
      <header className="lp-nav">
        <a className="lp-mark" href="/" aria-label="Gleeful home">gleeful</a>
        <nav aria-label="Main">
          <a href="/pricing">Pricing</a>
          <a href="/faq">FAQ</a>
          <a href="/sign-in">Sign in</a>
        </nav>
        <a className="lp-btn lp-btn-nav" href="/">Try free</a>
      </header>

      <main id="main">
        <section className="lp-section lp-how lp-about-top" aria-labelledby="how-h">
          <div className="lp-wrap">
            <h1 id="how-h" className="lp-h2">Ask. Watch. Explore.</h1>
            <ol className="lp-steps">
              {ABOUT_STEPS.map((s, i) => (
                <li key={s.title}><span className="lp-step-n" aria-hidden>{i + 1}</span><h2>{s.title}</h2><p>{s.body}</p></li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-section lp-trust" aria-labelledby="trust-h">
          <div className="lp-wrap">
            <h2 id="trust-h" className="lp-h2">Built for kids. Answerable to parents.</h2>
            <ul className="lp-trust-list">
              {ABOUT_TRUST.map((t) => <li key={t.title}><strong>{t.title}.</strong> {t.body}</li>)}
            </ul>
            <p className="lp-join-alt" data-testid="about-status">{ABOUT_STATUS} See the <a href="/privacy">privacy notice</a>.</p>
            <p className="lp-ctas lp-about-cta"><a className="lp-btn lp-btn-main" href="/">Back to the classroom</a></p>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-row">
          <p className="lp-mark lp-mark-foot">gleeful</p>
          <nav aria-label="Footer">
            <a href="/">Home</a>
            <a href="/pricing">Pricing</a>
            <a href="/faq">FAQ</a>
            <a href="/privacy">Privacy notice</a>
            <a href="/terms">Terms</a>
            <a href="/refunds">Refunds</a>
          </nav>
          <p className="lp-fine">© 2026 Gleeful. Made for curious kids everywhere.</p>
        </div>
      </footer>
    </div>
  );
}
