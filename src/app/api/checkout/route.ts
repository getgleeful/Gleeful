import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { paymentsMode } from "@/lib/billing/config";
import { activeProvider } from "@/lib/billing/active";
import { checkoutItemFrom, returnUrl, topupReturnUrl } from "@/lib/billing/links";
import { topupOffer } from "@/lib/billing/plans";
import { annualReady, pgStore } from "@/lib/billing/store";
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
/** Per-parent brake (per warm instance): at most 5 checkouts a minute. Stops a stuck or scripted loop creating sessions. */
const BRAKE_MAX = 5;
const BRAKE_MS = 60_000;
const recent = new Map<string, number[]>();
function braked(parentId: string, now: number): boolean {
  const hits = (recent.get(parentId) ?? []).filter((t) => now - t < BRAKE_MS);
  if (hits.length >= BRAKE_MAX) { recent.set(parentId, hits); return true; }
  hits.push(now);
  recent.set(parentId, hits);
  if (recent.size > 5000) recent.clear(); // bounded memory
  return false;
}
/** A live subscription (trial, paid, payment being retried) must never get a second checkout. */
const LIVE = new Set(["trialing", "active", "past_due"]);

const text = (status: number, body: string) => new NextResponse(body, { status, headers: { ...H, "content-type": "text/plain; charset=utf-8" } });

/**
 * "Start 7-day free trial" on the parent page is a plain link here (no script, no frame, CSP unchanged).
 * The server creates a Dodo hosted checkout for the signed-in parent's VERIFIED e-mail (so the plan matches the account),
 * counts the click, and 303-redirects the browser to Dodo's page, where the card is entered (the product's trial needs one).
 * The plan comes from a fixed list and the destination only from Dodo's API answer on Dodo's own domain: no open redirect.
 * A request started on another site, or by a parent who already has a trial or plan, is sent to the parent page instead
 * of creating a checkout (no double subscription). Per-parent brake: 5 a minute.
 * `plan=solo|family&interval=month|year` sells a plan (monthly default). `plan=topup5|topup10` sells a one-time pack
 * (`plan=topup` = the 5-hour pack): only to a PAID active plan inside its current allowance window and fewer than
 * 4 packs this window (else back to the parent page).
 */
export async function GET(req: NextRequest) {
  const plan = checkoutItemFrom(req.nextUrl.searchParams.get("plan"), req.nextUrl.searchParams.get("interval"));
  if (paymentsMode() === "off" || !plan) return new NextResponse(null, { status: 404 });
  const isTopup = plan === "topup5" || plan === "topup10";
  const provider = activeProvider();
  if (!provider) return text(503, "Checkout isn't available right now. Please try again later.");
  if (!provider.offers(plan)) return new NextResponse(null, { status: 404 }); // annual plans and packs are optional products
  // An annual plan sold before migration 20261204080952 would be stored as monthly (wrong allowance windows): refuse.
  if ((plan === "solo_annual" || plan === "family_annual") && !(await annualReady())) return text(503, "Annual plans aren't available yet. Please choose monthly, or try again later.");
  const site = req.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") return go(new URL("/parent", req.url));

  let parent: { id: string; email: string | null } | null = null;
  try {
    const supabase = await createServerSupabase();
    parent = supabase ? await currentParent(supabase) : null;
  } catch { parent = null; }
  if (!parent) return go(new URL("/sign-in?next=/parent", req.url));
  if (!parent.email) return go(new URL("/parent", req.url)); // the parent page explains: no verified e-mail, no match

  try {
    const { sub, usedTurns } = await pgStore.lookup(parent.email);
    if (isTopup) {
      // Top-up: only a paid active plan, inside its period, under 4 top-ups this period. Not blocked by the live-row rule.
      const o = topupOffer(sub, usedTurns, new Date());
      if (o !== "available" && o !== "prominent") return go(new URL("/parent", req.url));
    } else if (sub && LIVE.has(sub.status)) return go(new URL("/parent", req.url)); // already subscribed: manage it there
  } catch {
    return text(503, "Checkout isn't available right now. Please try again in a minute."); // cannot rule out a double subscription
  }
  if (braked(parent.id, Date.now())) return text(429, "Too many checkout attempts. Please wait a minute and try again.");
  const r = await provider.createCheckout({ plan, email: parent.email, returnUrl: isTopup ? topupReturnUrl(SITE_URL) : returnUrl(SITE_URL) });
  if (!r.ok) {
    console.warn("[billing] checkout not created", r.reason); // no e-mail, no body
    return text(503, "Checkout isn't available right now. Please try again in a minute.");
  }
  const id = parent.id;
  later(() => recordEvent("checkout_clicked", { parentId: id })); // after the redirect is sent: a purchase never waits on counting
  return go(r.url);
}
