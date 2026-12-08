import { Icon } from "./icons";
import { MenuAccountLinks, TopAccountLink } from "./AccountLinks";

/**
 * The top bar of every public page: the wordmark, one action, Menu (a <details>, works without JavaScript). One component, so the
 * landing and the info pages (/faq, /about, /privacy, /terms, /refunds) share one look (designer pass, 4 Dec 2026).
 */
export default function SiteHeader({ cta = { label: "Try free", href: "/" }, testid, extra, tone = "day" }: { cta?: { label: string; href: string; go?: string }; testid?: string; extra?: React.ReactNode; tone?: "day" | "night" }) {
  return (
    <header className={tone === "night" ? "lp-top lp-top-night" : "lp-top"}>
      <a className="lp-logo" href="/">
        <img src={`/brand/gleeful-wordmark-${tone === "night" ? "light" : "dark"}.svg`} alt="Gleeful home" width={142} height={48} />
      </a>
      <div className="lp-top-r">
        {extra}
        <TopAccountLink />
        <a className="lp-pill-cta lp-cta" href={cta.href} {...(cta.go ? { "data-trip-go": cta.go } : {})} {...(testid ? { "data-testid": testid } : {})}>{cta.label} <Icon name="arrowRight" size={16} /></a>
        <details className="lp-menu">
          <summary aria-label="Menu"><Icon name="list" size={16} /><span className="lp-menu-w" aria-hidden>Menu</span></summary>
          <nav className="lp-menu-list" aria-label="Main">
            <a href="/pricing">Pricing</a>
            <a href="/about">About</a>
            <a href="/faq">FAQ</a>
            <MenuAccountLinks />
          </nav>
        </details>
      </div>
    </header>
  );
}
