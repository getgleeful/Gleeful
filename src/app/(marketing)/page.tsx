import Landing from "@/components/landing/Landing";
import { productCatalog } from "@/lib/billing/catalog";

/** The home page: one audience (grown-ups). Old `?for=kids` links still work: they show the same page.
 *  The plans block offers Annual and the hour packs only when their products are configured (same rule as /pricing). */
export default function Home() {
  return <Landing catalog={productCatalog()} />;
}
