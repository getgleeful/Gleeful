import type { Metadata } from "next";
import "@fontsource-variable/fraunces/soft.css";
import "@fontsource-variable/unbounded/wght.css"; // only for the story picture cards drawn on canvas (src/lib/story/drawVisual.ts); declared, downloaded only when a card is drawn
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@/components/landing/landing.css";
import "@fontsource/cinzel-decorative/latin-900.css"; // the field trip's place lettering ("Ancient Egypt"); downloaded only when that text is drawn
import "@/components/landing/landing-fx.css"; // stage E: sound button, star cursor, bouncing letters, math beat, backdrop (after landing.css so it wins ties)
import "@/components/landing/trip/trip.css";
import "@/components/landing/info.css"; // /terms and /privacy: picture hero, reading column, contents list
import { PublicAnalytics } from "@/components/PublicAnalytics";

// Every public page (the landing, /pricing, /faq, /about, /privacy, /terms, /refunds) and /learn may be indexed, and only
// when SITE_INDEXING=on (robots come from the root layout and src/lib/seo/site.ts: PUBLIC_PATHS).
// The parent area, sign-in, admin, tester, voice lab, feedback, auth and API routes stay noindex.
export const metadata: Metadata = {
  title: { absolute: "Gleeful: a talking AI tutor for kids, in 3D worlds (early access)" },
  description: "Gleeful is an AI tutor for kids from kindergarten to grade 12. Your child asks and the tutor shows them in 3D worlds, from under the sea to out past the Moon. Early access: the demo lesson is scripted, the Ask box is the real AI, and full live lessons are in private testing.",
};

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<PublicAnalytics /></>;
}
