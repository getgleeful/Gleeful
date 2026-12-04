import { describe, it, expect } from "vitest";
import { decide, PLANS, TRIAL_MINUTES, turnsForMinutes, isPlanId } from "@/lib/billing/plans";

const NOW = new Date("2026-12-01T00:00:00Z");
const future = "2026-12-10T00:00:00.000Z";
const past = "2026-11-20T00:00:00.000Z";

describe("plans and allowance", () => {
  it("matches the founder's decisions", () => {
    expect(PLANS.solo).toMatchObject({ priceUsd: 29, monthlyMinutes: 600 });
    expect(PLANS.family).toMatchObject({ priceUsd: 79, monthlyMinutes: 2400 });
    expect(TRIAL_MINUTES).toBe(120);
  });
  it("rejects __proto__ style plan ids", () => {
    expect(isPlanId("__proto__")).toBe(false);
    expect(isPlanId("constructor")).toBe(false);
    expect(isPlanId("solo")).toBe(true);
  });
  it("no subscription, refunded, past_due: no access", () => {
    expect(decide(null, 0, NOW)).toEqual({ allowed: false, reason: "no_subscription" });
    expect(decide({ plan: "solo", status: "refunded", periodEnd: future }, 0, NOW)).toMatchObject({ allowed: false, reason: "inactive" });
    expect(decide({ plan: "solo", status: "past_due", periodEnd: future }, 0, NOW)).toMatchObject({ allowed: false, reason: "inactive" });
  });
  it("trial is capped at 2 hours of turns and ends on time", () => {
    const cap = turnsForMinutes(120);
    expect(decide({ plan: "family", status: "trialing", periodEnd: future }, cap - 1, NOW)).toMatchObject({ allowed: true, turnsLeft: 1, capTurns: cap });
    expect(decide({ plan: "family", status: "trialing", periodEnd: future }, cap, NOW)).toMatchObject({ allowed: false, reason: "cap_reached" });
    expect(decide({ plan: "solo", status: "trialing", periodEnd: past }, 0, NOW)).toMatchObject({ allowed: false, reason: "expired" });
    expect(decide({ plan: "solo", status: "trialing", periodEnd: null }, 0, NOW)).toMatchObject({ allowed: false, reason: "expired" });
  });
  it("active plans use their own monthly cap", () => {
    const solo = turnsForMinutes(600), fam = turnsForMinutes(2400);
    expect(decide({ plan: "solo", status: "active", periodEnd: future }, solo, NOW)).toMatchObject({ allowed: false, reason: "cap_reached" });
    expect(decide({ plan: "family", status: "active", periodEnd: future }, solo, NOW)).toMatchObject({ allowed: true });
    expect(decide({ plan: "family", status: "active", periodEnd: future }, fam, NOW)).toMatchObject({ allowed: false });
  });
  it("canceled keeps access only until the paid period ends", () => {
    expect(decide({ plan: "solo", status: "canceled", periodEnd: future }, 0, NOW)).toMatchObject({ allowed: true });
    expect(decide({ plan: "solo", status: "canceled", periodEnd: past }, 0, NOW)).toMatchObject({ allowed: false, reason: "expired" });
  });
  it("garbage usage numbers cannot raise the allowance", () => {
    expect(decide({ plan: "solo", status: "active", periodEnd: future }, -1e9, NOW)).toMatchObject({ allowed: true, capTurns: turnsForMinutes(600), turnsLeft: turnsForMinutes(600) });
    expect(decide({ plan: "solo", status: "active", periodEnd: future }, NaN, NOW)).toMatchObject({ allowed: true });
  });
});
