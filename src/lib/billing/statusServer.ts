import "server-only";
import { paymentsMode } from "./config";
import { pgStore } from "./store";
import { parentBilling, type ParentBilling } from "./status";

/**
 * The single function the UI build calls. `payments: false` = PAYMENTS_MODE is off (closed beta, no gate): the UI must
 * not lock anything. A database failure throws: callers show a calm retry, never a lock or a blank.
 */
export async function getParentBilling(email: string, now: Date = new Date()): Promise<ParentBilling & { payments: boolean }> {
  if (paymentsMode() === "off") return { status: "no_trial", canUseTutor: true, canSubscribe: false, payments: false };
  const { sub, usedTurns } = await pgStore.lookup(email);
  return { ...parentBilling(sub, usedTurns, now), payments: true };
}
