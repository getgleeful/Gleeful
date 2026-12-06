import type { Metadata } from "next";
import "@fontsource-variable/fraunces/soft.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@/components/landing/landing.css";
import "@/components/app/app.css";
import { PublicAnalytics } from "@/components/PublicAnalytics";

/** Sign-in is for parents only and is never indexed (also X-Robots-Tag in next.config.mjs). */
export const metadata: Metadata = { title: { absolute: "Parent sign-in | Gleeful" }, robots: { index: false, follow: false, nocache: true } };

export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<PublicAnalytics /></>;
}
