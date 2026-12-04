import "server-only";
import { NextResponse } from "next/server";
import { paymentsMode } from "@/lib/billing/config";
import { pgStore } from "@/lib/billing/store";
import { childUsage, usageBar } from "@/lib/billing/usage";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "@/lib/auth/parent";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 10;

const H = { "cache-control": "private, no-store", "content-type": "application/json", "x-content-type-options": "nosniff" } as const;
const reply = (usage: unknown) => new NextResponse(JSON.stringify({ usage }), { status: 200, headers: H });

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
    return reply(childUsage(usageBar(sub, usedTurns, new Date())));
  } catch {
    return reply(null);
  }
}
