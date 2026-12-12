import { FootHills } from "./InfoPage";

/** The footer of the quiet pages (/about, /faq, /terms, /privacy): soft hills, then the same links everywhere. */
export function InfoFooter() {
  return (
    <footer className="lp-foot">
      <FootHills />
      <div className="lp-wrap lp-foot-row">
        <p className="lp-mark lp-mark-foot">gleeful</p>
        <nav aria-label="Footer"><a href="/">Home</a><a href="/pricing">Pricing</a><a href="/faq">FAQ</a><a href="/about">About</a><a href="/privacy">Privacy notice</a><a href="/terms">Terms</a><a href="/refunds">Refund policy</a></nav>
        <p className="lp-fine">© 2026 Gleeful. Made for curious kids everywhere.</p>
      </div>
    </footer>
  );
}
