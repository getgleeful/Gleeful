import { preload } from "react-dom";
import Landing from "@/components/landing/Landing";
import { CHARACTER_FILES } from "@/lib/teacher/characterFiles";

/** The home page: one audience (grown-ups). Old `?for=kids` links still work: they show the same page. */
export default function Home() {
  // Start downloading Leo, Mia and their moves with the page itself, not after the 3D code has loaded (founder, 7 Dec 2026: a 3-4 s wait).
  // Same URLs and fetch mode as the loader, so the browser reuses these downloads. Skipped when the build switches the 3D tutors off.
  if (process.env.NEXT_PUBLIC_CHAR_GLB !== "0") for (const href of Object.values(CHARACTER_FILES)) preload(href, { as: "fetch", crossOrigin: "anonymous" });
  return <Landing />;
}
