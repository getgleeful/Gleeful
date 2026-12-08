import { TURNS_PER_MINUTE, capMinutes, decide, type Subscription } from "./plans";

export interface BillingSummary {
  headline: string;
  detail: string;
  canSubscribe: boolean;
}

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }) : "");
const minutes = (turns: number) => Math.round(turns / TURNS_PER_MINUTE);

/** Plain-words status for the parent area. Minutes are ESTIMATES (turns divided by 2.7) and are labelled that way. */
export function summarize(sub: Subscription | null, usedTurns: number, now: Date): BillingSummary {
  const d = decide(sub, usedTurns, now);
  if (!sub) return { headline: "Try Gleeful free for 7 days", detail: "Pick a plan and your child can start learning with Leo or Mia today. You pay nothing for the first 7 days, and you can cancel any time.", canSubscribe: true };
  const cap = capMinutes(sub);
  const trialish = sub.status === "trialing" || (sub.status === "canceled" && sub.wasTrial === true);
  const used = `About ${minutes(usedTurns)} of ${cap} minutes used (an estimate).`;
  if (sub.status === "refunded") return { headline: "Refunded", detail: "This purchase was refunded, so the live AI teacher is off. You can start again any time.", canSubscribe: true };
  if (sub.status === "past_due") return { headline: "Payment didn't go through", detail: "The live AI teacher is paused until the payment is fixed. Update your card with Manage billing below.", canSubscribe: false };
  if (!d.allowed && d.reason === "expired") {
    // Still trialing/active after the end date = the subscription exists and its payment is not confirmed yet: no second checkout.
    if (sub.status !== "canceled") return { headline: sub.status === "trialing" ? "Trial ended" : "Plan ended", detail: "Your next payment hasn't been confirmed yet. If it went through, this updates within a few minutes; if not, update your card with Manage billing below.", canSubscribe: false };
    return { headline: sub.wasTrial ? "Trial ended" : "Plan ended", detail: "Choose a plan to keep using the live AI teacher.", canSubscribe: true };
  }
  // A trial already has a subscription (card on file, first charge on day 8): never offer a second checkout.
  if (!d.allowed && d.reason === "cap_reached") return { headline: trialish ? "Trial time used" : "This month's time is used", detail: trialish ? `${used} The trial includes ${cap} minutes.${sub.status === "trialing" ? ` Your plan's full monthly time starts with the first payment on ${fmt(sub.periodEnd)}.` : ""}` : `${used} It resets at your next renewal on ${fmt(sub.periodEnd)}.`, canSubscribe: false };
  if (sub.status === "trialing") return { headline: "Free trial", detail: `${sub.plan[0].toUpperCase() + sub.plan.slice(1)} trial until ${fmt(sub.periodEnd)}, then it renews unless you cancel. ${used}`, canSubscribe: false };
  if (sub.status === "canceled") return { headline: "Cancelled", detail: `The live AI teacher works until ${fmt(sub.periodEnd)}, ${sub.wasTrial ? "the end of your free trial" : "the end of what you paid for"}. ${used}`, canSubscribe: false };
  return { headline: `${sub.plan[0].toUpperCase() + sub.plan.slice(1)} plan`, detail: `Renews around ${fmt(sub.periodEnd)}. ${used}`, canSubscribe: false };
}

/**
 * Which buy offer the parent page shows. Pure so it is tested.
 *  - none: they already have a live subscription (no second checkout).
 *  - confirming: just back from checkout and the webhook has not arrived yet (no buttons, so nobody pays twice).
 *  - trial: never had a plan (7-day free trial, card needed).
 *  - paid: had a plan before (any row): never shown trial copy.
 */
export type Offer = "none" | "confirming" | "trial" | "paid";
export function offerFor(sub: Subscription | null, summary: BillingSummary, justReturned: boolean): Offer {
  if (!summary.canSubscribe) return "none";
  if (justReturned) return "confirming";
  return sub ? "paid" : "trial";
}
