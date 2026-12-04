import "server-only";
import { paymentsMode } from "./config";
import { dodoConfig, dodoProvider } from "./dodo";
import type { PaymentProvider } from "./provider";

/** The provider in use, or null when payments are off or its settings are missing/inconsistent (callers answer 503). */
export function activeProvider(env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): PaymentProvider | null {
  const cfg = dodoConfig(paymentsMode(env), env);
  return cfg ? dodoProvider(cfg, fetchImpl) : null;
}
