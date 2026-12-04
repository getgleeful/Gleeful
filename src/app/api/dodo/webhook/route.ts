import "server-only";
import { paymentsMode } from "@/lib/billing/config";
import { activeProvider } from "@/lib/billing/active";
import { handleWebhook } from "@/lib/billing/webhook";
import { pgStore } from "@/lib/billing/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

/** Dodo Payments webhook. All logic lives in handleWebhook (testable); this only wires the real settings and database. */
export async function POST(req: Request) {
  return handleWebhook(req, { mode: paymentsMode(), provider: activeProvider(), store: pgStore, now: () => new Date() });
}
