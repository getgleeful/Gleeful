import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { paymentsMode } from "@/lib/billing/config";
import { activeProvider } from "@/lib/billing/active";
import { portalReturnUrl } from "@/lib/billing/links";
import { pgStore, type BillingStore } from "@/lib/billing/store";
import { SITE_URL } from "@/lib/seo/site";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "@/lib/auth/parent";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

const H = { "cache-control": "private, no-store", "referrer-policy": "no-referrer" } as const;
const go = (to: string | URL) => { const r = NextResponse.redirect(to, 303); for (const [k, v] of Object.entries(H)) r.headers.set(k, v); return r; };
const text = (status: number, body: string) => new NextResponse(body, { status, headers: { ...H, "content-type": "text/plain; charset=utf-8" } });

/**
 * "Manage billing" on the parent page: a plain link here. For the signed-in parent's verified e-mail we look up the
 * Dodo customer id that the webhook stored, ask Dodo for a short-lived portal session and redirect to it.
 * Cross-site requests are sent to the parent page instead.
 */
export async function GET(req: NextRequest) {
  const store: BillingStore = pgStore;
  if (paymentsMode() === "off") return new NextResponse(null, { status: 404 });
  const provider = activeProvider();
  if (!provider) return text(503, "Billing management isn't available right now. Please try again later.");
  const site = req.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") return go(new URL("/parent", req.url));
  let parent: { id: string; email: string | null } | null = null;
  try {
    const supabase = await createServerSupabase();
    parent = supabase ? await currentParent(supabase) : null;
  } catch { parent = null; }
  if (!parent) return go(new URL("/sign-in?next=/parent", req.url));
  if (!parent.email) return go(new URL("/parent", req.url));
  let customerId: string | null = null;
  try { customerId = await store.customerId(parent.email); } catch { return text(503, "Billing management isn't available right now. Please try again in a minute."); }
  if (!customerId) return go(new URL("/parent", req.url));
  const link = await provider.createPortal(customerId, portalReturnUrl(SITE_URL));
  if (!link) {
    console.warn("[billing] portal not created");
    return text(503, "Billing management isn't available right now. Please try again in a minute.");
  }
  return go(link);
}
