import "server-only";
import { NextResponse } from "next/server";
import { paymentsMode } from "@/lib/billing/config";
import { pgStore } from "@/lib/billing/store";
import { childUsage, usageBar } from "@/lib/billing/usage";
import { topupOffer } from "@/lib/billing/plans";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "@/lib/auth/parent";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 10;

const H = { "cache-control": "private, no-store", "content-type": "application/json", "x-content-type-options": "nosniff" } as const;
/** canTopUp: the same yes/no as /api/checkout's top-up rule (a paid plan, inside its period, under the pack limit), so /pricing shows the
 *  extra-hours buttons only to a family that can actually buy (Kiko, 12 Dec 2026). A yes/no only: no plan, price or date. */
const reply = (usage: unknown, canTopUp = false) => new NextResponse(JSON.stringify({ usage, canTopUp }), { status: 200, headers: H });

/**
 * The lesson app's compact usage bar. Server-only path to the billing tables (billing_writer, as before); the browser
 * gets only the child-safe view: a fraction, a level and an "About ..." line. No price, date, e-mail, plan or ids.
 * Anything unavailable (payments off, signed out, database down) is `usage: null`: the HUD simply shows no bar.
 */
export async function GET() {
  if (paymentsMode() === "off") return reply(null);
  try {
    const supabase = await createServerSupabase();
    const parent = supabase ? await currentParent(supabase) : null;
    if (!parent?.email) return reply(null);
    const { sub, usedTurns } = await pgStore.lookup(parent.email);
    const now = new Date();
    const o = topupOffer(sub, usedTurns, now);
    return reply(childUsage(usageBar(sub, usedTurns, now)), o === "available" || o === "prominent");
  } catch {
    return reply(null);
  }
}
