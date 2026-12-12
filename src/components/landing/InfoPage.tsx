import { DuskHomeScene, HeroBalloon, Host, type HostKey, MeadowScene, OrchardScene, SeasideScene } from "./InfoScenes";

/**
 * The shared frame of the long reading pages (/terms, /privacy), 11 Dec 2026: a picture hero with the page title, then the text in one
 * readable column with a contents list beside it (above it on a phone). The words of each page are untouched; only the frame is new.
 * Tone: "meadow" = daytime (dark header wordmark), "dusk" = evening (light header wordmark, pass tone="night" to SiteHeader).
 */
export type TocItem = { id: string; label: string };

type Tone = "meadow" | "dusk" | "seaside" | "orchard";
const SCENE = { meadow: MeadowScene, dusk: DuskHomeScene, seaside: SeasideScene, orchard: OrchardScene } as const;
/** Which pose of each tutor a page shows, so the pages do not all look alike. */
const CAST: Record<Tone, readonly [HostKey, HostKey]> = { meadow: ["leo", "mia"], dusk: ["leoThink", "miaOpen"], seaside: ["leoHi", "miaPoint"], orchard: ["leoShrug", "miaThink"] };
/** /start (StartShell) uses leoOpen + miaStand. tests/infoPages.test.ts checks that no two pages share a pose. */

export function InfoHero({ tone, title, children }: { tone: Tone; title: string; children: React.ReactNode }) {
  const Scene = SCENE[tone];
  const [left, right] = CAST[tone];
  return (
    <section className={`lp-ih lp-ih-${tone}`}>
      <Scene uid={`ih-${tone}`} />
      {tone === "meadow" ? <HeroBalloon /> : null}
      <Host who={left} className="lp-ih-host lp-ih-leo" sizes="(max-width: 700px) 84px, 200px" />
      <Host who={right} className="lp-ih-host lp-ih-mia" sizes="(max-width: 700px) 84px, 200px" />
      <div className="lp-ih-in">
        <h1 className="lp-ih-h1">{title}</h1>
        <p className="lp-ih-lede">{children}</p>
      </div>
    </section>
  );
}

export function InfoToc({ items }: { items: readonly TocItem[] }) {
  const list = <ol>{items.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.label}</a></li>)}</ol>;
  return (
    <>
      {/* Wide screens: a list that stays beside the text. */}
      <nav className="lp-toc lp-toc-side" aria-label="On this page">
        <p className="lp-toc-h" aria-hidden="true">On this page</p>
        {list}
      </nav>
      {/* Narrow screens: one tidy row that opens into the full list (no sideways scrolling). Native details: keyboard and screen-reader friendly, no script. */}
      <details className="lp-toc lp-toc-drop">
        <summary><span>On this page</span><span className="lp-toc-count">{items.length} sections</span></summary>
        <nav aria-label="On this page">{list}</nav>
      </details>
    </>
  );
}

/** A soft hill edge above the dark footer, so the page does not end on a straight line. */
export function FootHills() {
  return (
    <svg className="lp-ih-foothills" viewBox="0 0 1440 56" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M0 40 C200 6 420 34 640 30 S1040 4 1240 26 S1400 38 1440 34 V56 H0Z" fill="#14213D" />
    </svg>
  );
}
