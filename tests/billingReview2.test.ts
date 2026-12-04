/**
 * Review round 2 (4 Dec 2026). Every billing change here comes from mapDodoEvent's REAL output on a Dodo-shaped payload,
 * then goes through the same pure steps the store runs (ruleFor -> statusFor -> grantPeriodEnd -> grantPeriodStart ->
 * allowanceWindow). No hand-built BillingChange objects or spreads.
 */
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { emptyDashboard, sampleDashboard } from "./helpers/adminFixture";

vi.mock("server-only", () => ({}));
vi.mock("postgres", () => ({ default: () => { throw new Error("no real database in unit tests"); } }));
vi.mock("next/link", () => ({ default: (p: { href: string; children: unknown }) => createElement("a", { href: p.href }, p.children as string) }));
const { mapDodoEvent, paymentProducts } = await import("@/lib/billing/dodo");
const { ruleFor, statusFor, grantPeriodEnd, grantPeriodStart, topupRule, minutesAfterTopupRefund } = await import("@/lib/billing/store");
const { allowanceWindow, topupPackLabel, HOURS_ESTIMATE_NOTE } = await import("@/lib/billing/plans");
const { estimateMonthlyUsd, topupUsd } = await import("@/lib/billing/stats");
const { matchUsageToWindows } = await import("@/lib/billing/dashboard");
const { DashboardView } = await import("@/app/admin/dashboard/DashboardView");

const PRODUCTS = { solo: "pdt_SoloTest0001", family: "pdt_FamilyTest001", soloAnnual: "pdt_SoloYearTest01", familyAnnual: "pdt_FamYearTest001", topup5: "pdt_TopupFive0001", topup10: "pdt_TopupTen00001" };
const D = (s: string) => new Date(s);
const ev = (type: string, data: Record<string, unknown>, timestamp: string) => mapDodoEvent({ type, timestamp, data: { subscription_id: "sub_1", customer: { customer_id: "cus_1", email: "mum@example.com" }, ...data } }, "msg_" + type + timestamp, PRODUCTS);

type Row = { status: "trialing" | "active" | "past_due" | "canceled" | "refunded"; plan: string; periodEnd: Date | null; periodStart: Date | null; subscriptionId: string | null; interval: "month" | "year" };
/** The store's grant path, step by step, on mapper output. Returns the new row (or null when ignored). */
function storeGrant(raw: ReturnType<typeof ev>, cur: Row | null, now: Date): Row | null {
  const change = raw!;
  expect(change, "the mapper must act on this payload").not.toBeNull();
  const v = ruleFor(change, cur ? { status: cur.status, lastEventAt: null, subscriptionId: cur.subscriptionId } : null, now);
  if (v !== "grant") return null;
  const status = statusFor(change, cur);
  const plan = change.plan ?? cur!.plan;
  const end = grantPeriodEnd({ ...change, status }, plan, cur ? { status: cur.status, plan: cur.plan, periodEnd: cur.periodEnd, subscriptionId: cur.subscriptionId, interval: cur.interval } : null, now);
  const start = grantPeriodStart(change, cur ? { periodStart: cur.periodStart, subscriptionId: cur.subscriptionId, interval: cur.interval } : null, end, now);
  return { status, plan, periodEnd: end ? D(end) : null, periodStart: start ? D(start) : null, subscriptionId: change.subscriptionId ?? cur?.subscriptionId ?? null, interval: change.interval ?? cur?.interval ?? "month" };
}
const windowOf = (r: Row, now: Date) => allowanceWindow({ status: r.status, periodEnd: r.periodEnd?.toISOString() ?? null, periodStart: r.periodStart?.toISOString() ?? null, interval: r.interval }, now);

describe("H1: switching interval through the portal (plan_changed) sets the right period and window", () => {
  it("month -> year: the new yearly period from Dodo's dates, then monthly windows inside it", () => {
    const now = D("2026-12-05T00:00:00Z");
    const monthly: Row = { status: "active", plan: "solo", periodEnd: D("2026-12-20T00:00:00Z"), periodStart: D("2026-11-20T00:00:00Z"), subscriptionId: "sub_1", interval: "month" };
    const r = storeGrant(ev("subscription.plan_changed", { product_id: PRODUCTS.soloAnnual, next_billing_date: "2027-12-05T00:00:00Z", previous_billing_date: "2026-12-05T00:00:00Z" }, "2026-12-05T00:00:00Z"), monthly, now)!;
    expect(r).toMatchObject({ status: "active", plan: "solo", interval: "year", periodEnd: D("2027-12-05T00:00:00Z"), periodStart: D("2026-12-05T00:00:00Z") });
    expect(windowOf(r, now)).toEqual({ start: "2026-12-05T00:00:00.000Z", end: "2027-01-05T00:00:00.000Z" });
    expect(windowOf(r, D("2027-06-20T00:00:00Z"))!.end).toBe("2027-07-05T00:00:00.000Z");
  });
  it("year -> month: the new monthly period; the window is the whole period", () => {
    const now = D("2027-03-10T00:00:00Z");
    const yearly: Row = { status: "active", plan: "family", periodEnd: D("2027-12-05T00:00:00Z"), periodStart: D("2026-12-05T00:00:00Z"), subscriptionId: "sub_1", interval: "year" };
    const r = storeGrant(ev("subscription.plan_changed", { product_id: PRODUCTS.family, next_billing_date: "2027-04-10T00:00:00Z", previous_billing_date: "2027-03-10T00:00:00Z" }, "2027-03-10T00:00:00Z"), yearly, now)!;
    expect(r).toMatchObject({ interval: "month", periodEnd: D("2027-04-10T00:00:00Z") });
    expect(windowOf(r, now)!.end).toBe("2027-04-10T00:00:00.000Z");
  });
  it("same interval (Solo -> Family monthly): keeps the current period and window (usage keeps counting)", () => {
    const now = D("2026-12-05T00:00:00Z");
    const monthly: Row = { status: "active", plan: "solo", periodEnd: D("2026-12-20T00:00:00Z"), periodStart: D("2026-11-20T00:00:00Z"), subscriptionId: "sub_1", interval: "month" };
    const r = storeGrant(ev("subscription.plan_changed", { product_id: PRODUCTS.family, next_billing_date: "2026-12-20T00:00:00Z" }, "2026-12-05T00:00:00Z"), monthly, now)!;
    expect(r).toMatchObject({ plan: "family", periodEnd: D("2026-12-20T00:00:00Z") });
    expect(windowOf(r, now)!.end).toBe(windowOf(monthly, now)!.end);
  });
});

describe("H2: an event without a product (a payment) estimates with the row's stored interval", () => {
  // payment.succeeded carries no product; a trial row's first payment and a past_due repair both need an estimate.
  const pay = (ts: string) => ev("payment.succeeded", { total_amount: 2900 }, ts);
  const matrix: { stored: "month" | "year"; status: "trialing" | "past_due"; days: number }[] = [
    { stored: "month", status: "trialing", days: 32 },
    { stored: "year", status: "trialing", days: 366 },
    { stored: "month", status: "past_due", days: 32 },
    { stored: "year", status: "past_due", days: 366 },
  ];
  for (const m of matrix) {
    it(`${m.status} row on a ${m.stored}ly plan -> ${m.days} days`, () => {
      const now = D("2026-12-10T00:00:00Z");
      const cur: Row = { status: m.status, plan: "solo", periodEnd: D("2026-12-09T00:00:00Z"), periodStart: null, subscriptionId: "sub_1", interval: m.stored };
      const r = storeGrant(pay("2026-12-10T00:00:00Z"), cur, now)!;
      expect(r.periodEnd!.getTime() - now.getTime()).toBe(m.days * 86_400_000);
      expect(r.interval).toBe(m.stored);
    });
  }
});

describe("M1: a re-sent event mid-year keeps the window key (and so the usage and top-ups)", () => {
  const now = D("2027-05-20T00:00:00Z");
  const yearly: Row = { status: "active", plan: "solo", periodEnd: D("2027-12-05T00:00:00Z"), periodStart: D("2026-12-05T00:00:00Z"), subscriptionId: "sub_1", interval: "year" };
  it("same subscription, same interval, no previous_billing_date: stored start kept, same window end", () => {
    const r = storeGrant(ev("subscription.renewed", { product_id: PRODUCTS.soloAnnual, next_billing_date: "2027-12-05T00:00:00Z" }, "2027-05-20T00:00:00Z"), yearly, now)!;
    expect(r.periodStart).toEqual(yearly.periodStart);
    const before = windowOf(yearly, now)!, after = windowOf(r, now)!;
    expect(after).toEqual(before);
    // the top-up bought in this window still counts and is still refundable against it
    expect(topupRule({ status: r.status, periodEnd: D(after.end) }, 1, now)).toBe("grant");
    expect(minutesAfterTopupRefund({ minutes: 300, periodEnd: D(before.end) }, { plan: "solo", status: "active", periodEnd: r.periodEnd!.toISOString(), windowEnd: after.end }, 300, 0)).toBe(0);
  });
  it("a different subscription or a new period that does not contain now: the old start is not reused", () => {
    expect(storeGrant(ev("subscription.renewed", { product_id: PRODUCTS.soloAnnual, next_billing_date: "2027-12-05T00:00:00Z", subscription_id: "sub_2" }, "2027-05-20T00:00:00Z"), { ...yearly, status: "past_due" }, now)!.periodStart).toBeNull();
    expect(grantPeriodStart(ev("subscription.renewed", { product_id: PRODUCTS.soloAnnual, next_billing_date: "2027-01-05T00:00:00Z" }, "2027-05-20T00:00:00Z")!, { periodStart: yearly.periodStart, subscriptionId: "sub_1", interval: "year" }, "2027-01-05T00:00:00.000Z", now)).toBeNull();
  });
});

describe("M2: product ids deduplicated; a quantity other than 1 is refused", () => {
  it("the same id in product_id and product_cart counts once and is credited", () => {
    expect(paymentProducts({ product_id: PRODUCTS.topup5, product_cart: [{ product_id: PRODUCTS.topup5, quantity: 1 }] })).toEqual({ ids: [PRODUCTS.topup5], quantityOk: true });
    expect(ev("payment.succeeded", { subscription_id: undefined, payment_id: "pay_1", total_amount: 2500, product_id: PRODUCTS.topup5, product_cart: [{ product_id: PRODUCTS.topup5, quantity: 1 }] }, "2026-12-10T00:00:00Z")).toMatchObject({ kind: "topup", topupMinutes: 300 });
  });
  it("quantity 2 (or 0, or junk) is never credited: it is recorded as paid, not credited (N1)", () => {
    for (const q of [2, 0, "1"]) expect(ev("payment.succeeded", { subscription_id: undefined, payment_id: "pay_1", total_amount: 5000, product_cart: [{ product_id: PRODUCTS.topup5, quantity: q }] }, "2026-12-10T00:00:00Z"), String(q)).toMatchObject({ kind: "topup_refused" });
  });
});

describe("M3/M4: /admin numbers", () => {
  it("annual plans count at the yearly price / 12; top-up revenue is separate and labelled", () => {
    expect(estimateMonthlyUsd([{ plan: "solo", status: "active", interval: "year", count: 12 }, { plan: "solo", status: "active", interval: "month", count: 1 }])).toBe(12 * 25 + 29);
    expect(estimateMonthlyUsd([{ plan: "family", status: "active", interval: "year", count: 1 }])).toBe(71); // 850/12 = 70.83
    expect(topupUsd([{ bought_minutes: 300, n: 2 }, { bought_minutes: 600, n: 1 }, { bought_minutes: 123, n: 9 }])).toEqual({ count: 3, usd: 90 });
  });
  it("usage is matched to each person's current window, annual rows included", () => {
    const now = D("2027-05-20T00:00:00Z");
    const subs = [
      { email: "a@x.co", plan: "solo", status: "active" as const, periodEnd: "2027-12-05T00:00:00.000Z", interval: "year" as const, periodStart: "2026-12-05T00:00:00.000Z" },
      { email: "b@x.co", plan: "solo", status: "active" as const, periodEnd: "2027-06-01T00:00:00.000Z", interval: "month" as const, periodStart: null },
    ];
    const usage = [
      { email: "a@x.co", windowEnd: "2027-06-05T00:00:00.000Z", turns: 1500 }, // this month's window: counted (>= 80% of 1620)
      { email: "a@x.co", windowEnd: "2027-05-05T00:00:00.000Z", turns: 999 }, // last month: not counted
      { email: "b@x.co", windowEnd: "2027-06-01T00:00:00.000Z", turns: 10 },
    ];
    expect(matchUsageToWindows(subs, usage, now)).toEqual({ people: 2, turns: 1510, high: 1 });
  });
  it("the dashboard lists paid-but-not-credited top-ups and the top-up revenue line", () => {
    const html = renderToStaticMarkup(createElement(DashboardView, { d: sampleDashboard(30) }));
    for (const t of ["panel-topups-not-credited", "Top-up paid, not credited", "Refund each one in Dodo Payments", "stats-topups", "one-time top-ups", "yearly price divided by 12"]) expect(html, t).toContain(t);
    expect(renderToStaticMarkup(createElement(DashboardView, { d: emptyDashboard(30) }))).not.toContain("panel-topups-not-credited");
  });
  it("not-credited means a top-up row kept with credited = false; a duplicate delivery is tagged and adds no row", () => {
    const src = readFileSync("src/lib/billing/dashboard.ts", "utf8");
    expect(src).toMatch(/from public\.billing_topups where not credited/);
    expect(readFileSync("src/lib/billing/store.ts", "utf8")).toMatch(/tag = ":duplicate"/);
  });
});

describe("M5: pack copy says About and sits beside the estimate note", () => {
  it("labels", () => {
    expect(topupPackLabel("topup5")).toBe("About 5 hours · US$25");
    expect(topupPackLabel("topup10")).toBe("About 10 hours · US$40 (best value)");
    expect(HOURS_ESTIMATE_NOTE).toBe("Hours are estimated from lesson activity.");
  });
  it("the parent page and /pricing put the note next to the packs", () => {
    expect(readFileSync("src/app/parent/BillingSection.tsx", "utf8")).toMatch(/\{TOPUP_NOTE\} \{HOURS_ESTIMATE_NOTE\}/);
    // /pricing and the landing share one plans block (PlanPicker).
    expect(readFileSync("src/components/landing/PlanPicker.tsx", "utf8")).toMatch(/packs\.map\(topupPackLabel\)[\s\S]{0,120}\$\{HOURS_ESTIMATE_NOTE\}/);
  });
});

describe("L1: /pricing only offers what can be bought", () => {
  const render = async (env: Record<string, string>, billing?: string) => {
    for (const k of ["DODO_PRODUCT_SOLO_ANNUAL", "DODO_PRODUCT_FAMILY_ANNUAL", "DODO_PRODUCT_TOPUP_5", "DODO_PRODUCT_TOPUP_10", "DODO_PRODUCT_TOPUP"]) delete process.env[k];
    Object.assign(process.env, env);
    vi.resetModules();
    const { default: Pricing } = await import("@/app/(marketing)/pricing/page");
    return renderToStaticMarkup(await Pricing({ searchParams: Promise.resolve(billing ? { billing } : {}) }));
  };
  it("no annual or pack products: no toggle, no packs, monthly prices even with ?billing=annual", async () => {
    const html = await render({}, "annual");
    expect(html).not.toContain("pricing-toggle");
    expect(html).not.toContain("pricing-packs");
    expect(html).toContain("US$29");
    expect(html).not.toContain("US$300");
  });
  it("?billing=annual opens on Annual when it is configured; Monthly otherwise", async () => {
    const on = await render({ DODO_PRODUCT_SOLO_ANNUAL: PRODUCTS.soloAnnual, DODO_PRODUCT_FAMILY_ANNUAL: PRODUCTS.familyAnnual }, "annual");
    expect(on).toMatch(/value="annual" checked=""|checked=""[^>]*value="annual"/);
    const plain = await render({ DODO_PRODUCT_SOLO_ANNUAL: PRODUCTS.soloAnnual, DODO_PRODUCT_FAMILY_ANNUAL: PRODUCTS.familyAnnual });
    expect(plain).not.toMatch(/value="annual" checked=""|checked=""[^>]*value="annual"/);
  });
  it("configured: toggle, annual prices, and both packs with the estimate note", async () => {
    const html = await render({ DODO_PRODUCT_SOLO_ANNUAL: PRODUCTS.soloAnnual, DODO_PRODUCT_FAMILY_ANNUAL: PRODUCTS.familyAnnual, DODO_PRODUCT_TOPUP_5: PRODUCTS.topup5, DODO_PRODUCT_TOPUP_10: PRODUCTS.topup10 }, "annual");
    for (const t of ["pricing-toggle", "US$300", "about 14% off", "US$850", "about 10% off", "About 5 hours · US$25 or About 10 hours · US$40 (best value)", "Hours are estimated from lesson activity."]) expect(html, t).toContain(t);
  });
  it("only the 10-hour pack configured: only that pack is offered", async () => {
    const html = await render({ DODO_PRODUCT_TOPUP_10: PRODUCTS.topup10 });
    expect(html).toContain("About 10 hours · US$40");
    expect(html).not.toContain("About 5 hours");
    for (const k of ["DODO_PRODUCT_TOPUP_10"]) delete process.env[k];
  });
});

describe("ship notes", () => {
  const pay = (data: Record<string, unknown>) => ev("payment.succeeded", { subscription_id: undefined, payment_id: "pay_9", total_amount: 5000, ...data }, "2026-12-10T00:00:00Z");
  it("N1: a pack payment the mapper will not credit (mixed cart, quantity 2) becomes topup_refused, so it is recorded for /admin", () => {
    expect(pay({ product_cart: [{ product_id: PRODUCTS.topup5, quantity: 2 }] })).toMatchObject({ kind: "topup_refused", paymentId: "pay_9", topupMinutes: 300, email: "mum@example.com" });
    expect(pay({ product_cart: [{ product_id: PRODUCTS.topup10 }, { product_id: PRODUCTS.family }] })).toMatchObject({ kind: "topup_refused", topupMinutes: 600 });
    expect(pay({ product_cart: [{ product_id: PRODUCTS.topup5 }, { product_id: PRODUCTS.topup10 }] })).toMatchObject({ kind: "topup_refused" });
    // no money or no payment id: nothing to refund, nothing recorded
    expect(pay({ product_id: PRODUCTS.topup5, total_amount: 0 })).toBeNull();
    expect(pay({ product_id: PRODUCTS.topup5, payment_id: undefined })).toBeNull();
    // no e-mail: cannot be recorded against anyone (log only)
    expect(mapDodoEvent({ type: "payment.succeeded", data: { payment_id: "pay_9", total_amount: 5000, product_cart: [{ product_id: PRODUCTS.topup5, quantity: 2 }] } }, "m", PRODUCTS)).toBeNull();
  });
  it("N1: the store records refused and uncredited packs as credited = false, 0 minutes; the webhook logs them", () => {
    const store = readFileSync("src/lib/billing/store.ts", "utf8");
    expect(store).toMatch(/change\.kind === "topup_refused"/);
    expect(store).toMatch(/values \(\$\{change\.paymentId\}, \$\{change\.email\}, \$\{now\}, 0, \$\{change\.topupMinutes\}, false\)/);
    expect(readFileSync("src/lib/billing/webhook.ts", "utf8")).toMatch(/change\.kind === "topup_refused"/);
  });
  it("N4: the not-credited card marks refunded entries and only asks for action on open ones", () => {
    const html = renderToStaticMarkup(createElement(DashboardView, { d: sampleDashboard(30) }));
    expect(html).toContain("Needs a refund");
    expect(html).toContain("Refunded");
    const allDone = { ...sampleDashboard(30), topupsNotCredited: [{ at: "2026-11-23T05:00:00.000Z", who: "d***@example.com", refunded: true }] };
    const done = renderToStaticMarkup(createElement(DashboardView, { d: allDone }));
    expect(done).toContain("panel-topups-not-credited");
    expect(done.slice(done.indexOf("panel-topups-not-credited"), done.indexOf("panel-topups-not-credited") + 400)).not.toContain("ACTION");
  });
  it("N5: a cancelled TRIAL on an annual product keeps the trial as its window in /admin usage too", () => {
    const now = D("2026-12-10T00:00:00Z");
    const sub = { email: "t@x.co", plan: "solo", status: "canceled" as const, periodEnd: "2026-12-14T00:00:00.000Z", interval: "year" as const, periodStart: null };
    const usage = [{ email: "t@x.co", windowEnd: "2026-12-14T00:00:00.000Z", turns: 50 }];
    expect(matchUsageToWindows([{ ...sub, wasTrial: true }], usage, now)).toEqual({ people: 1, turns: 50, high: 0 });
    expect(matchUsageToWindows([sub], usage, now).people).toBe(1); // derived window ends at the period end here too
    // a mid-year annual cancel with wasTrial false uses monthly windows
    expect(matchUsageToWindows([{ ...sub, periodEnd: "2027-06-14T00:00:00.000Z" }], [{ email: "t@x.co", windowEnd: "2027-06-14T00:00:00.000Z", turns: 5 }], now).people).toBe(0);
    expect(matchUsageToWindows([{ ...sub, periodEnd: "2027-06-14T00:00:00.000Z", wasTrial: true }], [{ email: "t@x.co", windowEnd: "2027-06-14T00:00:00.000Z", turns: 5 }], now).people).toBe(1);
  });
});
