import ClassroomHero from "./ClassroomHero";
import FieldTrip from "./trip/FieldTrip";
import SiteHeader from "./SiteHeader";
import SoundBridge, { SoundButton } from "./SoundBridge";
import StarCursor from "./StarCursor";

/**
 * The landing page (founder brief, 5 Dec 2026): ONE continuous field trip. One full-screen stage stays on screen for the whole scroll and
 * the world changes inside it: the classroom, ancient Egypt, the market (trip/FieldTrip.tsx; the later scenes follow). No stacked
 * sections, no section backgrounds. Pricing and the FAQ are their own pages (/pricing, /faq), reached from the top bar and the footer.
 * Top bar: logo, Sound, Pricing, Try free, Menu.
 */
export default function Landing() {
  return (
    <div className="lp lp-v2">
      <a className="lp-skip" href="#main">Skip to content</a>
      <SoundBridge />
      <StarCursor />
      <SiteHeader cta={{ label: "Try free", href: "#beat-hello", go: "ask" }} testid="nav-try" extra={<><SoundButton /><a className="lp-top-link" href="/pricing" data-testid="nav-pricing">Pricing</a></>} />

      <main id="main">
        <div className="lp-trip" data-trip-track data-scene="classroom" data-testid="stage">
          <ClassroomHero />
          <FieldTrip />
        </div>
      </main>
      <footer className="lp-foot lp-foot2">
        <svg className="lp-foot-reeds" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {Array.from({ length: 44 }, (_, i) => {
            const x = i * 33 + ((i * 7) % 13), h = 26 + ((i * 37) % 46), lean = ((i * 13) % 11) - 5, w = 4 + (i % 3);
            return <path key={i} d={`M${x - w} 80 Q${x - w + lean} ${80 - h * 0.55} ${x + lean * 2.4} ${80 - h} Q${x + w + lean * 0.6} ${80 - h * 0.5} ${x + w} 80Z`} fill={["#2A9D8F", "#5E9B4E", "#79B45F", "#1D6F66"][i % 4]} />;
          })}
        </svg>
        <div className="lp-wrap lp-foot-row">
          <p className="lp-mark-foot2"><img src="/brand/gleeful-wordmark-light.svg" alt="Gleeful" width={118} height={40} loading="lazy" /></p>
          <nav aria-label="Footer">
            <a href="/pricing">Pricing</a>
            <a href="/faq">FAQ</a>
            <a href="/about">About</a>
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
