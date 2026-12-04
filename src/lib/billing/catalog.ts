import "server-only";
import { PRODUCT_ID } from "./dodo";

/**
 * Which optional products are configured, for public pages (/pricing) that must not offer what cannot be bought.
 * Reads product ids only (not secrets) and works whether or not payments are switched on. Same id rules as the Dodo
 * config (format; the 5-hour pack also under its old name DODO_PRODUCT_TOPUP).
 */
export function productCatalog(env: Record<string, string | undefined> = process.env) {
  const ok = (v: string | undefined) => PRODUCT_ID.test((v ?? "").trim());
  return {
    soloAnnual: ok(env.DODO_PRODUCT_SOLO_ANNUAL),
    familyAnnual: ok(env.DODO_PRODUCT_FAMILY_ANNUAL),
    topup5: ok(env.DODO_PRODUCT_TOPUP_5) || ok(env.DODO_PRODUCT_TOPUP),
    topup10: ok(env.DODO_PRODUCT_TOPUP_10),
  };
}
