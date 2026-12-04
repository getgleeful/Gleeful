import type { Metadata } from "next";

/** The tester area is private: always noindex in the page meta (the X-Robots-Tag header in next.config.mjs says the same), whatever SITE_INDEXING is. */
export const metadata: Metadata = { title: "Tester", robots: { index: false, follow: false, nocache: true } };

export default function TesterLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
