import { decide, type Subscription } from "./plans";
import { summarize } from "./summary";

/**
 * The one status the app UI reads per parent (card step, waiting screen, locked states).
 *  no_trial       never had a plan: show the card step
 *  trialing       inside the 7-day trial
 *  active         paid plan in good standing
 *  payment_failed Dodo is retrying or stopped renewals: fix the card in the portal
 *  ended          cancelled, expired or refunded (a cancelled plan may still have time: see canUseTutor)
 * Pure. `canUseTutor` is exactly the server gate's answer (also false when this period's hours are used up, status
 * unchanged); `canSubscribe` is the same rule the parent page uses to show a buy button (never a second checkout).
 */
export type ParentBillingStatus = "no_trial" | "trialing" | "active" | "payment_failed" | "ended";
export interface ParentBilling { status: ParentBillingStatus; canUseTutor: boolean; canSubscribe: boolean }

export function parentBilling(sub: Subscription | null, usedTurns: number, now: Date): ParentBilling {
  const d = decide(sub, usedTurns, now);
  const base = { canUseTutor: d.allowed, canSubscribe: summarize(sub, usedTurns, now).canSubscribe };
  if (!sub) return { status: "no_trial", ...base };
  if (sub.status === "past_due") return { status: "payment_failed", ...base };
  if (sub.status === "refunded" || sub.status === "canceled") return { status: "ended", ...base };
  // A trial or plan whose end date has passed without a confirming webhook is not usable: the gate says no, so say ended.
  if (!d.allowed && d.reason === "expired") return { status: "ended", ...base };
  return { status: sub.status === "trialing" ? "trialing" : "active", ...base };
}
