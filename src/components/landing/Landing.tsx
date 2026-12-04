import ClassroomHero from "./ClassroomHero";
import StageBeats, { QuietFaq } from "./Scenes";
import StageNav from "./StageNav";
import SiteHeader from "./SiteHeader";
import SoundBridge, { SoundButton } from "./SoundBridge";
import StarCursor from "./StarCursor";
import ParallaxDriver from "./ParallaxDriver";
import { NO_EXTRAS, type Catalog } from "./PlanPicker";

/**
 * The landing page (founder, 4 Dec 2026): ONE stage. The classroom with Leo and Mia stays on screen while five beats scroll over it:
 * hello (the Ask box), the past (Egypt), Fair Share Market (math), is it safe, what it costs (docs/LANDING_DIRECTION.md "Step 2: one stage"). After the stage, a
 * calm FAQ and the footer. It answers a parent's questions in order (scenes.ts header) and nothing else.
 * Top bar: logo, Sound, Try free, Menu. One audience (grown-ups); no copy modes. Stage E added sound (src/lib/sound), the star cursor, bouncing
 * headline letters, the backdrop (Backdrop.tsx) and the math beat (MarketBeat.tsx); all of it is decoration or opt-out and the page works without it.
 * Pricing, About, FAQ and Sign in sit in the Menu (a <details>, no JavaScript needed) and the footer.
 */
export default function Landing({ catalog = NO_EXTRAS }: { catalog?: Catalog }) {
  return (
    <div className="lp lp-v2">
      <a className="lp-skip" href="#main">Skip to content</a>
      <SoundBridge />
      <StarCursor />
      <ParallaxDriver />
      <SiteHeader cta={{ label: "Try free", href: "#beat-hello" }} testid="nav-try" extra={<SoundButton />} />

      <main id="main">
        <div className="lp-stagewrap" data-stage data-beat="1" data-testid="stage">
          <ClassroomHero />
          <StageBeats catalog={catalog} />
          <StageNav />
        </div>
        <QuietFaq catalog={catalog} />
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
