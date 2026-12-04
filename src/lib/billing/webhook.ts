import "server-only";
import type { BillingStore } from "./store";
import type { PaymentsMode } from "./config";
import type { PaymentProvider } from "./provider";
import { readBody } from "@/lib/http/request";

export interface WebhookDeps { mode: PaymentsMode; provider: Pick<PaymentProvider, "verifyWebhook" | "parseWebhook"> | null; store: BillingStore; now: () => Date }

// Subscription payloads carry addons, meters, billing address: well above 64 KB is unlikely, but a 413 would be retried
// for days and then lost, so the cap is generous and still bounded.
const MAX_BODY = 256 * 1024;
const H = { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" } as const;
const reply = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: H });

/**
 * Provider-neutral webhook handling. Order matters, cheapest and safest first:
 *  1. Payments off or provider not configured: 503, nothing is read.
 *  2. Body size cap, read as bytes with a deadline.
 *  3. Signature + timestamp + delivery id over the RAW body. Anything wrong is 401 and nothing else is looked at.
 *  4. Parse and map. An event we do not act on, or cannot read completely, is acknowledged (200) and changes nothing,
 *     so the provider does not retry it forever and unknown input never grants access.
 *  5. Apply idempotently (delivery id = billing_events primary key, in the same transaction as the change).
 *     A database failure is a 500 so the provider retries; the id makes the retry safe.
 * Nothing about the buyer is logged: event type and counts only.
 */
export async function handleWebhook(req: Request, d: WebhookDeps): Promise<Response> {
  if (d.mode === "off" || !d.provider) return reply(503, { error: "payments_off" });
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY) return reply(413, { error: "too_large" });
  const body = await readBody(req, MAX_BODY, 5_000);
  if (!body.ok) return body.status === 413 ? reply(413, { error: "too_large" }) : reply(400, { error: "bad_request" });
  const raw = body.text;
  const v = d.provider.verifyWebhook(raw, req.headers, d.now());
  if (!v.ok) return reply(401, { error: "bad_signature" });
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return reply(400, { error: "bad_request" }); }
  const change = d.provider.parseWebhook(json, v.eventId);
  if (!change) {
    // Content-free: the event type (if it is a short, plain string) and nothing about the buyer. A paid event that lands
    // here means a field name or product id did not match, which the founder needs to notice.
    const t = (json as { type?: unknown } | null)?.type;
    console.warn("[billing] event not acted on", typeof t === "string" && /^[a-z0-9_.]{1,60}$/.test(t) ? t : "unreadable");
    return reply(200, { ok: true, handled: "ignored" });
  }
  try {
    const result = await d.store.apply(change, d.now());
    // A refund we could not tie to the CURRENT subscription changes nothing: the founder must see that (end access by cancelling in Dodo).
    // Same for a top-up we could not credit (no active paid plan, limit reached, unknown payment): money may need returning.
    if (result === "ignored" && (change.kind === "refunded" || change.kind === "topup" || change.kind === "topup_refunded" || change.kind === "topup_refused")) console.warn("[billing] event not acted on", change.type);
    return reply(200, { ok: true, handled: result });
  } catch {
    console.warn("[billing] webhook store error"); // no event body, no e-mail
    return reply(500, { error: "store_failed" });
  }
}
