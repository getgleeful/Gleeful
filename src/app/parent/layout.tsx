import type { Metadata } from "next";
import "@fontsource-variable/fraunces/soft.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@/components/landing/landing.css";
import "@/components/app/app.css";

/** The parent view shows a family's learning history: never indexed (also X-Robots-Tag in next.config.mjs). */
export const metadata: Metadata = { title: "Parent view · Gleeful", robots: { index: false, follow: false, nocache: true } };

export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
