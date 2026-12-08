import "@fontsource-variable/fraunces/soft.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@/components/landing/landing.css";
import "@/components/app/app.css";
import AppHeader from "@/components/app/AppHeader";

/**
 * The on-brand "something went wrong" screen: the wordmark, Leo, a short plain line and one way out (Kiko, 8 Dec 2026).
 * Used by the 404 page (src/app/not-found.tsx) and the error page (src/app/error.tsx). No scripts of its own.
 * LEO ART: this is the existing "Leo presenting" cut-out (he is smiling). A confused-face Leo does not exist yet; when it does,
 * save it as public/assets/app/leo-oops-{300,600}.{avif,webp}, add the ASSET_LICENSES.md row, and change LEO below.
 */
const LEO = "/assets/landing/trip/leoPoint";

export default function Oops({ title, line, children }: { title: string; line: string; children: React.ReactNode }) {
  return (
    <div className="lp lp-v2 ap">
      <a className="lp-skip" href="#main">Skip to content</a>
      <AppHeader />
      <main id="main" className="ap-main ap-oops" data-testid="oops">
        <div className="ap-oops-leo" aria-hidden="true">
          <span className="ap-oops-q">?</span>
          <picture>
            <source type="image/avif" srcSet={`${LEO}-300.avif 300w, ${LEO}-600.avif 600w`} sizes="190px" />
            <img src={`${LEO}-300.webp`} srcSet={`${LEO}-300.webp 300w, ${LEO}-600.webp 600w`} sizes="190px" alt="" width={300} height={717} decoding="async" />
          </picture>
        </div>
        <h1>{title}</h1>
        <p className="ap-lede">{line}</p>
        {children}
      </main>
    </div>
  );
}
