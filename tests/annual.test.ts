import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import type { BillingChange } from "@/lib/billing/provider";
import type { BillingStore } from "@/lib/billing/store";
import type { Subscription } from "@/lib/billing/plans";

vi.mock("server-only", () => ({}));
vi.mock("postgres", () => ({ default: () => { throw new Error("no real database in unit tests"); } }));
const { allowanceWindow, addMonthsClamped, annualSavingPercent, planPriceLabel, capMinutes } = await import("@/lib/billing/plans");
const { dodoConfig, mapDodoEvent, checkoutBody } = await import("@/lib/billing/dodo");
const { topupRule, minutesAfterTopupRefund, periodEndFor } = await import("@/lib/billing/store");
const { usageBar } = await import("@/lib/billing/usage");
const { checkoutItemFrom, planHref } = await import("@/lib/billing/links");
const { entitlementFor } = await import("@/lib/auth/parent");

const Y = (s: string) => new Date(s);
const win = (periodStart: string | null, periodEnd: string, now: string) => allowanceWindow({ status: "active", interval: "year", periodStart, periodEnd }, Y(now));

describe("addMonthsClamped", () => {
  it("keeps the day, clamping to the month's last day", () => {
    expect(addMonthsClamped(Y("2027-01-31T10:00:00Z"), 1).toISOString()).toBe("2027-02-28T10:00:00.000Z");
    expect(addMonthsClamped(Y("2028-01-31T10:00:00Z"), 1).toISOString()).toBe("2028-02-29T10:00:00.000Z");
    expect(addMonthsClamped(Y("2027-01-31T10:00:00Z"), 2).toISOString()).toBe("2027-03-31T10:00:00.000Z"); // from the anchor, not chained
    expect(addMonthsClamped(Y("2027-03-31T00:00:00Z"), -12).toISOString()).toBe("2026-03-31T00:00:00.000Z");
  });
});

describe("allowance windows (annual plans reset monthly)", () => {
  it("start mid-month: the month slice containing now", () => {
    expect(win("2026-03-15T00:00:00Z", "2027-03-15T00:00:00Z", "2026-07-20T00:00:00Z")).toEqual({ start: "2026-07-15T00:00:00.000Z", end: "2026-08-15T00:00:00.000Z" });
    expect(win("2026-03-15T00:00:00Z", "2027-03-15T00:00:00Z", "2026-03-15T00:00:00Z")).toEqual({ start: "2026-03-15T00:00:00.000Z", end: "2026-04-15T00:00:00.000Z" });
    // exactly on a boundary: the new window
    expect(win("2026-03-15T00:00:00Z", "2027-03-15T00:00:00Z", "2026-08-15T00:00:00Z")!.start).toBe("2026-08-15T00:00:00.000Z");
  });
  it("leap year with a Jan 31 anchor: Feb 29 2028, then back to the 31st", () => {
    expect(win("2028-01-31T00:00:00Z", "2029-01-31T00:00:00Z", "2028-02-15T00:00:00Z")!.end).toBe("2028-02-29T00:00:00.000Z");
    expect(win("2028-01-31T00:00:00Z", "2029-01-31T00:00:00Z", "2028-03-01T00:00:00Z")).toEqual({ start: "2028-02-29T00:00:00.000Z", end: "2028-03-31T00:00:00.000Z" });
  });
  it("Jan 31 anchor in a normal year: Feb 28, then Mar 31, Apr 30", () => {
    expect(win("2027-01-31T00:00:00Z", "2028-01-31T00:00:00Z", "2027-02-10T00:00:00Z")!.end).toBe("2027-02-28T00:00:00.000Z");
    expect(win("2027-01-31T00:00:00Z", "2028-01-31T00:00:00Z", "2027-03-05T00:00:00Z")!.end).toBe("2027-03-31T00:00:00.000Z");
    expect(win("2027-01-31T00:00:00Z", "2028-01-31T00:00:00Z", "2027-04-05T00:00:00Z")!.end).toBe("2027-04-30T00:00:00.000Z");
  });
  it("the last window ends at the period end, even when that is less than a month", () => {
    expect(win("2026-01-10T00:00:00Z", "2026-12-20T00:00:00Z", "2026-12-15T00:00:00Z")).toEqual({ start: "2026-12-10T00:00:00.000Z", end: "2026-12-20T00:00:00.000Z" });
    // after the period end (renewal not in yet): still the last window, never beyond the period
    expect(win("2026-01-10T00:00:00Z", "2026-12-20T00:00:00Z", "2026-12-25T00:00:00Z")!.end).toBe("2026-12-20T00:00:00.000Z");
  });
  it("start unknown or stale: derived as period end minus 12 months", () => {
    expect(win(null, "2027-03-15T00:00:00Z", "2026-07-20T00:00:00Z")!.end).toBe("2026-08-15T00:00:00.000Z");
    expect(win("2024-01-01T00:00:00Z", "2027-03-15T00:00:00Z", "2026-07-20T00:00:00Z")!.end).toBe("2026-08-15T00:00:00.000Z");
  });
  it("monthly plans and trials (also annual-product trials): the window is the billing period", () => {
    expect(allowanceWindow({ status: "active", interval: "month", periodEnd: "2026-12-31T00:00:00Z" }, Y("2026-12-10T00:00:00Z"))!.end).toBe("2026-12-31T00:00:00.000Z");
    expect(allowanceWindow({ status: "active", periodEnd: "2026-12-31T00:00:00Z" }, Y("2026-12-10T00:00:00Z"))!.end).toBe("2026-12-31T00:00:00.000Z");
    expect(allowanceWindow({ status: "trialing", interval: "year", periodEnd: "2026-12-15T00:00:00Z" }, Y("2026-12-10T00:00:00Z"))!.end).toBe("2026-12-15T00:00:00.000Z");
    expect(allowanceWindow({ status: "active", periodEnd: null }, Y("2026-12-10T00:00:00Z"))).toBeNull();
  });
});

describe("annual usage resets monthly", () => {
  const NOW = Y("2026-07-20T00:00:00Z");
  const annual: Subscription = { plan: "solo", status: "active", interval: "year", periodStart: "2026-03-15T00:00:00.000Z", periodEnd: "2027-03-15T00:00:00.000Z", windowEnd: "2026-08-15T00:00:00.000Z" };
  it("the allowance is the MONTHLY 10 h, not 120 h a year", () => {
    expect(capMinutes(annual)).toBe(600);
    expect(capMinutes({ ...annual, plan: "family" })).toBe(2400);
  });
  it("the gate counts turns against the window, not the yearly period", async () => {
    const store: BillingStore = { lookup: async () => ({ sub: annual, usedTurns: 0 }), apply: async () => "ignored", addTurn: async () => {}, customerId: async () => null };
    expect(await entitlementFor("a@b.co", store, NOW)).toEqual({ entitled: true, usage: { email: "a@b.co", periodEnd: "2026-08-15T00:00:00.000Z" } });
  });
  it("the usage bar says it resets at the window end, not the yearly renewal", () => {
    expect(usageBar(annual, 0, NOW)!.label).toBe("About 10 h left of 10 h · resets August 15, 2026");
    expect(usageBar({ ...annual, status: "canceled" }, 0, NOW)!.label).toMatch(/resets August 15, 2026$/); // more windows still to come
    const last: Subscription = { ...annual, status: "canceled", windowEnd: annual.periodEnd! };
    expect(usageBar(last, 0, Y("2027-03-01T00:00:00Z"))!.label).toMatch(/· ends March 15, 2027$/);
  });
  it("top-ups attach to the current window and are refunded against it", () => {
    expect(topupRule({ status: "active", periodEnd: Y(annual.windowEnd!) }, 0, NOW)).toBe("grant");
    expect(minutesAfterTopupRefund({ minutes: 300, periodEnd: Y(annual.windowEnd!) }, annual, 300, 0)).toBe(0);
    // a top-up from last month's window: that window is over, nothing to take back from this one
    expect(minutesAfterTopupRefund({ minutes: 300, periodEnd: Y("2026-07-15T00:00:00Z") }, annual, 0, 0)).toBe(0);
    expect(minutesAfterTopupRefund({ minutes: 600, periodEnd: Y(annual.windowEnd!) }, annual, 600, 99999)).toBe(600);
  });
  it("an annual purchase with no date estimates a year, not a month", () => {
    const c: BillingChange = { eventId: "e", type: "subscription.active", kind: "purchased", email: "a@b.co", plan: "solo", status: "active", periodEnd: null, eventAt: null, customerId: null, subscriptionId: null, interval: "year" };
    expect(periodEndFor(c, Y("2026-01-01T00:00:00Z"))).toBe("2027-01-02T00:00:00.000Z");
  });
});

describe("interval mapping (product -> plan + interval)", () => {
  const PRODUCTS = { solo: "pdt_SoloTest0001", family: "pdt_FamilyTest001", soloAnnual: "pdt_SoloYearTest01", familyAnnual: "pdt_FamYearTest001" };
  const ev = (type: string, data: Record<string, unknown> = {}) => ({ type, timestamp: "2026-12-01T00:00:00Z", data: { subscription_id: "sub_1", customer: { customer_id: "cus_1", email: "a@b.co" }, created_at: "2026-12-01T00:00:00Z", next_billing_date: "2027-12-01T00:00:00Z", previous_billing_date: "2026-12-01T00:00:00Z", trial_period_days: 0, ...data } });
  const m = (j: unknown) => mapDodoEvent(j, "msg_1", PRODUCTS);
  it("annual products map to the same plan ids with interval year; monthly to month", () => {
    expect(m(ev("subscription.active", { product_id: PRODUCTS.soloAnnual }))).toMatchObject({ plan: "solo", interval: "year", periodStart: "2026-12-01T00:00:00.000Z" });
    expect(m(ev("subscription.active", { product_id: PRODUCTS.familyAnnual }))).toMatchObject({ plan: "family", interval: "year" });
    expect(m(ev("subscription.renewed", { product_id: PRODUCTS.family }))).toMatchObject({ plan: "family", interval: "month" });
  });
  it("plan_changed carries the new interval and Dodo's dates (the store decides what to keep: see tests/billingReview2.test.ts)", () => {
    expect(m(ev("subscription.plan_changed", { product_id: PRODUCTS.soloAnnual }))).toMatchObject({ kind: "plan_changed", plan: "solo", interval: "year", periodEnd: "2027-12-01T00:00:00.000Z", periodStart: "2026-12-01T00:00:00.000Z" });
  });
  it("annual products are optional; a duplicate id switches the whole config off", () => {
    const env = { PAYMENTS_MODE: "sandbox", DODO_ENV: "test_mode", DODO_API_KEY: "test-api-key-not-real-000", DODO_WEBHOOK_SECRET: "whsec_" + Buffer.alloc(32, 1).toString("base64"), DODO_PRODUCT_SOLO: PRODUCTS.solo, DODO_PRODUCT_FAMILY: PRODUCTS.family };
    expect(dodoConfig("sandbox", env)!.products.soloAnnual).toBeNull();
    expect(dodoConfig("sandbox", { ...env, DODO_PRODUCT_SOLO_ANNUAL: PRODUCTS.soloAnnual })!.products.soloAnnual).toBe(PRODUCTS.soloAnnual);
    expect(dodoConfig("sandbox", { ...env, DODO_PRODUCT_SOLO_ANNUAL: PRODUCTS.solo })).toBeNull();
  });
});

describe("annual prices (honest maths vs 12 monthly payments)", () => {
  it("Solo 348 -> 300 is about 14% off; Family 948 -> 850 about 10% off", () => {
    expect(annualSavingPercent("solo")).toBe(14);
    expect(annualSavingPercent("family")).toBe(10);
    expect(planPriceLabel("solo", "year")).toBe("US$300/yr — about 14% off");
    expect(planPriceLabel("family", "year")).toBe("US$850/yr — about 10% off");
    expect(planPriceLabel("solo", "month")).toBe("US$29/month");
  });
  it("the pricing page has the Monthly / Annual toggle and reads prices from plans.ts", () => {
    // One plans implementation (PlanPicker, shared with the landing): a no-JS radio switch; ?billing=annual opens on Annual.
    const page = readFileSync("src/app/(marketing)/pricing/page.tsx", "utf8");
    expect(page).toMatch(/billing === "annual" \? "year" : "month"/);
    expect(page).toMatch(/<PlanPicker catalog=\{catalog\} initial=\{initial\}/);
    const src = readFileSync("src/components/landing/PlanPicker.tsx", "utf8");
    expect(src).toContain("annualSavingPercent(plan)");
    expect(src).toMatch(/PLANS\[plan\]\.annualUsd/);
    expect(readFileSync("src/app/parent/BillingSection.tsx", "utf8")).toContain('href="/parent?interval=year#plan-h"');
  });
});

describe("checkout picks the right product", () => {
  it("query -> item", () => {
    expect(checkoutItemFrom("solo", null)).toBe("solo");
    expect(checkoutItemFrom("solo", "month")).toBe("solo");
    expect(checkoutItemFrom("solo", "year")).toBe("solo_annual");
    expect(checkoutItemFrom("family", "year")).toBe("family_annual");
    expect(checkoutItemFrom("family", "week")).toBeNull();
    expect(checkoutItemFrom("topup", null)).toBe("topup5");
    expect(checkoutItemFrom("topup10", null)).toBe("topup10");
    expect(checkoutItemFrom("gold", "year")).toBeNull();
    expect(planHref("family", "year")).toBe("/api/checkout?plan=family&interval=year");
    expect(planHref("solo", "month")).toBe("/api/checkout?plan=solo");
  });
  const P = "123e4567-e89b-42d3-a456-426614174000";
  const ENV = { PAYMENTS_MODE: "sandbox", DODO_ENV: "test_mode", DODO_API_KEY: "test-api-key-not-real-000", DODO_WEBHOOK_SECRET: "whsec_" + Buffer.alloc(32, 2).toString("base64"), DODO_PRODUCT_SOLO: "pdt_SoloTest0001", DODO_PRODUCT_FAMILY: "pdt_FamilyTest001", DODO_PRODUCT_SOLO_ANNUAL: "pdt_SoloYearTest01", DODO_PRODUCT_FAMILY_ANNUAL: "pdt_FamYearTest001" };
  beforeEach(() => { vi.resetModules(); vi.unstubAllGlobals(); });
  const load = async (env: Record<string, string> = ENV, ready = true) => {
    vi.resetModules();
    for (const k of Object.keys(ENV)) delete process.env[k];
    Object.assign(process.env, env);
    vi.doMock("@/lib/events/record", () => ({ recordEvent: async () => {} }));
    vi.doMock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({}) }));
    vi.doMock("@/lib/auth/parent", () => ({ currentParent: async () => ({ id: P, email: "mum@example.com" }) }));
    vi.doMock("@/lib/billing/store", () => ({ annualReady: async () => ready, pgStore: { lookup: async () => ({ sub: null, usedTurns: 0 }) } }));
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, i: RequestInit) => { bodies.push(JSON.parse(String(i.body))); return new Response(JSON.stringify({ checkout_url: "https://test.checkout.dodopayments.com/s/1" })); }));
    return { GET: (await import("@/app/api/checkout/route")).GET, bodies };
  };
  const req = (q: string) => new NextRequest(`https://gleeful.example/api/checkout?${q}`, { headers: { "sec-fetch-site": "same-origin" } });
  it("interval=year sells the annual product with the same trial rules (no trial override)", async () => {
    const { GET, bodies } = await load();
    expect((await GET(req("plan=family&interval=year"))).status).toBe(303);
    expect(bodies[0].product_cart).toEqual([{ product_id: "pdt_FamYearTest001", quantity: 1 }]);
    expect(bodies[0]).not.toHaveProperty("subscription_data");
    expect((await GET(req("plan=solo"))).status).toBe(303);
    expect(bodies[1].product_cart).toEqual([{ product_id: "pdt_SoloTest0001", quantity: 1 }]);
  });
  it("annual not configured or a bad interval: 404", async () => {
    const { DODO_PRODUCT_FAMILY_ANNUAL: _o, ...rest } = ENV; void _o;
    expect((await (await load(rest)).GET(req("plan=family&interval=year"))).status).toBe(404);
    expect((await (await load()).GET(req("plan=solo&interval=decade"))).status).toBe(404);
  });
  it("N3: annual items are refused (503, no checkout) until the interval columns exist; monthly still sells", async () => {
    const { GET, bodies } = await load(ENV, false);
    const r = await GET(req("plan=solo&interval=year"));
    expect(r.status).toBe(503);
    expect(await r.text()).toMatch(/Annual plans aren't available yet/);
    expect(bodies).toHaveLength(0);
    expect((await GET(req("plan=solo"))).status).toBe(303);
  });
  it("checkout body for the annual item", () => {
    expect(checkoutBody(dodoConfig("sandbox", ENV)!, "solo_annual", "a@b.co", "https://x.test").metadata).toEqual({ plan: "solo_annual" });
  });
});
