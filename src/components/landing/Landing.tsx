import ClassroomHero from "./ClassroomHero";
import Scenes from "./Scenes";
import { Icon } from "./icons";
import type { Audience } from "./scenes";

/**
 * The landing page (docs/LANDING_DIRECTION.md, step 1): a small floating pill nav, the live classroom (scene 1, the h1),
 * then scenes 2-6 as server-rendered sections. Kids | Grown-ups are real links (`/?for=kids`, `/`) that swap only the
 * words, so they work with no JavaScript; Grown-ups is the default (parents buy). Sound is shown but not built yet, and
 * says so. Pricing, About, FAQ and Sign in sit in the Menu (a <details>, no JavaScript needed) and the footer.
 */
export default function Landing({ aud = "grownups" }: { aud?: Audience }) {
  const kids = aud === "kids";
  return (
    <div className="lp lp-v2" data-aud={aud}>
      <a className="lp-skip" href="#main">Skip to content</a>
      <header className="lp-top">
        <a className="lp-logo" href={kids ? "/?for=kids" : "/"}>
          <img src="/brand/gleeful-wordmark-dark.svg" alt="Gleeful home" width={142} height={48} />
        </a>
        <nav className="lp-pill" aria-label="Main">
          <span className="lp-seg" role="group" aria-label="Show words for">
            <a href="/?for=kids" aria-current={kids ? "true" : undefined} data-testid="nav-kids">Kids</a>
            <a href="/" aria-current={kids ? undefined : "true"} data-testid="nav-grownups">Grown-ups</a>
          </span>
          <button type="button" className="lp-pill-btn lp-sound" aria-disabled="true" aria-label="Sound: coming soon" data-testid="nav-sound">
            <Icon name="soundOff" size={18} /><span className="lp-sound-w" aria-hidden>Sound</span><span className="lp-soon" aria-hidden>soon</span>
          </button>
          <a className="lp-pill-cta" href="#main" data-testid="nav-try">Try free</a>
        </nav>
        <details className="lp-menu">
          <summary aria-label="Menu"><Icon name="list" size={20} /><span className="lp-menu-w" aria-hidden>Menu</span></summary>
          <div className="lp-menu-list">
            <a href="/pricing">Pricing</a>
            <a href="/about">About</a>
            <a href="/faq">FAQ</a>
            <a href="/sign-in" data-testid="nav-signin">Sign in</a>
          </div>
        </details>
      </header>

      <main id="main">
        <ClassroomHero aud={aud} />
        <Scenes aud={aud} />
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap">
          <p className="lp-strip" data-testid="trust-strip">
            Made for kids. Parents stay in charge. <a href="/about">About</a>
          </p>
        </div>
        <div className="lp-wrap lp-foot-row">
          <p className="lp-mark-foot2"><img src="/brand/gleeful-wordmark-light.svg" alt="Gleeful" width={118} height={40} loading="lazy" /></p>
          <nav aria-label="Footer">
            <a href="/pricing">Pricing</a>
            <a href="/about">About</a>
            <a href="/faq">FAQ</a>
            <a href="/sign-in">Sign in</a>
            <a href="/privacy">Privacy notice</a>
            <a href="/terms">Terms</a>
            <a href="/refunds">Refunds</a>
            <a href="/learn">Scripted demo</a>
            <a href="/parent">Parent view</a>
          </nav>
          <p className="lp-fine">© 2026 Gleeful. Made for curious kids everywhere.</p>
        </div>
      </footer>
    </div>
  );
}
