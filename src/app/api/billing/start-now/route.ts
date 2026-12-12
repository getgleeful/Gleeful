import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { paymentsMode } from "@/lib/billing/config";
import { activeProvider } from "@/lib/billing/active";
import { START_NOW_LEAD_MS, canStartNow } from "@/lib/billing/plans";
import { pgStore } from "@/lib/billing/store";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "@/lib/auth/parent";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

const H = { "cache-control": "private, no-store", "referrer-policy": "no-referrer" } as const;
const go = (to: string | URL) => { const r = NextResponse.redirect(to, 303); for (const [k, v] of Object.entries(H)) r.headers.set(k, v); return r; };
/** Per-parent brake (per warm instance): 3 a minute. */
const recent = new Map<string, number[]>();
function braked(id: string, now: number): boolean {
  const hits = (recent.get(id) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= 3) { recent.set(id, hits); return true; }
  hits.push(now); recent.set(id, hits);
  if (recent.size > 5000) recent.clear();
  return false;
}

/**
 * "Start my plan now" (Kiko, 12 Dec 2026): a parent on a trial whose 2 trial hours are used up ends the trial early. A plain form POST
 * from the parent page (no script; same-origin only). The server re-checks everything (signed in, verified e-mail, trialing, cap
 * reached, trial not about to end anyway), then asks Dodo to move the next billing date to a couple of minutes from now. Dodo charges
 * the plan then and sends the usual renewal webhooks, which make the row a paid plan with a fresh month (tested in Dodo test mode).
 * Every refusal goes back to the parent page, which shows the right state; no money moves here, Dodo charges the saved card.
 */
export async function POST(req: NextRequest) {
  if (paymentsMode() === "off") return new NextResponse(null, { status: 404 });
  const site = req.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return go(new URL("/parent", req.url));
  const origin = req.headers.get("origin");
  if (origin !== null && origin !== req.nextUrl.origin) return go(new URL("/parent", req.url));
  const provider = activeProvider();
  if (!provider) return go(new URL("/parent?billing=start-failed", req.url));
  let parent: { id: string; email: string | null } | null = null;
  try {
    const supabase = await createServerSupabase();
    parent = supabase ? await currentParent(supabase) : null;
  } catch { parent = null; }
  if (!parent) return go(new URL("/sign-in?next=/parent", req.url));
  if (!parent.email) return go(new URL("/parent", req.url));
  if (braked(parent.id, Date.now())) return go(new URL("/parent?billing=start-failed", req.url));
  try {
    const now = new Date();
    const { sub, usedTurns } = await pgStore.lookup(parent.email);
    if (!canStartNow(sub, usedTurns, now)) return go(new URL("/parent", req.url));
    const id = await pgStore.subscriptionId?.(parent.email);
    if (!id) return go(new URL("/parent?billing=start-failed", req.url));
    const r = await provider.startNow(id, new Date(now.getTime() + START_NOW_LEAD_MS), sub!.periodEnd!);
    if (r !== "started") console.warn(`[billing] start-now ${r}`);
    return go(new URL(r === "started" ? "/parent?billing=starting" : r === "unknown" ? "/parent?billing=start-unknown" : "/parent?billing=start-failed", req.url));
  } catch {
    return go(new URL("/parent?billing=start-failed", req.url));
  }
}
