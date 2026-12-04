import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import type { BillingChange } from "@/lib/billing/provider";
import type { BillingStore } from "@/lib/billing/store";
import type { Subscription } from "@/lib/billing/plans";

vi.mock("server-only", () => ({}));
vi.mock("postgres", () => ({ default: () => { throw new Error("no real database in unit tests"); } }));
const { dodoConfig, dodoProvider, mapDodoEvent, checkoutBody } = await import("@/lib/billing/dodo");
const { topupRule, minutesAfterTopupRefund } = await import("@/lib/billing/store");
const { handleWebhook } = await import("@/lib/billing/webhook");
const { TOPUP_PACKS, TOPUP_MAX_PER_WINDOW, capMinutes, decide, topupOffer, turnsForMinutes, topupPackLabel } = await import("@/lib/billing/plans");
const { summarize } = await import("@/lib/billing/summary");

const KEY = Buffer.alloc(32, 3);
const NOW = new Date("2026-12-10T00:00:00Z");
const TS = String(NOW.getTime() / 1000);
const PRODUCTS = { solo: "pdt_SoloTest0001", family: "pdt_FamilyTest001", topup5: "pdt_TopupTest0001", topup10: "pdt_TopupTenTest01" };
const ENV = { PAYMENTS_MODE: "sandbox", DODO_ENV: "test_mode", DODO_API_KEY: "test-api-key-not-real-000", DODO_WEBHOOK_SECRET: "whsec_" + KEY.toString("base64"), DODO_PRODUCT_SOLO: PRODUCTS.solo, DODO_PRODUCT_FAMILY: PRODUCTS.family, DODO_PRODUCT_TOPUP_5: PRODUCTS.topup5, DODO_PRODUCT_TOPUP_10: PRODUCTS.topup10 };
const END = "2026-12-31T00:00:00.000Z";
const ACTIVE: Subscription = { plan: "solo", status: "active", periodEnd: END };

describe("top-up product config", () => {
  it("optional: absent = that pack is not offered, subscriptions unaffected", () => {
    const { DODO_PRODUCT_TOPUP_5: _a, DODO_PRODUCT_TOPUP_10: _b, ...rest } = ENV; void _a; void _b;
    const c = dodoConfig("sandbox", rest)!;
    expect([c.products.topup5, c.products.topup10]).toEqual([null, null]);
    expect(dodoProvider(c).offers("topup5")).toBe(false);
    expect(dodoProvider(c).offers("solo")).toBe(true);
    const p = dodoProvider(dodoConfig("sandbox", ENV)!);
    expect([p.offers("topup5"), p.offers("topup10")]).toEqual([true, true]);
  });
  it("the old name DODO_PRODUCT_TOPUP still works for the 5-hour pack; the new name wins", () => {
    const { DODO_PRODUCT_TOPUP_5: _a, ...rest } = ENV; void _a;
    expect(dodoConfig("sandbox", { ...rest, DODO_PRODUCT_TOPUP: PRODUCTS.topup5 })!.products.topup5).toBe(PRODUCTS.topup5);
    expect(dodoConfig("sandbox", { ...ENV, DODO_PRODUCT_TOPUP: "pdt_OldNameOnly01" })!.products.topup5).toBe(PRODUCTS.topup5);
  });
  it("present but malformed or reusing another product's id: whole config off (a typo must be noticed)", () => {
    expect(dodoConfig("sandbox", { ...ENV, DODO_PRODUCT_TOPUP_5: "topup" })).toBeNull();
    expect(dodoConfig("sandbox", { ...ENV, DODO_PRODUCT_TOPUP_10: PRODUCTS.solo })).toBeNull();
    expect(dodoConfig("sandbox", { ...ENV, DODO_PRODUCT_TOPUP_10: PRODUCTS.topup5 })).toBeNull();
  });
  it("checkout body sells exactly the top-up product, once, with the locked e-mail", () => {
    expect(checkoutBody(dodoConfig("sandbox", ENV)!, "topup10", "mum@example.com", "https://getgleeful.com/parent?billing=topup")).toEqual({
      product_cart: [{ product_id: PRODUCTS.topup10, quantity: 1 }], customer: { email: "mum@example.com" },
      return_url: "https://getgleeful.com/parent?billing=topup", feature_flags: { allow_customer_editing_email: false }, metadata: { plan: "topup10" },
    });
    expect(checkoutBody(dodoConfig("sandbox", ENV)!, "topup5", "a@b.co", "https://x.test").product_cart).toEqual([{ product_id: PRODUCTS.topup5, quantity: 1 }]);
  });
  it("a top-up checkout without a configured product never calls Dodo", async () => {
    const { DODO_PRODUCT_TOPUP_10: _omit, ...rest } = ENV; void _omit;
    const f = vi.fn();
    expect(await dodoProvider(dodoConfig("sandbox", rest)!, f as unknown as typeof fetch).createCheckout({ plan: "topup10", email: "a@b.co", returnUrl: "https://x.test" })).toMatchObject({ ok: false });
    expect(f).not.toHaveBeenCalled();
  });
});

describe("top-up webhook mapping (payload fields UNVERIFIED)", () => {
  const pay = (data: Record<string, unknown>) => ({ type: "payment.succeeded", timestamp: "2026-12-10T00:00:00Z", data: { payload_type: "Payment", payment_id: "pay_1", total_amount: 2500, customer: { customer_id: "cus_1", email: "Mum@Example.com" }, ...data } });
  const m = (j: unknown) => mapDodoEvent(j, "msg_1", PRODUCTS);
  it("product_id or product_cart[].product_id = the top-up product -> topup keyed by payment id", () => {
    expect(m(pay({ product_id: PRODUCTS.topup5 }))).toMatchObject({ kind: "topup", email: "mum@example.com", paymentId: "pay_1", periodEnd: null, plan: null, topupMinutes: 300 });
    expect(m(pay({ product_cart: [{ product_id: PRODUCTS.topup5, quantity: 1 }] }))).toMatchObject({ kind: "topup", paymentId: "pay_1", topupMinutes: 300 });
  });
  it("the 10-hour pack adds 600 minutes", () => {
    expect(m(pay({ product_id: PRODUCTS.topup10, total_amount: 4000 }))).toMatchObject({ kind: "topup", topupMinutes: 600 });
    expect(m(pay({ product_cart: [{ product_id: PRODUCTS.topup10 }] }))).toMatchObject({ topupMinutes: 600 });
  });
  it("no amount, a 0 amount or no payment id: not acted on; a mixed cart is recorded, never credited", () => {
    expect(m(pay({ product_id: PRODUCTS.topup5, total_amount: 0 }))).toBeNull();
    expect(m(pay({ product_id: PRODUCTS.topup5, total_amount: undefined }))).toBeNull();
    expect(m(pay({ product_id: PRODUCTS.topup5, payment_id: undefined }))).toBeNull();
    // a cart mixing products took money we will not credit: recorded as paid, not credited (topup_refused), never credited
    expect(m(pay({ product_cart: [{ product_id: PRODUCTS.topup5 }, { product_id: PRODUCTS.family }] }))).toMatchObject({ kind: "topup_refused" });
    expect(m(pay({ product_cart: [{ product_id: PRODUCTS.topup5 }, { product_id: PRODUCTS.topup10 }] }))).toMatchObject({ kind: "topup_refused" });
    expect(m(pay({ product_id: PRODUCTS.topup5, customer: { customer_id: "cus_1" } }))).toBeNull(); // must name the buyer
  });
  it("with top-ups off, a top-up product's payment is not a subscription payment either", () => {
    expect(mapDodoEvent(pay({ product_id: PRODUCTS.topup5 }), "msg_1", { solo: PRODUCTS.solo, family: PRODUCTS.family })).toBeNull(); // no subscription_id
  });
  it("a refund with a payment id and no subscription = topup_refunded; partial refunds ignored", () => {
    const r = (d: Record<string, unknown>) => m({ type: "refund.succeeded", timestamp: "2026-12-11T00:00:00Z", data: { payment_id: "pay_1", ...d } });
    expect(r({})).toMatchObject({ kind: "topup_refunded", paymentId: "pay_1", email: null });
    expect(r({ is_partial: true })).toBeNull();
    expect(r({ subscription_id: "sub_1" })).toMatchObject({ kind: "refunded" });
  });
});

describe("top-up rules", () => {
  const cur = (status: "trialing" | "active" | "past_due" | "canceled" | "refunded", end = END) => ({ status, periodEnd: new Date(end) });
  it("grant only on a PAID active plan whose period is running, under 4 per period", () => {
    expect(topupRule(cur("active"), 0, NOW)).toBe("grant");
    expect(topupRule(cur("active"), 3, NOW)).toBe("grant");
    expect(topupRule(cur("active"), 4, NOW)).toBe("ignore"); // 5th
    for (const s of ["trialing", "past_due", "canceled", "refunded"] as const) expect(topupRule(cur(s), 0, NOW), s).toBe("ignore");
    expect(topupRule(cur("active", "2026-12-01T00:00:00Z"), 0, NOW)).toBe("ignore");
    expect(topupRule(null, 0, NOW)).toBe("ignore");
  });
  it("cap math: plan minutes (or trial cap) + this period's bonus", () => {
    expect(capMinutes({ ...ACTIVE, bonusMinutes: 300 })).toBe(900);
    expect(capMinutes({ ...ACTIVE, plan: "family", bonusMinutes: 600 })).toBe(3000);
    expect(capMinutes({ plan: "solo", status: "trialing", periodEnd: END, bonusMinutes: 300 })).toBe(420);
    expect(capMinutes({ ...ACTIVE, bonusMinutes: -50 })).toBe(600);
    const cap = turnsForMinutes(600);
    expect(decide(ACTIVE, cap, NOW)).toMatchObject({ allowed: false, reason: "cap_reached" });
    expect(decide({ ...ACTIVE, bonusMinutes: 300 }, cap, NOW)).toMatchObject({ allowed: true, capTurns: turnsForMinutes(900) });
    expect(summarize({ ...ACTIVE, bonusMinutes: 300 }, 0, NOW).detail).toContain("of 900 minutes");
  });
  it("period rollover: the new period has no bonus (the lookup keys bonus by period end)", () => {
    expect(capMinutes({ ...ACTIVE, periodEnd: "2027-01-31T00:00:00.000Z" })).toBe(600);
  });
  it("refund removes the top-up's minutes, never below what was used, and keeps 0 for a finished period", () => {
    const t = { minutes: 300, periodEnd: new Date(END) };
    expect(minutesAfterTopupRefund(t, ACTIVE, 300, 0)).toBe(0); // unused: all removed
    expect(minutesAfterTopupRefund(t, ACTIVE, 300, turnsForMinutes(700))).toBeGreaterThanOrEqual(100); // 100 of it used
    const kept = minutesAfterTopupRefund(t, ACTIVE, 300, turnsForMinutes(700));
    expect(turnsForMinutes(600 + kept)).toBeGreaterThanOrEqual(turnsForMinutes(700));
    expect(turnsForMinutes(600 + kept - 1)).toBeLessThan(turnsForMinutes(700));
    expect(minutesAfterTopupRefund(t, ACTIVE, 300, turnsForMinutes(900))).toBe(300); // all used: nothing to take back
    expect(minutesAfterTopupRefund(t, { ...ACTIVE, periodEnd: "2027-01-31T00:00:00.000Z" }, 0, 0)).toBe(0);
    expect(minutesAfterTopupRefund(t, null, 0, 0)).toBe(0);
  });
  it("offer: none on trial/unpaid/ended, available on active, prominent when the month is used up, limit after 4", () => {
    expect(topupOffer(null, 0, NOW)).toBe("none");
    for (const s of ["trialing", "past_due", "canceled", "refunded"] as const) expect(topupOffer({ ...ACTIVE, status: s }, 0, NOW), s).toBe("none");
    expect(topupOffer({ ...ACTIVE, periodEnd: "2026-12-01T00:00:00.000Z" }, 0, NOW)).toBe("none");
    expect(topupOffer(ACTIVE, 0, NOW)).toBe("available");
    expect(topupOffer(ACTIVE, turnsForMinutes(600), NOW)).toBe("prominent");
    expect(topupOffer({ ...ACTIVE, topups: 4 }, 0, NOW)).toBe("limit");
    expect(TOPUP_PACKS).toEqual({ topup5: { minutes: 300, priceUsd: 25 }, topup10: { minutes: 600, priceUsd: 40 } });
    expect(TOPUP_MAX_PER_WINDOW).toBe(4);
    expect([topupPackLabel("topup5"), topupPackLabel("topup10")]).toEqual(["About 5 hours · US$25", "About 10 hours · US$40 (best value)"]);
  });
});

describe("top-up webhook end to end (fake store mirrors the real store's rules)", () => {
  class TopupStore implements BillingStore {
    sub: Subscription | null = ACTIVE;
    events = new Set<string>();
    topups = new Map<string, { minutes: number; periodEnd: Date; refunded: boolean }>();
    async lookup() { return { sub: this.sub, usedTurns: 0 }; }
    async addTurn() {}
    async customerId() { return null; }
    async apply(c: BillingChange, now: Date) {
      if (this.events.has(c.eventId)) return "duplicate" as const;
      this.events.add(c.eventId);
      if (c.kind === "topup") {
        const end = this.sub?.periodEnd ? new Date(this.sub.periodEnd) : null;
        const n = [...this.topups.values()].filter((t) => !t.refunded && end && t.periodEnd.getTime() === end.getTime()).length;
        if (topupRule(this.sub ? { status: this.sub.status, periodEnd: end } : null, n, now) === "ignore") return "ignored" as const;
        if (this.topups.has(c.paymentId!)) return "duplicate" as const;
        this.topups.set(c.paymentId!, { minutes: c.topupMinutes!, periodEnd: end!, refunded: false });
        return "applied" as const;
      }
      if (c.kind === "topup_refunded") {
        const t = this.topups.get(c.paymentId ?? "");
        if (!t || t.refunded) return "ignored" as const;
        const bonus = [...this.topups.values()].filter((x) => x.periodEnd.getTime() === t.periodEnd.getTime()).reduce((a, x) => a + x.minutes, 0);
        this.topups.set(c.paymentId!, { ...t, minutes: minutesAfterTopupRefund(t, this.sub, bonus, 0), refunded: true });
        return "applied" as const;
      }
      return "ignored" as const;
    }
  }
  const provider = dodoProvider(dodoConfig("sandbox", ENV)!);
  const send = (st: TopupStore, id: string, type: string, data: Record<string, unknown>) => {
    const body = JSON.stringify({ type, timestamp: "2026-12-10T00:00:00Z", data: { payment_id: "pay_1", total_amount: 2500, product_id: PRODUCTS.topup5, customer: { customer_id: "cus_1", email: "mum@example.com" }, ...data } });
    const sig = "v1," + createHmac("sha256", KEY).update(`${id}.${TS}.${body}`).digest("base64");
    return handleWebhook(new Request("https://gleeful.test/api/dodo/webhook", { method: "POST", headers: { "webhook-id": id, "webhook-timestamp": TS, "webhook-signature": sig }, body }), { mode: "sandbox", provider, store: st, now: () => NOW });
  };
  let st: TopupStore;
  beforeEach(() => { st = new TopupStore(); });
  it("grant: a paid top-up adds 300 minutes to the current period", async () => {
    expect(await (await send(st, "msg_1", "payment.succeeded", {})).json()).toMatchObject({ handled: "applied" });
    expect(st.topups.get("pay_1")).toEqual({ minutes: 300, periodEnd: new Date(END), refunded: false });
  });
  it("duplicate webhook (same webhook-id, or a new id for the same payment) adds nothing more", async () => {
    await send(st, "msg_1", "payment.succeeded", {});
    expect(await (await send(st, "msg_1", "payment.succeeded", {})).json()).toMatchObject({ handled: "duplicate" });
    expect(await (await send(st, "msg_2", "payment.succeeded", {})).json()).toMatchObject({ handled: "duplicate" });
    expect(st.topups.size).toBe(1);
  });
  it("a top-up on a trial (or with no plan) is not acted on, and is logged", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    st.sub = { plan: "solo", status: "trialing", periodEnd: END };
    expect(await (await send(st, "msg_1", "payment.succeeded", {})).json()).toMatchObject({ handled: "ignored" });
    st.sub = null;
    expect(await (await send(st, "msg_2", "payment.succeeded", { payment_id: "pay_2" })).json()).toMatchObject({ handled: "ignored" });
    expect(st.topups.size).toBe(0);
    expect(warn).toHaveBeenCalledWith("[billing] event not acted on", "payment.succeeded");
    warn.mockRestore();
  });
  it("refund of that payment removes its unused minutes; an unknown payment's refund changes nothing", async () => {
    await send(st, "msg_1", "payment.succeeded", {});
    expect(await (await send(st, "msg_2", "refund.succeeded", { payment_id: "pay_9", product_id: undefined })).json()).toMatchObject({ handled: "ignored" });
    expect(await (await send(st, "msg_3", "refund.succeeded", { product_id: undefined })).json()).toMatchObject({ handled: "applied" });
    expect(st.topups.get("pay_1")).toMatchObject({ minutes: 0, refunded: true });
  });
});

describe("checkout route: top-up", () => {
  const P = "123e4567-e89b-42d3-a456-426614174000";
  beforeEach(() => { vi.resetModules(); vi.unstubAllGlobals(); });
  const load = async (sub: Subscription | null, used = 0, env: Record<string, string> = ENV) => {
    vi.resetModules();
    for (const k of Object.keys(ENV)) delete process.env[k];
    Object.assign(process.env, env);
    vi.doMock("@/lib/events/record", () => ({ recordEvent: async () => {} }));
    vi.doMock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({}) }));
    vi.doMock("@/lib/auth/parent", () => ({ currentParent: async () => ({ id: P, email: "mum@example.com" }) }));
    vi.doMock("@/lib/billing/store", () => ({ pgStore: { lookup: async () => ({ sub, usedTurns: used }) } }));
    const bodies: Record<string, unknown>[] = [];
    const f = vi.fn(async (_u: string, i: RequestInit) => { bodies.push(JSON.parse(String(i.body))); return new Response(JSON.stringify({ checkout_url: "https://test.checkout.dodopayments.com/s/1" })); });
    vi.stubGlobal("fetch", f);
    return { GET: (await import("@/app/api/checkout/route")).GET, f, bodies };
  };
  const req = (plan = "topup") => new NextRequest(`https://gleeful.example/api/checkout?plan=${plan}`, { headers: { "sec-fetch-site": "same-origin" } });
  const future: Subscription = { plan: "solo", status: "active", periodEnd: "2099-01-01T00:00:00.000Z" };
  it("a paid active parent gets the top-up checkout (not blocked by the live-plan rule), returning to ?billing=topup", async () => {
    const { GET, bodies } = await load(future);
    const r = await GET(req());
    expect(r.status).toBe(303);
    expect(bodies[0]).toMatchObject({ product_cart: [{ product_id: PRODUCTS.topup5, quantity: 1 }], return_url: expect.stringMatching(/\/parent\?billing=topup$/) });
  });
  it("the same active parent is still refused a second SUBSCRIPTION", async () => {
    const { GET, f } = await load(future);
    expect((await GET(req("solo"))).headers.get("location")).toBe("https://gleeful.example/parent");
    expect(f).not.toHaveBeenCalled();
  });
  it("trial, unpaid, ended or no plan: back to the parent page, no checkout", async () => {
    for (const sub of [null, { ...future, status: "trialing" as const }, { ...future, status: "past_due" as const }, { ...future, status: "canceled" as const }, { ...future, periodEnd: "2020-01-01T00:00:00.000Z" }]) {
      const { GET, f } = await load(sub);
      expect((await GET(req())).headers.get("location"), JSON.stringify(sub)).toBe("https://gleeful.example/parent");
      expect(f).not.toHaveBeenCalled();
    }
  });
  it("the 5th top-up in a period is refused at checkout", async () => {
    const { GET, f } = await load({ ...future, topups: 4 });
    expect((await GET(req())).headers.get("location")).toBe("https://gleeful.example/parent");
    expect(f).not.toHaveBeenCalled();
  });
  it("top-up product not configured: 404", async () => {
    const { DODO_PRODUCT_TOPUP_5: _omit, ...rest } = ENV; void _omit;
    expect((await (await load(future, 0, rest)).GET(req())).status).toBe(404);
  });
  it("the 10-hour pack sells its own product; a pack with an interval is not sold", async () => {
    const { GET, bodies } = await load(future);
    expect((await GET(req("topup10"))).status).toBe(303);
    expect(bodies[0]).toMatchObject({ product_cart: [{ product_id: PRODUCTS.topup10, quantity: 1 }] });
    expect((await GET(new (await import("next/server")).NextRequest("https://gleeful.example/api/checkout?plan=topup10&interval=year", { headers: { "sec-fetch-site": "same-origin" } }))).status).toBe(404);
  });
});

describe("parent page wording", () => {
  it("says plainly what a top-up is and when unused hours end", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/app/parent/BillingSection.tsx", "utf8");
    expect(src).toContain("Adds the hours to this month. Unused top-up hours end when this month's hours reset.");
    expect(src).toContain("topupPackLabel(p)");
  });
});
