import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdminSession } from "@/lib/admin/guard";
import { pageSeo } from "@/lib/seo/site";
import "@fontsource-variable/fraunces/soft.css";
import "@fontsource-variable/unbounded/wght.css"; // only for the story picture cards drawn on canvas (src/lib/story/drawVisual.ts)
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";

// The public demo lesson (founder, 4 Dec 2026: every public page is indexable; the master switch SITE_INDEXING in the root layout still decides).
// It needs no account and puts nothing about a child in its URL.
export const metadata: Metadata = {
  title: "Try a lesson",
  ...pageSeo("/learn", "Try a lesson · Gleeful", "Try a Gleeful demo lesson: ask Leo or Mia a question in a 3D classroom. The demo lesson is scripted and needs no account."),
};

/** The admin account (ADMIN_EMAILS) only ever uses /admin (Kiko, 12 Dec 2026): no lessons, no tutor picker. */
export default async function LearnLayout({ children }: { children: React.ReactNode }) {
  if (await isAdminSession()) redirect("/admin");
  return children;
}
