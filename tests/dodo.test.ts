import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));
vi.mock("postgres", () => ({ default: () => { throw new Error("no real database in unit tests"); } }));
const { dodoConfig, dodoProvider, verifyDodoSignature, mapDodoEvent, checkoutBody, webhookKey, safeDodoUrl } = await import("@/lib/billing/dodo");

const KEY = Buffer.alloc(32, 5);
const SECRET = "whsec_" + KEY.toString("base64");
const PRODUCTS = { solo: "pdt_SoloTest0001", family: "pdt_FamilyTest001" };
const ENV = { PAYMENTS_MODE: "sandbox", DODO_ENV: "test_mode", DODO_API_KEY: "test-api-key-not-real-000", DODO_WEBHOOK_SECRET: SECRET, DODO_PRODUCT_SOLO: PRODUCTS.solo, DODO_PRODUCT_FAMILY: PRODUCTS.family };
const NOW = new Date("2026-12-01T00:00:00Z");
const TS = String(NOW.getTime() / 1000);
const sig = (id: string, ts: string, body: string, key = KEY) => "v1," + createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
const hdrs = (h: Record<string, string>) => new Headers(h);

describe("dodo config", () => {
  it("complete settings give a config with the right base URL", () => {
    expect(dodoConfig("sandbox", ENV)).toMatchObject({ env: "test_mode", baseUrl: "https://test.dodopayments.com", products: PRODUCTS });
    expect(dodoConfig("live", { ...ENV, DODO_ENV: "live_mode" })).toMatchObject({ baseUrl: "https://live.dodopayments.com" });
  });
  it("anything missing, malformed or mismatched is null (callers answer 503)", () => {
    expect(dodoConfig("off", ENV)).toBeNull();
    for (const k of ["DODO_ENV", "DODO_API_KEY", "DODO_WEBHOOK_SECRET", "DODO_PRODUCT_SOLO", "DODO_PRODUCT_FAMILY"]) expect(dodoConfig("sandbox", { ...ENV, [k]: "" }), k).toBeNull();
    expect(dodoConfig("sandbox", { ...ENV, DODO_ENV: "live_mode" })).toBeNull(); // test page cannot take real money
    expect(dodoConfig("live", ENV)).toBeNull(); // live site never on test keys
    expect(dodoConfig("sandbox", { ...ENV, DODO_ENV: "production" })).toBeNull();
    expect(dodoConfig("sandbox", { ...ENV, DODO_PRODUCT_FAMILY: PRODUCTS.solo })).toBeNull();
    expect(dodoConfig("sandbox", { ...ENV, DODO_PRODUCT_SOLO: "https://evil.example" })).toBeNull();
    expect(dodoConfig("sandbox", { ...ENV, DODO_WEBHOOK_SECRET: "whsec_c2hvcnQ=" })).toBeNull(); // 5 bytes
  });
  it("decodes whsec_ secrets with or without the prefix", () => {
    expect(webhookKey(SECRET)?.equals(KEY)).toBe(true);
    expect(webhookKey(KEY.toString("base64"))?.equals(KEY)).toBe(true);
    expect(webhookKey("whsec_not base64!")).toBeNull();
  });
});

describe("dodo webhook signature (Standard Webhooks)", () => {
  const body = JSON.stringify({ type: "subscription.active", data: {} });
  const ok = (h: Record<string, string>, b = body, now = NOW) => verifyDodoSignature(b, hdrs(h), KEY, now);
  it("accepts a valid signature and returns the delivery id", () => {
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": TS, "webhook-signature": sig("msg_1", TS, body) })).toEqual({ ok: true, eventId: "msg_1" });
  });
  it("accepts when any of several space-separated v1 signatures matches (secret rotation)", () => {
    const s = `v1,${Buffer.alloc(32).toString("base64")} ${sig("msg_1", TS, body)}`;
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": TS, "webhook-signature": s }).ok).toBe(true);
  });
  it("rejects wrong key, tampered body, swapped id, wrong version, garbage and missing headers", () => {
    const good = sig("msg_1", TS, body);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": TS, "webhook-signature": sig("msg_1", TS, body, Buffer.alloc(32, 6)) }).ok).toBe(false);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": TS, "webhook-signature": good }, body + " ").ok).toBe(false);
    expect(ok({ "webhook-id": "msg_2", "webhook-timestamp": TS, "webhook-signature": good }).ok).toBe(false);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": TS, "webhook-signature": good.replace("v1,", "v2,") }).ok).toBe(false);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": TS, "webhook-signature": "v1,!!!" }).ok).toBe(false);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": TS, "webhook-signature": good.slice(0, -4) }).ok).toBe(false);
    expect(ok({ "webhook-timestamp": TS, "webhook-signature": good }).ok).toBe(false);
    expect(ok({ "webhook-id": "msg_1", "webhook-signature": good }).ok).toBe(false);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": TS }).ok).toBe(false);
    expect(ok({ "webhook-id": "x".repeat(81), "webhook-timestamp": TS, "webhook-signature": good }).ok).toBe(false);
  });
  it("rejects timestamps more than 5 minutes old or ahead (replay window), even with a valid signature", () => {
    const old = String(Number(TS) - 301);
    const ahead = String(Number(TS) + 301);
    const edge = String(Number(TS) - 299);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": old, "webhook-signature": sig("msg_1", old, body) }).ok).toBe(false);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": ahead, "webhook-signature": sig("msg_1", ahead, body) }).ok).toBe(false);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": edge, "webhook-signature": sig("msg_1", edge, body) }).ok).toBe(true);
    expect(ok({ "webhook-id": "msg_1", "webhook-timestamp": "1e9", "webhook-signature": sig("msg_1", "1e9", body) }).ok).toBe(false);
  });
});

describe("dodo event mapping (field names UNVERIFIED, see dodo.ts)", () => {
  const ev = (type: string, data: Record<string, unknown> = {}, ts = "2026-12-01T00:00:00Z") => ({
    business_id: "bus_1", type, timestamp: ts,
    data: { subscription_id: "sub_1", product_id: PRODUCTS.solo, customer: { customer_id: "cus_1", email: "Mum@Example.com" }, created_at: "2026-12-01T00:00:00Z", next_billing_date: "2026-12-08T00:00:00Z", trial_period_days: 7, ...data },
  });
  const m = (j: unknown) => mapDodoEvent(j, "msg_1", PRODUCTS);
  it("subscription.active inside the trial = trial_started (trialing until the trial end)", () => {
    expect(m(ev("subscription.active"))).toEqual({ eventId: "msg_1", type: "subscription.active", kind: "trial_started", status: "trialing", email: "mum@example.com", plan: "solo", periodEnd: "2026-12-08T00:00:00.000Z", eventAt: "2026-12-01T00:00:00.000Z", customerId: "cus_1", subscriptionId: "sub_1", interval: "month" });
  });
  it("subscription.active with no trial, or after the trial window = purchased (active)", () => {
    expect(m(ev("subscription.active", { trial_period_days: 0 }))).toMatchObject({ kind: "purchased", status: "active" });
    expect(m(ev("subscription.active", {}, "2026-12-09T00:00:00Z"))).toMatchObject({ kind: "purchased", status: "active" });
    expect(m(ev("subscription.active", { created_at: undefined }))).toMatchObject({ kind: "trial_started", maybeReactivation: true }); // unknown age: the smaller allowance, or a reactivation (store decides)
    expect(m(ev("subscription.active"))).not.toHaveProperty("maybeReactivation");
  });
  it("the product id decides the plan", () => {
    expect(m(ev("subscription.active", { product_id: PRODUCTS.family }))).toMatchObject({ plan: "family" });
    expect(m(ev("subscription.active", { product_id: "pdt_Unknown00001" }))).toBeNull();
    expect(m(ev("subscription.renewed", { product_id: "pdt_Unknown00001" }))).toBeNull();
  });
  it("renewed = active with the next billing date", () => {
    expect(m(ev("subscription.renewed", { next_billing_date: "2027-01-08T00:00:00Z" }))).toMatchObject({ kind: "renewed", status: "active", periodEnd: "2027-01-08T00:00:00.000Z" });
  });
  it("payment.succeeded = payment_ok only for a subscription payment above 0", () => {
    expect(m(ev("payment.succeeded", { total_amount: 2900, product_id: undefined }))).toMatchObject({ kind: "payment_ok", status: "active", plan: null, periodEnd: null });
    expect(m(ev("payment.succeeded", { total_amount: 0 }))).toBeNull();
    expect(m(ev("payment.succeeded", { total_amount: "2900" }))).toBeNull();
    expect(m(ev("payment.succeeded", { total_amount: 2900, subscription_id: null }))).toBeNull();
  });
  it("plan_changed maps the new product to the plan (the store keeps the row's status)", () => {
    expect(m(ev("subscription.plan_changed", { product_id: PRODUCTS.family }))).toMatchObject({ kind: "plan_changed", plan: "family", periodEnd: "2026-12-08T00:00:00.000Z" }); // Dodo's dates are passed; the store keeps the current period for a same-interval change
    expect(m(ev("subscription.plan_changed", { product_id: "pdt_Unknown00001" }))).toBeNull();
  });
  it("holds = past_due; cancel and expire = canceled; refund = refunded; payment.failed is left to Dodo's grace period", () => {
    expect(m(ev("payment.failed"))).toBeNull();
    expect(m(ev("subscription.on_hold"))).toMatchObject({ kind: "on_hold", status: "past_due" });
    expect(m(ev("subscription.failed"))).toMatchObject({ kind: "on_hold", status: "past_due" });
    expect(m(ev("subscription.cancelled"))).toMatchObject({ kind: "canceled", status: "canceled", periodEnd: null });
    expect(m(ev("subscription.expired"))).toMatchObject({ kind: "expired", status: "canceled" });
    expect(m(ev("refund.succeeded"))).toMatchObject({ kind: "refunded", status: "refunded" });
  });
  it("a refund must name its subscription; a stop may name only the subscription (the store resolves the buyer); a grant may not", () => {
    expect(m(ev("refund.succeeded", { subscription_id: undefined }))).toBeNull();
  });
  it("N4: a partial refund never switches the teacher off; absent or false is a full refund", () => {
    expect(m(ev("refund.succeeded", { is_partial: true }))).toBeNull();
    expect(m(ev("refund.succeeded", { is_partial: false }))).toMatchObject({ kind: "refunded" });
    expect(m(ev("refund.succeeded"))).toMatchObject({ kind: "refunded" });
    expect(m(ev("refund.succeeded", { customer: { customer_id: "cus_9" } }))).toMatchObject({ kind: "refunded", email: null, subscriptionId: "sub_1" });
    expect(m(ev("subscription.cancelled", { customer: undefined, subscription_id: undefined }))).toBeNull();
    expect(m(ev("subscription.active", { customer: { customer_id: "cus_9" } }))).toBeNull();
  });
  it("not mapped on purpose: payment.failed and past_due (grace keeps access), updated, paused, unknown, junk", () => {
    for (const t of ["payment.failed", "subscription.past_due", "subscription.updated", "subscription.paused", "dispute.opened", "constructor", "__proto__"]) expect(m(ev(t)), t).toBeNull();
    for (const j of [null, 1, "x", [], {}, { type: "subscription.active" }, { type: "subscription.active", data: [] }]) expect(m(j)).toBeNull();
  });
  it("fails closed on bad e-mails and over-long ids", () => {
    expect(m(ev("subscription.active", { customer: { customer_id: "cus_1", email: "not-an-email" } }))).toBeNull();
    expect(m(ev("subscription.active", { customer: { customer_id: "cus_1", email: "ünï@b.co" } }))).toBeNull();
    expect(m(ev("subscription.active", { subscription_id: "s".repeat(41) }))).toMatchObject({ subscriptionId: null });
  });
});

describe("dodo checkout session request", () => {
  const cfg = dodoConfig("sandbox", ENV)!;
  it("sends the right product per plan, the verified e-mail locked, the return URL, and nothing that weakens the trial", () => {
    for (const plan of ["solo", "family"] as const) {
      const b = checkoutBody(cfg, plan, "mum@example.com", "https://getgleeful.com/parent?billing=return");
      expect(b).toEqual({
        product_cart: [{ product_id: PRODUCTS[plan], quantity: 1 }],
        customer: { email: "mum@example.com" },
        return_url: "https://getgleeful.com/parent?billing=return",
        feature_flags: { allow_customer_editing_email: false },
        metadata: { plan },
      });
      // The product carries the 7-day trial with "start without a card" OFF: no override that could shorten or skip it,
      // no pre-confirmed payment, no saved method.
      for (const k of ["subscription_data", "confirm", "payment_method_id", "discount_code", "discount_codes"]) expect(b, k).not.toHaveProperty(k);
    }
  });
  it("POSTs to the test base URL with the bearer key and redirects only to a Dodo https page", async () => {
    const calls: [string, RequestInit][] = [];
    const f = vi.fn(async (u: string, init: RequestInit) => { calls.push([u, init]); return new Response(JSON.stringify({ session_id: "cks_1", checkout_url: "https://test.checkout.dodopayments.com/session/cks_1" }), { status: 200 }); });
    const r = await dodoProvider(cfg, f as unknown as typeof fetch).createCheckout({ plan: "family", email: "mum@example.com", returnUrl: "https://getgleeful.com/parent?billing=return" });
    expect(r).toEqual({ ok: true, url: "https://test.checkout.dodopayments.com/session/cks_1" });
    expect(calls[0][0]).toBe("https://test.dodopayments.com/checkouts");
    expect(calls[0][1].method).toBe("POST");
    expect((calls[0][1].headers as Record<string, string>).authorization).toBe("Bearer " + ENV.DODO_API_KEY);
    expect(JSON.parse(String(calls[0][1].body)).product_cart[0].product_id).toBe(PRODUCTS.family);
  });
  it("refuses a non-Dodo or non-https checkout URL, an API error and a network failure", async () => {
    const mk = (res: () => Promise<Response>) => dodoProvider(cfg, vi.fn(res) as unknown as typeof fetch);
    const ask = (p: ReturnType<typeof mk>) => p.createCheckout({ plan: "solo", email: "a@b.co", returnUrl: "https://x.test" });
    for (const u of ["https://evil.example/x", "http://checkout.dodopayments.com/x", "https://dodopayments.com.evil.example/", "javascript:alert(1)", null]) {
      expect(await ask(mk(async () => new Response(JSON.stringify({ checkout_url: u }))))).toEqual({ ok: false, reason: "bad_response" });
    }
    expect(await ask(mk(async () => new Response("{}", { status: 422 })))).toEqual({ ok: false, reason: "upstream" });
    expect(await ask(mk(async () => { throw new Error("down"); }))).toEqual({ ok: false, reason: "upstream" });
    expect(safeDodoUrl("https://user:pw@checkout.dodopayments.com/")).toBeNull();
  });
  it("customer portal: POST to the customer's session path, Dodo link only", async () => {
    const calls: string[] = [];
    const p = dodoProvider(cfg, vi.fn(async (u: string) => { calls.push(u); return new Response(JSON.stringify({ link: "https://customer.dodopayments.com/p/abc" })); }) as unknown as typeof fetch);
    expect(await p.createPortal("cus_1", "https://getgleeful.com/parent?billing=return")).toBe("https://customer.dodopayments.com/p/abc");
    expect(calls[0]).toBe("https://test.dodopayments.com/customers/cus_1/customer-portal/session?return_url=https%3A%2F%2Fgetgleeful.com%2Fparent%3Fbilling%3Dreturn");
    expect(await p.createPortal("../admin", "https://x.test")).toBeNull();
  });
});

const P = "123e4567-e89b-42d3-a456-426614174000";
const KEYS = ["PAYMENTS_MODE", "DODO_ENV", "DODO_API_KEY", "DODO_WEBHOOK_SECRET", "DODO_PRODUCT_SOLO", "DODO_PRODUCT_FAMILY"];

describe("checkout route (/api/checkout)", () => {
  beforeEach(() => { vi.resetModules(); vi.unstubAllGlobals(); });
  const load = async (env: Record<string, string>, opts: { parent?: { id: string; email: string | null } | null; recorded?: unknown[]; fetchImpl?: (u: string, i: RequestInit) => Promise<Response>; status?: string | null | Error } = {}) => {
    vi.resetModules();
    for (const k of KEYS) delete process.env[k];
    Object.assign(process.env, env);
    const parent = opts.parent === undefined ? { id: P, email: "mum@example.com" } : opts.parent;
    vi.doMock("@/lib/events/record", () => ({ recordEvent: async (c: string, x: unknown) => { opts.recorded?.push([c, x]); } }));
    vi.doMock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({}) }));
    vi.doMock("@/lib/auth/parent", () => ({ currentParent: async () => parent }));
    const st = opts.status ?? null;
    vi.doMock("@/lib/billing/store", () => ({ pgStore: { lookup: async () => { if (st instanceof Error) throw st; return { sub: st ? { plan: "solo", status: st, periodEnd: "2026-12-30T00:00:00.000Z" } : null, usedTurns: 0 }; } } }));
    vi.stubGlobal("fetch", vi.fn(opts.fetchImpl ?? (async () => new Response(JSON.stringify({ session_id: "cks_1", checkout_url: "https://test.checkout.dodopayments.com/session/cks_1" })))));
    return (await import("@/app/api/checkout/route")).GET;
  };
  const req = (q: string, h: Record<string, string> = { "sec-fetch-site": "same-origin" }) => new NextRequest("https://gleeful.example/api/checkout?" + q, { headers: h });

  it("creates a checkout for the signed-in parent's e-mail, counts the click and 303s to Dodo", async () => {
    const rec: unknown[] = []; const bodies: unknown[] = [];
    const GET = await load(ENV, { recorded: rec, fetchImpl: async (_u, i) => { bodies.push(JSON.parse(String(i.body))); return new Response(JSON.stringify({ checkout_url: "https://test.checkout.dodopayments.com/session/cks_1" })); } });
    const r = await GET(req("plan=solo&to=https://evil.example"));
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("https://test.checkout.dodopayments.com/session/cks_1");
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(bodies[0]).toMatchObject({ product_cart: [{ product_id: PRODUCTS.solo, quantity: 1 }], customer: { email: "mum@example.com" } });
    await new Promise((res) => setTimeout(res, 10));
    expect(rec).toEqual([["checkout_clicked", { parentId: P }]]);
  });
  it("404 when payments are off or the plan is unknown", async () => {
    expect((await (await load({ ...ENV, PAYMENTS_MODE: "off" }))(req("plan=solo"))).status).toBe(404);
    expect((await (await load(ENV))(req("plan=gold"))).status).toBe(404);
  });
  it("503 when any Dodo setting is missing or mismatched, and Dodo is never called", async () => {
    for (const k of ["DODO_ENV", "DODO_API_KEY", "DODO_WEBHOOK_SECRET", "DODO_PRODUCT_SOLO", "DODO_PRODUCT_FAMILY"]) {
      const env = { ...ENV } as Record<string, string>; delete env[k];
      const f = vi.fn();
      const GET = await load(env, { fetchImpl: f });
      expect((await GET(req("plan=solo"))).status, k).toBe(503);
      expect(f).not.toHaveBeenCalled();
    }
    expect((await (await load({ ...ENV, PAYMENTS_MODE: "live" }))(req("plan=solo"))).status).toBe(503);
  });
  it("503 (no detail) when Dodo fails or answers with a foreign URL", async () => {
    const r = await (await load(ENV, { fetchImpl: async () => new Response("{\"message\":\"secret detail\"}", { status: 500 }) }))(req("plan=solo"));
    expect(r.status).toBe(503);
    expect(await r.text()).not.toMatch(/secret detail/);
    expect((await (await load(ENV, { fetchImpl: async () => new Response(JSON.stringify({ checkout_url: "https://evil.example" })) }))(req("plan=solo"))).status).toBe(503);
  });
  it("signed out goes to sign-in; no verified e-mail or a cross-site start goes to the parent page; no checkout is created", async () => {
    const f = vi.fn();
    expect((await (await load(ENV, { parent: null, fetchImpl: f }))(req("plan=solo"))).headers.get("location")).toBe("https://gleeful.example/sign-in?next=/parent");
    expect((await (await load(ENV, { parent: { id: P, email: null }, fetchImpl: f }))(req("plan=solo"))).headers.get("location")).toBe("https://gleeful.example/parent");
    expect((await (await load(ENV, { fetchImpl: f }))(req("plan=solo", { "sec-fetch-site": "cross-site" }))).headers.get("location")).toBe("https://gleeful.example/parent");
    expect(f).not.toHaveBeenCalled();
  });
});

describe("checkout route: no double subscription, brake", () => {
  beforeEach(() => { vi.resetModules(); vi.unstubAllGlobals(); });
  const load = async (status: string | null | Error, f = vi.fn(async () => new Response(JSON.stringify({ checkout_url: "https://test.checkout.dodopayments.com/s/1" })))) => {
    vi.resetModules();
    for (const k of KEYS) delete process.env[k];
    Object.assign(process.env, ENV);
    vi.doMock("@/lib/events/record", () => ({ recordEvent: async () => {} }));
    vi.doMock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({}) }));
    vi.doMock("@/lib/auth/parent", () => ({ currentParent: async () => ({ id: P, email: "mum@example.com" }) }));
    vi.doMock("@/lib/billing/store", () => ({ pgStore: { lookup: async () => { if (status instanceof Error) throw status; return { sub: status ? { plan: "solo", status, periodEnd: null } : null, usedTurns: 0 }; } } }));
    vi.stubGlobal("fetch", f);
    return { GET: (await import("@/app/api/checkout/route")).GET, f };
  };
  const req = () => new NextRequest("https://gleeful.example/api/checkout?plan=family", { headers: { "sec-fetch-site": "same-origin" } });
  it("a parent with a trial, a paid plan or a payment being retried is sent to the parent page; no checkout is created", async () => {
    for (const st of ["trialing", "active", "past_due"]) {
      const { GET, f } = await load(st);
      const r = await GET(req());
      expect(r.headers.get("location"), st).toBe("https://gleeful.example/parent");
      expect(f).not.toHaveBeenCalled();
    }
  });
  it("an ended plan (cancelled, refunded) may check out again", async () => {
    for (const st of ["canceled", "refunded"]) expect((await (await load(st)).GET(req())).status, st).toBe(303);
    expect((await (await load(null)).GET(req())).headers.get("location")).toMatch(/dodopayments\.com/);
  });
  it("billing unreadable: 503, because a double subscription cannot be ruled out", async () => {
    const { GET, f } = await load(new Error("db down"));
    expect((await GET(req())).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
  it("brake: the 6th checkout in a minute for one parent is a 429 and creates nothing", async () => {
    const { GET, f } = await load(null);
    for (let i = 0; i < 5; i++) expect((await GET(req())).status).toBe(303);
    expect((await GET(req())).status).toBe(429);
    expect(f).toHaveBeenCalledTimes(5);
  });
});

describe("portal route (/api/billing/portal)", () => {
  beforeEach(() => { vi.resetModules(); vi.unstubAllGlobals(); });
  const load = async (customerId: string | null | Error, fetchImpl: () => Promise<Response> = async () => new Response(JSON.stringify({ link: "https://customer.dodopayments.com/p/1" }))) => {
    vi.resetModules();
    for (const k of KEYS) delete process.env[k];
    Object.assign(process.env, ENV);
    vi.doMock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({}) }));
    vi.doMock("@/lib/auth/parent", () => ({ currentParent: async () => ({ id: P, email: "mum@example.com" }) }));
    vi.doMock("@/lib/billing/store", () => ({ pgStore: { customerId: async () => { if (customerId instanceof Error) throw customerId; return customerId; } } }));
    vi.stubGlobal("fetch", vi.fn(fetchImpl));
    return (await import("@/app/api/billing/portal/route")).GET;
  };
  const req = () => new NextRequest("https://gleeful.example/api/billing/portal", { headers: { "sec-fetch-site": "same-origin" } });
  it("redirects to the Dodo portal for a known customer, returning to /parent?billing=portal (never the checkout marker)", async () => {
    const calls: string[] = [];
    const r = await (await load("cus_1", async (...a: unknown[]) => { calls.push(String(a[0])); return new Response(JSON.stringify({ link: "https://customer.dodopayments.com/p/1" })); }))(req());
    expect(new URL(calls[0]).searchParams.get("return_url")).toMatch(/\/parent\?billing=portal$/);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("https://customer.dodopayments.com/p/1");
  });
  it("no customer yet: back to the parent page; database or Dodo down: 503", async () => {
    expect((await (await load(null))(req())).headers.get("location")).toBe("https://gleeful.example/parent");
    expect((await (await load(new Error("db")))(req())).status).toBe(503);
    expect((await (await load("cus_1", async () => new Response("", { status: 500 })))(req())).status).toBe(503);
  });
});

describe("secrets stay server-side", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = path.join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });
  it("no NEXT_PUBLIC_ Dodo or billing variable anywhere in src", () => {
    for (const f of files("src")) expect(readFileSync(f, "utf8"), f).not.toMatch(/NEXT_PUBLIC_[A-Z0-9_]*(DODO|BILLING|PAYMENT)/);
  });
  it("every Dodo/billing server module is server-only", () => {
    for (const f of ["src/lib/billing/dodo.ts", "src/lib/billing/active.ts", "src/lib/billing/webhook.ts", "src/lib/billing/store.ts", "src/lib/billing/config.ts", "src/app/api/dodo/webhook/route.ts", "src/app/api/checkout/route.ts", "src/app/api/billing/portal/route.ts"]) {
      expect(readFileSync(f, "utf8").startsWith('import "server-only";'), f).toBe(true);
    }
  });
  it("no Freemius code, route or setting remains", () => {
    for (const f of files("src")) expect(readFileSync(f, "utf8"), f).not.toMatch(/freemius/i);
  });
  it("the billing connection cannot hang a page: no pipelining through the pooler, and a hard query time limit", () => {
    const m = readFileSync("src/lib/billing/store.ts", "utf8");
    expect(m).toMatch(/postgres\(url, \{[^}]*max_pipeline: 1[^}]*\}/);
    expect(m).toMatch(/postgres\(url, \{[^}]*query_timeout: [1-9]\b[^}]*\}/);
    expect(m).toMatch(/postgres\(url, \{[^}]*prepare: false[^}]*\}/);
  });
  it("check-secrets flags webhook signing secrets", () => {
    const m = readFileSync("scripts/check-secrets.mjs", "utf8");
    expect(m).toMatch(/whsec_/);
    expect(m).toMatch(/DODO/);
  });
});
