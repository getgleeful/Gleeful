import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { paymentsMode } from "@/lib/billing/config";
import { activeProvider } from "@/lib/billing/active";
import { isCheckoutPlan, returnUrl } from "@/lib/billing/links";
import { SITE_URL } from "@/lib/seo/site";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "@/lib/auth/parent";
import { recordEvent } from "@/lib/events/record";
import { later } from "@/lib/events/later";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

const H = { "cache-control": "private, no-store", "referrer-policy": "no-referrer" } as const;
const go = (to: string | URL) => { const r = NextResponse.redirect(to, 303); for (const [k, v] of Object.entries(H)) r.headers.set(k, v); return r; };
const text = (status: number, body: string) => new NextResponse(body, { status, headers: { ...H, "content-type": "text/plain; charset=utf-8" } });

/**
 * "Start 7-day free trial" on the parent page is a plain link here (no script, no frame, CSP unchanged).
 * The server creates a Dodo hosted checkout for the signed-in parent's VERIFIED e-mail (so the plan matches the account),
 * counts the click, and 303-redirects the browser to Dodo's page, where the card is entered (the product's trial needs one).
 * The plan comes from a fixed list and the destination only from Dodo's API answer on Dodo's own domain: no open redirect.
 * A request started on another site is sent to the parent page instead of creating a checkout.
 */
export async function GET(req: NextRequest) {
  const plan = req.nextUrl.searchParams.get("plan");
  if (paymentsMode() === "off" || !isCheckoutPlan(plan)) return new NextResponse(null, { status: 404 });
  const provider = activeProvider();
  if (!provider) return text(503, "Checkout isn't available right now. Please try again later.");
  const site = req.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") return go(new URL("/parent", req.url));

  let parent: { id: string; email: string | null } | null = null;
  try {
    const supabase = await createServerSupabase();
    parent = supabase ? await currentParent(supabase) : null;
  } catch { parent = null; }
  if (!parent) return go(new URL("/sign-in?next=/parent", req.url));
  if (!parent.email) return go(new URL("/parent", req.url)); // the parent page explains: no verified e-mail, no match

  const r = await provider.createCheckout({ plan, email: parent.email, returnUrl: returnUrl(SITE_URL) });
  if (!r.ok) {
    console.warn("[billing] checkout not created", r.reason); // no e-mail, no body
    return text(503, "Checkout isn't available right now. Please try again in a minute.");
  }
  const id = parent.id;
  later(() => recordEvent("checkout_clicked", { parentId: id })); // after the redirect is sent: a purchase never waits on counting
  return go(r.url);
}
