import { describe, expect, it } from "vitest";
import { parentBilling } from "@/lib/billing/status";
import type { Subscription } from "@/lib/billing/plans";

const now = new Date("2026-12-10T00:00:00Z");
const future = "2026-12-17T00:00:00Z";
const past = "2026-12-01T00:00:00Z";
const sub = (o: Partial<Subscription>): Subscription => ({ plan: "solo", status: "active", periodEnd: future, ...o });

describe("parentBilling", () => {
  it("no row = no_trial, can subscribe, cannot use the tutor", () => {
    expect(parentBilling(null, 0, now)).toEqual({ status: "no_trial", canUseTutor: false, canSubscribe: true });
  });
  it("trial and active", () => {
    expect(parentBilling(sub({ status: "trialing" }), 0, now)).toMatchObject({ status: "trialing", canUseTutor: true, canSubscribe: false });
    expect(parentBilling(sub({}), 0, now)).toMatchObject({ status: "active", canUseTutor: true, canSubscribe: false });
  });
  it("past_due = payment_failed, locked, no second checkout", () => {
    expect(parentBilling(sub({ status: "past_due" }), 0, now)).toEqual({ status: "payment_failed", canUseTutor: false, canSubscribe: false });
  });
  it("cancelled keeps access until period end, then is locked; always 'ended'", () => {
    expect(parentBilling(sub({ status: "canceled" }), 0, now)).toMatchObject({ status: "ended", canUseTutor: true });
    expect(parentBilling(sub({ status: "canceled", periodEnd: past }), 0, now)).toMatchObject({ status: "ended", canUseTutor: false, canSubscribe: true });
  });
  it("refunded = ended", () => {
    expect(parentBilling(sub({ status: "refunded" }), 0, now)).toMatchObject({ status: "ended", canUseTutor: false, canSubscribe: true });
  });
  it("trial or plan past its end with no confirming webhook = ended, no second checkout", () => {
    expect(parentBilling(sub({ status: "trialing", periodEnd: past }), 0, now)).toEqual({ status: "ended", canUseTutor: false, canSubscribe: false });
    expect(parentBilling(sub({ periodEnd: past }), 0, now)).toMatchObject({ status: "ended", canUseTutor: false, canSubscribe: false });
  });
  it("hours used up keeps the status but locks the tutor", () => {
    expect(parentBilling(sub({ status: "trialing" }), 100000, now)).toMatchObject({ status: "trialing", canUseTutor: false });
  });
});
