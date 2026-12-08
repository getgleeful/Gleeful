import type { Metadata } from "next";
import Oops from "@/components/app/Oops";

export const metadata: Metadata = { title: { absolute: "Page not found | Gleeful" }, robots: { index: false, follow: false } };

/** Every address that is not a page (404). */
export default function NotFound() {
  return (
    <Oops title="Uh-oh. Wrong page." line="Leo looked everywhere and this page isn't here. The link may be old or mistyped.">
      <a className="ap-btn" href="/" data-testid="oops-home">Back to Gleeful</a>
      <p className="ap-fine"><a href="/parent">Parent area</a> · <a href="/faq">Questions parents ask</a></p>
    </Oops>
  );
}
