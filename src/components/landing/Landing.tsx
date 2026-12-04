import ClassroomHero from "./ClassroomHero";
import StageBeats, { QuietFaq } from "./Scenes";
import StageNav from "./StageNav";
import { Icon } from "./icons";
import { NO_EXTRAS, type Catalog } from "./PlanPicker";

/**
 * The landing page (founder, 4 Dec 2026): ONE stage. The classroom with Leo and Mia stays on screen while four beats scroll over it:
 * hello (the Ask box), the past (Egypt), is it safe, what it costs (docs/LANDING_DIRECTION.md "Step 2: one stage"). After the stage, a
 * calm FAQ and the footer. It answers a parent's questions in order (scenes.ts header) and nothing else.
 * Top bar: logo, Try free, Menu. One audience (grown-ups); no copy modes, no sound control until sound exists.
 * Pricing, About, FAQ and Sign in sit in the Menu (a <details>, no JavaScript needed) and the footer.
 */
export default function Landing({ catalog = NO_EXTRAS }: { catalog?: Catalog }) {
  return (
    <div className="lp lp-v2">
      <a className="lp-skip" href="#main">Skip to content</a>
      <header className="lp-top">
        <a className="lp-logo" href="/">
          <img src="/brand/gleeful-wordmark-dark.svg" alt="Gleeful home" width={142} height={48} />
        </a>
        <div className="lp-top-r">
          <a className="lp-pill-cta lp-cta" href="#beat-hello" data-testid="nav-try">Try free <Icon name="arrowRight" size={16} /></a>
          <details className="lp-menu">
            <summary aria-label="Menu"><Icon name="list" size={16} /><span className="lp-menu-w" aria-hidden>Menu</span></summary>
            <nav className="lp-menu-list" aria-label="Main">
              <a href="/pricing">Pricing</a>
              <a href="/about">About</a>
              <a href="/faq">FAQ</a>
              <a href="/sign-in" data-testid="nav-signin">Sign in</a>
            </nav>
          </details>
        </div>
      </header>

      <main id="main">
        <div className="lp-stagewrap" data-stage data-beat="1" data-testid="stage">
          <ClassroomHero />
          <StageBeats catalog={catalog} />
          <StageNav />
        </div>
        <QuietFaq catalog={catalog} />
      </main>

      <footer className="lp-foot lp-foot2">
        <div className="lp-wrap lp-foot-row">
          <p className="lp-mark-foot2"><img src="/brand/gleeful-wordmark-light.svg" alt="Gleeful" width={118} height={40} loading="lazy" /></p>
          <nav aria-label="Footer">
            <a href="/pricing">Pricing</a>
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
            <a href="/refunds">Refunds</a>
            <a href="/sign-in">Sign in</a>
          </nav>
          <p className="lp-fine">© 2026 Gleeful. Made for curious kids everywhere.</p>
        </div>
      </footer>
    </div>
  );
}
