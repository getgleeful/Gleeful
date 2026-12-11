import type { Metadata } from "next";
import "@fontsource-variable/fraunces/soft.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@/components/landing/landing.css";
import "@/components/app/app.css";
import "@/components/landing/info.css"; // the picture side of the set-up screens

/** Parent set-up shows a family's details: never indexed (also X-Robots-Tag in next.config.mjs). */
export const metadata: Metadata = { title: { absolute: "Set up Gleeful" }, robots: { index: false, follow: false, nocache: true } };

export default function StartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
