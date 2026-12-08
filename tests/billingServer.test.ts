import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { handleBrain, makeDeps, type Deps } from "@/lib/brain/server/handler";
import { MemoryUsageStore } from "@/lib/brain/server/limits";
import type { Subscription } from "@/lib/billing/plans";
import type { BillingStore } from "@/lib/billing/store";
import type { BillingChange } from "@/lib/billing/provider";

vi.mock("server-only", () => ({}));
vi.mock("postgres", () => ({ default: () => { throw new Error("no real database in unit tests"); } }));
const { handleWebhook } = await import("@/lib/billing/webhook");
const { periodEndFor, ruleFor, statusFor, grantPeriodEnd } = await import("@/lib/billing/store");
const { dodoConfig, dodoProvider } = await import("@/lib/billing/dodo");
const { decide } = await import("@/lib/billing/plans");
const { entitlementFor } = await import("@/lib/auth/parent");
const { paymentsMode } = await import("@/lib/billing/config");
const { claimsToEmail } = await import("@/lib/auth/parent");
const { summarize, offerFor } = await import("@/lib/billing/summary");

const KEY = Buffer.alloc(32, 9);
const NOW = new Date("2026-12-01T00:00:00Z");
const TS = String(Math.floor(NOW.getTime() / 1000));
const PRODUCTS = { DODO_PRODUCT_SOLO: "pdt_SoloTest0001", DODO_PRODUCT_FAMILY: "pdt_FamilyTest001" };
const CFG = dodoConfig("sandbox", { DODO_ENV: "test_mode", DODO_API_KEY: "test-api-key-not-real-000", DODO_WEBHOOK_SECRET: "whsec_" + KEY.toString("base64"), ...PRODUCTS })!;
const PROVIDER = dodoProvider(CFG, (async () => { throw new Error("no network in unit tests"); }) as unknown as typeof fetch);
const sign = (id: string, body: string, key = KEY, ts = TS) => "v1," + createHmac("sha256", key).update(`${id}.${ts}.${body}`, "utf8").digest("base64");

class FakeStore implements BillingStore {
  subs = new Map<string, Subscription>();
  used = new Map<string, number>();
  events = new Set<string>();
  last = new Map<string, Date>();
  subIds = new Map<string, string | null>();
  fail = false;
  async lookup(email: string) {
    if (this.fail) throw new Error("db down");
    return { sub: this.subs.get(email) ?? null, usedTurns: this.used.get(email) ?? 0 };
  }
  async apply(change: BillingChange, now: Date) {
    if (this.fail) throw new Error("db down");
    const email = change.email;
    if (!email) return "ignored" as const;
    if (this.events.has(change.eventId)) return "duplicate" as const;
    this.events.add(change.eventId);
    const cur = this.subs.get(email);
    const last = this.last.get(email) ?? null;
    const v = ruleFor(change, cur ? { status: cur.status, lastEventAt: last, subscriptionId: this.subIds.get(email) ?? null } : null, now);
    if (v === "ignore") return "ignored" as const;
    const c = { ...change, status: statusFor(change, cur ?? null) };
    this.last.set(email, new Date(c.eventAt ?? now.toISOString()));
    if (v === "stop") { this.subs.set(email, { ...cur!, status: c.status }); return "applied" as const; }
    const plan = c.plan ?? cur!.plan;
    this.subs.set(email, { plan, status: c.status, periodEnd: grantPeriodEnd(c, plan, cur ? { status: cur.status, plan: cur.plan, periodEnd: cur.periodEnd ? new Date(cur.periodEnd) : null, subscriptionId: this.subIds.get(email) ?? null } : null, now) });
    if (c.subscriptionId) this.subIds.set(email, c.subscriptionId);
    return "applied" as const;
  }
  async addTurn(email: string) { this.used.set(email, (this.used.get(email) ?? 0) + 1); }
  async customerId() { return null; }
}

/** A Dodo-shaped envelope (field names UNVERIFIED, see src/lib/billing/dodo.ts). */
const event = (type: string, data: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => JSON.stringify({
  business_id: "bus_test", type, timestamp: "2026-12-01T00:00:00Z",
  data: { payload_type: "Subscription", subscription_id: "sub_1", product_id: PRODUCTS.DODO_PRODUCT_FAMILY, status: "active",
    customer: { customer_id: "cus_1", email: "Mum@Example.com", name: "x" }, created_at: "2026-12-01T00:00:00Z",
    next_billing_date: "2026-12-08T00:00:00Z", trial_period_days: 7, ...data },
  ...over,
});
let n = 0;
const hook = (body: string, headers?: Record<string, string>) => {
  const id = "msg_" + (++n);
  return new Request("https://gleeful.test/api/dodo/webhook", { method: "POST", headers: { "content-type": "application/json", ...(headers ?? { "webhook-id": id, "webhook-timestamp": TS, "webhook-signature": sign(id, body) }) }, body });
};
const signedAs = (id: string, body: string) => new Request("https://gleeful.test/api/dodo/webhook", { method: "POST", headers: { "webhook-id": id, "webhook-timestamp": TS, "webhook-signature": sign(id, body) }, body });
const D = (store: FakeStore, over: Partial<Parameters<typeof handleWebhook>[1]> = {}) => ({ mode: "sandbox" as const, provider: PROVIDER, store, now: () => NOW, ...over });

describe("webhook route logic (Dodo)", () => {
  let store: FakeStore;
  beforeEach(() => { store = new FakeStore(); });

  it("is closed while payments are off or the provider is not configured, and reads nothing", async () => {
    const b = event("subscription.active");
    expect((await handleWebhook(hook(b), D(store, { mode: "off" }))).status).toBe(503);
    expect((await handleWebhook(hook(b), D(store, { provider: null }))).status).toBe(503);
    expect(store.subs.size).toBe(0);
  });
  it("refuses a missing, wrong or tampered signature before looking at the body", async () => {
    const b = event("subscription.active");
    const bad: Record<string, string>[] = [
      {},
      { "webhook-id": "msg_x", "webhook-timestamp": TS, "webhook-signature": "v1,abc" },
      { "webhook-id": "msg_x", "webhook-timestamp": TS, "webhook-signature": sign("msg_x", b, Buffer.alloc(32, 1)) },
      { "webhook-id": "msg_x", "webhook-timestamp": TS, "webhook-signature": sign("msg_x", b + " ") },
      { "webhook-id": "msg_y", "webhook-timestamp": TS, "webhook-signature": sign("msg_x", b) },
    ];
    for (const h of bad) expect((await handleWebhook(hook(b, h), D(store))).status).toBe(401);
    expect(store.subs.size).toBe(0);
  });
  it("a signed trial start grants the trial until the trial end, keyed by the lower-cased e-mail", async () => {
    const r = await handleWebhook(hook(event("subscription.active")), D(store));
    expect(r.status).toBe(200);
    expect(store.subs.get("mum@example.com")).toMatchObject({ plan: "family", status: "trialing", periodEnd: "2026-12-08T00:00:00.000Z" });
  });
  it("a replayed delivery (same webhook-id) changes nothing", async () => {
    const b = event("subscription.active", { trial_period_days: 0 });
    expect(await (await handleWebhook(signedAs("msg_fixed", b), D(store))).json()).toMatchObject({ handled: "applied" });
    store.subs.set("mum@example.com", { plan: "family", status: "canceled", periodEnd: null });
    expect(await (await handleWebhook(signedAs("msg_fixed", b), D(store))).json()).toMatchObject({ handled: "duplicate" });
    expect(store.subs.get("mum@example.com")?.status).toBe("canceled");
  });
  it("a refund or cancel only changes a subscription that exists; it never creates access", async () => {
    const b = event("refund.succeeded", { payload_type: "Refund" });
    expect(await (await handleWebhook(hook(b), D(store))).json()).toMatchObject({ handled: "ignored" });
    expect(store.subs.size).toBe(0);
  });
  it("unknown or unreadable events are acknowledged and ignored", async () => {
    for (const b of [event("something.else"), JSON.stringify({ type: "subscription.active" }), JSON.stringify([1, 2]), event("subscription.active", { customer: { email: "not-an-email" } }), event("subscription.active", { product_id: "pdt_SomeoneElse01" })]) {
      const r = await handleWebhook(hook(b), D(store));
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ handled: "ignored" });
    }
    expect(store.subs.size).toBe(0);
  });
  it("bad JSON that is correctly signed is a 400; an oversized body is a 413", async () => {
    expect((await handleWebhook(hook("{not json"), D(store))).status).toBe(400);
    expect((await handleWebhook(hook("x".repeat(300 * 1024)), D(store))).status).toBe(413);
  });
  it("a database failure is a 500 (Dodo retries) and leaks nothing", async () => {
    store.fail = true;
    const r = await handleWebhook(hook(event("subscription.active")), D(store));
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toMatch(/db down|example\.com/);
  });
  it("trial -> first charge (renewed) -> cancel -> expired walks the statuses", async () => {
    await handleWebhook(hook(event("subscription.active")), D(store));
    await handleWebhook(hook(event("subscription.renewed", { next_billing_date: "2027-01-08T00:00:00Z" }, { timestamp: "2026-12-08T00:00:00Z" })), D(store));
    expect(store.subs.get("mum@example.com")).toMatchObject({ status: "active", periodEnd: "2027-01-08T00:00:00.000Z" });
    await handleWebhook(hook(event("subscription.cancelled", {}, { timestamp: "2026-12-09T00:00:00Z" })), D(store));
    expect(store.subs.get("mum@example.com")).toMatchObject({ status: "canceled", periodEnd: "2027-01-08T00:00:00.000Z" });
  });
  it("on_hold pauses; a later payment restores it with the plan we hold", async () => {
    await handleWebhook(hook(event("subscription.active", { trial_period_days: 0 })), D(store));
    await handleWebhook(hook(event("subscription.on_hold", {}, { timestamp: "2026-12-02T00:00:00Z" })), D(store));
    expect(store.subs.get("mum@example.com")?.status).toBe("past_due");
    await handleWebhook(hook(event("payment.succeeded", { payload_type: "Payment", product_id: undefined, total_amount: 7900 }, { timestamp: "2026-12-03T00:00:00Z" })), D(store));
    expect(store.subs.get("mum@example.com")).toMatchObject({ status: "active", plan: "family" });
  });
  it("on_hold pauses access; refund ends it", async () => {
    await handleWebhook(hook(event("subscription.active", { trial_period_days: 0 })), D(store));
    await handleWebhook(hook(event("subscription.on_hold", {}, { timestamp: "2026-12-02T00:00:00Z" })), D(store));
    expect(store.subs.get("mum@example.com")?.status).toBe("past_due");
    await handleWebhook(hook(event("refund.succeeded", { payload_type: "Refund" }, { timestamp: "2026-12-03T00:00:00Z" })), D(store));
    expect(store.subs.get("mum@example.com")?.status).toBe("refunded");
  });
});

describe("periodEndFor", () => {
  const c = (over: Partial<BillingChange>): BillingChange => ({ eventId: "e", type: "t", kind: "trial_started", email: "a@b.co", plan: "solo", status: "trialing", periodEnd: null, eventAt: null, customerId: null, subscriptionId: null, ...over });
  it("uses the event's own date, else 7 days for a trial and 32 for a paid period", () => {
    expect(periodEndFor(c({ periodEnd: "2026-12-30T00:00:00.000Z" }), NOW)).toBe("2026-12-30T00:00:00.000Z");
    expect(periodEndFor(c({}), NOW)).toBe("2026-12-08T00:00:00.000Z");
    expect(periodEndFor(c({ status: "active" }), NOW)).toBe("2027-01-02T00:00:00.000Z");
    expect(periodEndFor(c({ status: "canceled" }), NOW)).toBeNull();
  });
});

describe("entitlementFor (what /api/brain and the voice ask)", () => {
  const store = new FakeStore();
  it("no verified e-mail, no subscription: not entitled", async () => {
    expect((await entitlementFor(null, store, NOW)).entitled).toBe(false);
    expect(await entitlementFor("nobody@x.co", store, NOW)).toMatchObject({ entitled: false, denied: "no_subscription" });
  });
  it("a trial with allowance left is entitled and names where to count turns", async () => {
    store.subs.set("t@x.co", { plan: "solo", status: "trialing", periodEnd: "2026-12-05T00:00:00.000Z" });
    expect(await entitlementFor("t@x.co", store, NOW)).toEqual({ entitled: true, usage: { email: "t@x.co", periodEnd: "2026-12-05T00:00:00.000Z" } });
  });
  it("the 2-hour trial cap stops at 324 turns", async () => {
    store.used.set("t@x.co", 323);
    expect((await entitlementFor("t@x.co", store, NOW)).entitled).toBe(true);
    store.used.set("t@x.co", 324);
    expect(await entitlementFor("t@x.co", store, NOW)).toMatchObject({ entitled: false, denied: "cap_reached" });
  });
  it("fails closed when billing cannot be read", async () => {
    const down = new FakeStore(); down.fail = true;
    expect(await entitlementFor("t@x.co", down, NOW)).toMatchObject({ entitled: false, denied: "billing_unavailable" });
  });
});

describe("paymentsMode", () => {
  it("is off unless exactly sandbox or live", () => {
    expect(paymentsMode({})).toBe("off");
    for (const v of ["", "on", "true", "1", "LIVE ", "sandbox", "live"]) expect(["off", "sandbox", "live"]).toContain(paymentsMode({ PAYMENTS_MODE: v }));
    expect(paymentsMode({ PAYMENTS_MODE: "on" })).toBe("off");
    expect(paymentsMode({ PAYMENTS_MODE: " Live " })).toBe("live");
    expect(paymentsMode({ PAYMENTS_MODE: "sandbox" })).toBe("sandbox");
  });
});

describe("/api/brain gate", () => {
  const KEY = "test-key-not-real-0000";
  const body = { v: 1, learnerId: "learner_1", sessionId: "sess_1", tz: "Asia/Manila", world: "mars", teacher: "leo", session: 1, input: { kind: "text", text: "why is it red?" }, hintsUsed: 0, history: [], skills: [] };
  const post = () => new Request("https://gleeful.test/api/brain", { method: "POST", headers: { "content-type": "application/json", host: "gleeful.test", "x-forwarded-for": "203.0.113.9" }, body: JSON.stringify(body) });
  const ok = () => vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: "Iron rusted the rocks." }], usage: { input_tokens: 10, output_tokens: 5 } }), { status: 200 }));
  const mk = (parent: Deps["parent"], extra: Partial<Deps> = {}, f = ok()) => ({ f, d: makeDeps({ env: { apiKey: KEY, disabled: false }, parent, usage: new MemoryUsageStore(), fetchImpl: f as unknown as typeof fetch, now: () => 0, log: () => {}, ...extra }) });

  it("not entitled: 402 and the model is never called", async () => {
    const { f, d } = mk(async () => ({ id: "p1", consented: true, entitled: false, denied: "no_subscription" }));
    const r = await handleBrain(post(), d);
    expect(r.status).toBe(402);
    expect(await r.json()).toEqual({ error: "subscription_required" });
    expect(f).not.toHaveBeenCalled();
  });
  it("allowance used: 402 allowance_used", async () => {
    const { d } = mk(async () => ({ id: "p1", consented: true, entitled: false, denied: "cap_reached" }));
    expect(await (await handleBrain(post(), d)).json()).toEqual({ error: "allowance_used" });
  });
  it("billing unreadable: 503, closed", async () => {
    const { f, d } = mk(async () => ({ id: "p1", consented: true, entitled: false, denied: "billing_unavailable" }));
    expect((await handleBrain(post(), d)).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
  it("consent is still checked first", async () => {
    const { d } = mk(async () => ({ id: "p1", consented: false, entitled: true }));
    expect((await handleBrain(post(), d)).status).toBe(403);
  });
  it("entitled: answers and counts exactly one turn against the period", async () => {
    const counted: { email: string; periodEnd: string }[] = [];
    const { d } = mk(async () => ({ id: "p1", consented: true, entitled: true, usage: { email: "m@x.co", periodEnd: "2026-12-05T00:00:00.000Z" } }), { countTurn: async (u) => { counted.push(u); } });
    expect((await handleBrain(post(), d)).status).toBe(200);
    expect(counted).toEqual([{ email: "m@x.co", periodEnd: "2026-12-05T00:00:00.000Z" }]);
  });
  it("a counting failure never fails the lesson", async () => {
    const { d } = mk(async () => ({ id: "p1", consented: true, entitled: true, usage: { email: "m@x.co", periodEnd: "x" } }), { countTurn: async () => { throw new Error("db"); } });
    expect((await handleBrain(post(), d)).status).toBe(200);
  });
  it("billing off (entitled omitted): unchanged behaviour, nothing counted", async () => {
    const counted: unknown[] = [];
    const { d } = mk(async () => ({ id: "p1", consented: true }), { countTurn: async (u) => { counted.push(u); } });
    expect((await handleBrain(post(), d)).status).toBe(200);
    expect(counted).toEqual([]);
  });
});

describe("claimsToEmail", () => {
  it("reads only a well-formed string, lower-cased", () => {
    expect(claimsToEmail({ email: "Mum@Example.COM" })).toBe("mum@example.com");
    for (const bad of [null, {}, { email: 5 }, { email: "nope" }, { email: "a b@c.d" }, { email: "x".repeat(260) + "@c.de" }, "str"]) expect(claimsToEmail(bad)).toBeNull();
  });
});

describe("summarize (what a parent reads)", () => {
  const trial: Subscription = { plan: "solo", status: "trialing", periodEnd: "2026-12-05T00:00:00.000Z" };
  it("no plan: offers the trial, in plain words", () => {
    expect(summarize(null, 0, NOW)).toMatchObject({ headline: "Try Gleeful free for 7 days", canSubscribe: true });
  });
  it("trial: shows the end date and an estimate of minutes used, labelled as an estimate", () => {
    const r = summarize(trial, 27, NOW);
    expect(r.headline).toBe("Free trial");
    expect(r.detail).toContain("December 5, 2026");
    expect(r.detail).toContain("About 10 of 120 minutes used (an estimate)");
    expect(r.canSubscribe).toBe(false);
  });
  it("trial used up, expired, past due, refunded, cancelled each say what to do", () => {
    expect(summarize(trial, 324, NOW).headline).toBe("Trial time used");
    expect(summarize({ ...trial, periodEnd: "2026-11-01T00:00:00.000Z" }, 0, NOW).headline).toBe("Trial ended");
    expect(summarize({ ...trial, status: "past_due" }, 0, NOW).headline).toMatch(/Payment/);
    expect(summarize({ ...trial, status: "refunded" }, 0, NOW).headline).toBe("Refunded");
    const c = summarize({ plan: "family", status: "canceled", periodEnd: "2026-12-20T00:00:00.000Z" }, 0, NOW);
    expect(c.headline).toBe("Cancelled");
    expect(c.detail).toContain("December 20, 2026");
  });
  it("an active plan shows its own monthly allowance", () => {
    expect(summarize({ plan: "family", status: "active", periodEnd: "2026-12-20T00:00:00.000Z" }, 0, NOW).detail).toContain("of 2400 minutes");
  });
});

describe("ordering and abuse rules (ruleFor)", () => {
  const ch = (over: Partial<BillingChange>): BillingChange => ({ eventId: "e", type: "x", kind: "renewed", email: "a@b.co", plan: "solo", status: "active", periodEnd: null, eventAt: null, customerId: null, subscriptionId: null, ...over });
  const row = (status: "trialing" | "active" | "past_due" | "canceled" | "refunded", at: string | null = null, subscriptionId: string | null = null) => ({ status, lastEventAt: at ? new Date(at) : null, subscriptionId });
  const refund = (sub: string | null) => ch({ kind: "refunded", status: "refunded", subscriptionId: sub });
  it("a stop, an unknown plan, a bare payment or a plan change never creates access from nothing", () => {
    expect(ruleFor(refund("sub_1"), null, NOW)).toBe("ignore");
    expect(ruleFor(ch({ plan: null }), null, NOW)).toBe("ignore");
    expect(ruleFor(ch({ kind: "payment_ok" }), null, NOW)).toBe("ignore");
    expect(ruleFor(ch({ kind: "plan_changed" }), null, NOW)).toBe("ignore");
    expect(ruleFor(ch({ kind: "purchased" }), null, NOW)).toBe("grant");
  });
  it("a late payment or renewal of the SAME subscription cannot bring back a cancelled plan", () => {
    expect(ruleFor(ch({ kind: "payment_ok" }), row("canceled"), NOW)).toBe("ignore");
    expect(ruleFor(ch({ kind: "renewed" }), row("canceled"), NOW)).toBe("ignore");
    expect(ruleFor(ch({ kind: "renewed", subscriptionId: "sub_1" }), row("canceled", null, "sub_1"), NOW)).toBe("ignore");
    expect(ruleFor(ch({ kind: "purchased" }), row("canceled"), NOW)).toBe("grant"); // a genuinely new purchase
  });
  it("H2: a returning buyer's NEW subscription grants on payment or renewal, never on its trial start", () => {
    for (const st of ["canceled", "refunded"] as const) {
      expect(ruleFor(ch({ kind: "trial_started", status: "trialing", subscriptionId: "sub_2" }), row(st, null, "sub_1"), NOW), st).toBe("ignore");
      expect(ruleFor(ch({ kind: "payment_ok", plan: null, subscriptionId: "sub_2" }), row(st, null, "sub_1"), NOW), st).toBe("grant");
      expect(ruleFor(ch({ kind: "renewed", subscriptionId: "sub_2" }), row(st, null, "sub_1"), NOW), st).toBe("grant");
    }
    // a payment of some OTHER subscription never touches a live row
    expect(ruleFor(ch({ kind: "payment_ok", plan: null, subscriptionId: "sub_old" }), row("active", null, "sub_new"), NOW)).toBe("ignore");
    expect(ruleFor(ch({ kind: "payment_ok", plan: null, subscriptionId: "sub_old" }), row("past_due", null, "sub_new"), NOW)).toBe("ignore");
  });
  it("H3: a refund only stops access when it names the current subscription", () => {
    expect(ruleFor(refund("sub_1"), row("active", null, "sub_1"), NOW)).toBe("stop");
    expect(ruleFor(refund("sub_old"), row("active", null, "sub_new"), NOW)).toBe("ignore");
    expect(ruleFor(refund(null), row("active", null, "sub_1"), NOW)).toBe("ignore");
    expect(ruleFor(refund("sub_1"), row("active", null, null), NOW)).toBe("ignore");
    expect(ruleFor(refund("sub_1"), row("refunded", null, "sub_1"), NOW)).toBe("ignore");
  });
  it("H3: a renewal or payment of the same subscription dated after the refund lifts it; an earlier one does not", () => {
    const r = row("refunded", "2026-12-02T00:00:00.000Z", "sub_1");
    expect(ruleFor(ch({ kind: "renewed", subscriptionId: "sub_1", eventAt: "2026-12-03T00:00:00.000Z" }), r, NOW)).toBe("grant");
    expect(ruleFor(ch({ kind: "payment_ok", plan: null, subscriptionId: "sub_1", eventAt: "2026-12-03T00:00:00.000Z" }), r, NOW)).toBe("grant");
    expect(ruleFor(ch({ kind: "payment_ok", plan: null, subscriptionId: "sub_1", eventAt: "2026-12-01T00:00:00.000Z" }), r, NOW)).toBe("ignore");
  });
  it("refunded is terminal against later stops", () => {
    expect(ruleFor(ch({ kind: "canceled", status: "canceled" }), row("refunded"), NOW)).toBe("ignore");
  });
  it("an old subscription's stop cannot end a newer subscription", () => {
    expect(ruleFor(ch({ kind: "expired", status: "canceled", subscriptionId: "sub_old" }), row("active", null, "sub_new"), NOW)).toBe("ignore");
    expect(ruleFor(ch({ kind: "expired", status: "canceled", subscriptionId: "sub_new" }), row("active", null, "sub_new"), NOW)).toBe("stop");
  });
  it("an event dated before the last one applied is stale", () => {
    expect(ruleFor(ch({ kind: "purchased", eventAt: "2026-11-01T00:00:00.000Z" }), row("active", "2026-11-02T00:00:00.000Z"), NOW)).toBe("ignore");
    expect(ruleFor(ch({ kind: "purchased", eventAt: "2026-11-03T00:00:00.000Z" }), row("active", "2026-11-02T00:00:00.000Z"), NOW)).toBe("grant");
  });
  it("a trial start only creates: never downgrades a paying plan or gives a second trial", () => {
    const t = ch({ kind: "trial_started", status: "trialing" });
    expect(ruleFor(t, null, NOW)).toBe("grant");
    for (const s of ["active", "trialing", "canceled", "refunded", "past_due"] as const) expect(ruleFor(t, row(s), NOW)).toBe("ignore");
  });
  it("M3: subscription.active without created_at on the SAME subscription is a reactivation (active), not a trial", () => {
    const re = ch({ kind: "trial_started", status: "trialing", subscriptionId: "sub_1", maybeReactivation: true });
    expect(ruleFor(re, row("past_due", null, "sub_1"), NOW)).toBe("grant");
    expect(statusFor(re, { status: "past_due" })).toBe("active");
    expect(ruleFor(re, row("past_due", null, "sub_2"), NOW)).toBe("ignore");
    expect(statusFor(re, null)).toBe("trialing"); // brand new: a trial
  });
  it("M2: a plan change keeps the row's status (a trial stays a trial) and needs the same subscription", () => {
    const pc = ch({ kind: "plan_changed", plan: "family", subscriptionId: "sub_1" });
    expect(ruleFor(pc, row("trialing", null, "sub_1"), NOW)).toBe("grant");
    expect(statusFor(pc, { status: "trialing" })).toBe("trialing");
    expect(ruleFor(pc, row("active", null, "sub_1"), NOW)).toBe("grant");
    expect(ruleFor(pc, row("canceled", null, "sub_1"), NOW)).toBe("ignore");
    expect(ruleFor(pc, row("active", null, "sub_2"), NOW)).toBe("ignore");
  });
  it("a payment only repairs a trial or a failed payment of the same subscription", () => {
    expect(ruleFor(ch({ kind: "payment_ok", plan: null }), row("past_due"), NOW)).toBe("grant");
    expect(ruleFor(ch({ kind: "payment_ok", plan: null }), row("trialing"), NOW)).toBe("grant");
    expect(ruleFor(ch({ kind: "payment_ok", plan: null }), row("active"), NOW)).toBe("ignore");
  });
  it("a renewal or reactivation restores a past_due plan", () => {
    expect(ruleFor(ch({ kind: "renewed" }), row("past_due"), NOW)).toBe("grant");
    expect(ruleFor(ch({ kind: "purchased" }), row("past_due"), NOW)).toBe("grant");
  });
  it("end to end: refund, then a stale retry of the payment, leaves no access; a later renewal of the same subscription lifts it", async () => {
    const st = new FakeStore();
    await handleWebhook(hook(event("subscription.active", { trial_period_days: 0 })), D(st));
    await handleWebhook(hook(event("refund.succeeded", { payload_type: "Refund" }, { timestamp: "2026-12-02T00:00:00Z" })), D(st));
    expect(st.subs.get("mum@example.com")?.status).toBe("refunded");
    await handleWebhook(hook(event("payment.succeeded", { payload_type: "Payment", total_amount: 7900 }, { timestamp: "2026-12-01T00:00:01Z" })), D(st));
    expect(st.subs.get("mum@example.com")?.status).toBe("refunded");
    await handleWebhook(hook(event("subscription.renewed", { next_billing_date: "2027-01-03T00:00:00Z" }, { timestamp: "2026-12-03T00:00:00Z" })), D(st));
    expect(st.subs.get("mum@example.com")).toMatchObject({ status: "active", periodEnd: "2027-01-03T00:00:00.000Z" });
  });
  it("end to end: a refund of an OLD subscription does not end the new one, and is logged as not acted on", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const st = new FakeStore();
    await handleWebhook(hook(event("subscription.active", { trial_period_days: 0, subscription_id: "sub_new" })), D(st));
    await handleWebhook(hook(event("refund.succeeded", { payload_type: "Refund", subscription_id: "sub_old" }, { timestamp: "2026-12-02T00:00:00Z" })), D(st));
    expect(st.subs.get("mum@example.com")?.status).toBe("active");
    expect(warn).toHaveBeenCalledWith("[billing] event not acted on", "refund.succeeded");
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/example\.com|sub_old/);
    warn.mockRestore();
  });
});

describe("H4: a cancelled trial keeps the trial allowance", () => {
  it("decide and summarize use the 2 h trial cap until the trial end, not the monthly cap", () => {
    const cancelledTrial: Subscription = { plan: "family", status: "canceled", periodEnd: "2026-12-05T00:00:00.000Z", wasTrial: true };
    expect(decide(cancelledTrial, 323, NOW)).toMatchObject({ allowed: true, capTurns: 324 });
    expect(decide(cancelledTrial, 324, NOW)).toMatchObject({ allowed: false, reason: "cap_reached" });
    expect(decide({ ...cancelledTrial, wasTrial: false }, 324, NOW)).toMatchObject({ allowed: true });
    expect(summarize(cancelledTrial, 27, NOW).detail).toContain("of 120 minutes");
    expect(summarize(cancelledTrial, 27, NOW).detail).toContain("the end of your free trial");
    expect(summarize(cancelledTrial, 324, NOW)).toMatchObject({ headline: "Trial time used", canSubscribe: false });
  });
});

describe("H1/H2: what the parent page offers", () => {
  const s = (sub: Subscription | null, used = 0) => summarize(sub, used, NOW);
  const trial: Subscription = { plan: "solo", status: "trialing", periodEnd: "2026-12-05T00:00:00.000Z" };
  it("a live trial or plan never gets buy buttons (Manage billing instead), even when its time is used or its date passed", () => {
    for (const sub of [trial, { ...trial, status: "active" as const }, { ...trial, status: "past_due" as const }]) expect(offerFor(sub, s(sub), false), sub.status).toBe("none");
    expect(offerFor(trial, s(trial, 324), false)).toBe("none");
    const late = { ...trial, periodEnd: "2026-11-30T00:00:00.000Z" };
    expect(s(late)).toMatchObject({ headline: "Trial ended", canSubscribe: false });
    expect(offerFor(late, s(late), false)).toBe("none");
  });
  it("a new parent sees the trial; anyone with a row (cancelled, ended, refunded) sees 'no new free trial'", () => {
    expect(offerFor(null, s(null), false)).toBe("trial");
    const ended: Subscription = { plan: "solo", status: "canceled", periodEnd: "2026-11-30T00:00:00.000Z" };
    expect(offerFor(ended, s(ended), false)).toBe("paid");
    const refunded: Subscription = { plan: "solo", status: "refunded", periodEnd: null };
    expect(offerFor(refunded, s(refunded), false)).toBe("paid");
  });
  it("just back from checkout (?billing=return) before the webhook: confirming, no buttons", () => {
    expect(offerFor(null, s(null), true)).toBe("confirming");
  });
  it("the parent page wires these offers and the return flag", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/app/parent/BillingSection.tsx", "utf8");
    expect(src).toContain("Confirming with Dodo Payments. Refresh this page in a minute.");
    expect(src).toMatch(/<a href="\/parent"[^>]*>Still not updated after a few minutes\? Show plans<\/a>/);
    expect(src).toContain("Choose a plan (no new free trial)");
    expect(readFileSync("src/app/parent/page.tsx", "utf8")).toMatch(/justReturned=\{isCheckoutReturn\(/);
  });
  it("N1: only the checkout marker means confirming; coming back from the portal never does", async () => {
    const { isCheckoutReturn, returnUrl, portalReturnUrl } = await import("@/lib/billing/links");
    expect(isCheckoutReturn(new URL(returnUrl("https://getgleeful.com")).searchParams.get("billing"))).toBe(true);
    expect(isCheckoutReturn(new URL(portalReturnUrl("https://getgleeful.com")).searchParams.get("billing"))).toBe(false);
    for (const v of [undefined, "", "portal", "RETURN", ["return"]]) expect(isCheckoutReturn(v), String(v)).toBe(false);
    expect(offerFor(null, summarize(null, 0, NOW), isCheckoutReturn("portal"))).toBe("trial");
  });
});

describe("N2: every access-granting rule against every current status", () => {
  type St = "none" | "trialing" | "cancelled-trial" | "active" | "past_due" | "canceled" | "refunded";
  const STATUSES: St[] = ["none", "trialing", "cancelled-trial", "active", "past_due", "canceled", "refunded"];
  const base: BillingChange = { eventId: "e", type: "x", kind: "renewed", email: "a@b.co", plan: "solo", status: "active", periodEnd: null, eventAt: null, customerId: null, subscriptionId: "sub_1" };
  const RULES: Record<string, BillingChange> = {
    "trial start (new subscription)": { ...base, kind: "trial_started", status: "trialing", subscriptionId: "sub_2" },
    "active without created_at (same subscription)": { ...base, kind: "trial_started", status: "trialing", maybeReactivation: true },
    "purchase (same subscription)": { ...base, kind: "purchased" },
    "renewal (same subscription)": { ...base, kind: "renewed" },
    "renewal (new subscription)": { ...base, kind: "renewed", subscriptionId: "sub_2" },
    "payment (same subscription)": { ...base, kind: "payment_ok", plan: null },
    "payment (new subscription)": { ...base, kind: "payment_ok", plan: null, subscriptionId: "sub_2" },
    "plan change (same subscription)": { ...base, kind: "plan_changed", plan: "family" },
  };
  // Expected result status per current status ("-" = ignored). Columns follow STATUSES.
  const EXPECT: Record<string, string[]> = {
    "trial start (new subscription)":                ["trialing", "-", "-", "-", "-", "-", "-"],
    "active without created_at (same subscription)": ["trialing", "-", "-", "-", "active", "-", "-"],
    "purchase (same subscription)":                  ["active", "active", "active", "active", "active", "active", "active"],
    "renewal (same subscription)":                   ["active", "active", "-", "active", "active", "-", "active"],
    "renewal (new subscription)":                    ["active", "active", "active", "active", "active", "active", "active"],
    "payment (same subscription)":                   ["-", "active", "-", "-", "active", "-", "active"],
    "payment (new subscription)":                    ["-", "-", "active", "-", "-", "active", "active"],
    "plan change (same subscription)":               ["-", "trialing", "-", "active", "-", "-", "-"],
  };
  for (const [name, change] of Object.entries(RULES)) {
    STATUSES.forEach((st, i) => {
      it(`${name} on ${st} -> ${EXPECT[name][i]}`, () => {
        const status = st === "none" ? null : st === "cancelled-trial" ? "canceled" : st;
        const cur = status ? { status, lastEventAt: null, subscriptionId: "sub_1" } : null;
        const v = ruleFor(change, cur, NOW);
        expect(v === "ignore" ? "-" : statusFor(change, cur)).toBe(EXPECT[name][i]);
      });
    });
  }
});

describe("N5: a plan change keeps the current period", () => {
  it("grantPeriodEnd keeps the row's period end for a plan change, even when the event names another date", () => {
    const pc: BillingChange = { eventId: "e", type: "subscription.plan_changed", kind: "plan_changed", email: "a@b.co", plan: "family", status: "trialing", periodEnd: "2027-02-01T00:00:00.000Z", eventAt: null, customerId: null, subscriptionId: "sub_1" };
    expect(grantPeriodEnd(pc, "family", { status: "trialing", plan: "solo", periodEnd: new Date("2026-12-08T00:00:00Z"), subscriptionId: "sub_1" }, NOW)).toBe("2026-12-08T00:00:00.000Z");
  });
  it("end to end: trial on Solo, switch to Family: still a trial, same trial end", async () => {
    const st = new FakeStore();
    await handleWebhook(hook(event("subscription.active", { product_id: PRODUCTS.DODO_PRODUCT_SOLO })), D(st));
    await handleWebhook(hook(event("subscription.plan_changed", { next_billing_date: "2027-01-01T00:00:00Z" }, { timestamp: "2026-12-02T00:00:00Z" })), D(st));
    expect(st.subs.get("mum@example.com")).toEqual({ plan: "family", status: "trialing", periodEnd: "2026-12-08T00:00:00.000Z" });
  });
});

describe("decide: an active plan with no period end is not unlimited", () => {
  it("denies", () => {
    expect(decide({ plan: "solo", status: "active", periodEnd: null }, 0, NOW)).toEqual({ allowed: false, reason: "expired" });
  });
});

describe("claimsToEmail: unconfirmed addresses never match", () => {
  it("email_verified false is refused", () => {
    expect(claimsToEmail({ email: "a@b.co", email_verified: false })).toBeNull();
    expect(claimsToEmail({ email: "a@b.co", email_verified: true })).toBe("a@b.co");
    // What Supabase really issues: no top-level email_verified; the identity's flag sits in user_metadata.
    expect(claimsToEmail({ email: "a@b.co", user_metadata: { email_verified: false } })).toBeNull();
    expect(claimsToEmail({ email: "a@b.co", user_metadata: { email_verified: true } })).toBe("a@b.co");
    expect(claimsToEmail({ email: "a@b.co", user_metadata: {} })).toBe("a@b.co"); // Confirm email ON is the guarantee
    expect(claimsToEmail({ email: "a@b.co", user_metadata: "x" })).toBe("a@b.co");
  });
});

describe("check-secrets covers the billing variables", () => {
  it("flags public-prefixed Dodo and billing-database names", async () => {
    const { readFileSync } = await import("node:fs");
    const m = readFileSync("scripts/check-secrets.mjs", "utf8").match(/const PUBLIC_SECRET = (\/.*\/);/)!;
    const re = new Function(`return ${m[1]}`)() as RegExp;
    for (const n of ["DODO_API_KEY", "DODO_WEBHOOK_SECRET", "DODO_PRODUCT_SOLO", "DODO_ENV", "BILLING_DATABASE_URL"]) expect(re.test("NEXT_PUBLIC_" + n), n).toBe(true);
  });
});
