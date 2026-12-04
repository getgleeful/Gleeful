import "server-only";

/**
 * PAYMENTS_MODE is the one switch for charging:
 *  - "off" (default, anything unrecognised): no billing check. Closed beta behaviour is unchanged.
 *  - "sandbox": the billing check is ON (a parent needs a trial or plan), webhooks are accepted. Dodo test mode only (DODO_ENV=test_mode).
 *  - "live": same as sandbox, for real money (DODO_ENV=live_mode). Flipping this is the founder's decision (docs/BILLING_GO_LIVE.md).
 */
export type PaymentsMode = "off" | "sandbox" | "live";
export function paymentsMode(env: Record<string, string | undefined> = process.env): PaymentsMode {
  const v = (env.PAYMENTS_MODE ?? "").trim().toLowerCase();
  return v === "sandbox" || v === "live" ? v : "off";
}
