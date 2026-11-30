import ClassroomHero from "./ClassroomHero";

export default function Landing() {
  return (
    <div className="lp">
      <a className="lp-skip" href="#main">Skip to content</a>
      <header className="lp-nav">
        <a className="lp-mark" href="/" aria-label="Gleeful home">gleeful</a>
        <nav aria-label="Main">
          <a href="/pricing">Pricing</a>
          <a href="/about">About</a>
          <a href="/faq">FAQ</a>
          <a href="/sign-in" data-testid="nav-signin">Sign in</a>
        </nav>
        <a className="lp-btn lp-btn-nav" href="#main" data-testid="nav-try">Try free</a>
      </header>

      <main id="main">
        <ClassroomHero />
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap">
          <p className="lp-strip" data-testid="trust-strip">
            Made for kids. Parents stay in charge. <a href="/about">About</a>
          </p>
        </div>
        <div className="lp-wrap lp-foot-row">
          <p className="lp-mark lp-mark-foot">gleeful</p>
          <nav aria-label="Footer">
            <a href="/pricing">Pricing</a>
            <a href="/about">About</a>
            <a href="/faq">FAQ</a>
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
