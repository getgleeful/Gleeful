/**
 * The buyer's billing country (Kiko, 12 Dec 2026): the Dodo webhook's data.billing.country, COUNTRY ONLY, shown on
 * /admin as "Buyers by country". Field path verified on real test deliveries (subscription.renewed, payment.succeeded).
 */
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { emptyDashboard, sampleDashboard } from "./helpers/adminFixture";
vi.mock("server-only", () => ({}));
vi.mock("postgres", () => ({ default: () => { throw new Error("no database in unit tests"); } }));
const { mapDodoEvent } = await import("@/lib/billing/dodo");
const { DashboardView, countryName } = await import("@/app/admin/dashboard/DashboardView");

const PRODUCTS = { solo: "pdt_SoloTest0001", family: "pdt_FamilyTest001" };
const ev = (type: string, data: Record<string, unknown> = {}) => ({
  business_id: "bus_1", type, timestamp: "2026-12-01T00:00:00Z",
  data: { subscription_id: "sub_1", product_id: PRODUCTS.solo, customer: { customer_id: "cus_1", email: "mum@example.com" }, created_at: "2026-12-01T00:00:00Z", next_billing_date: "2026-12-08T00:00:00Z", trial_period_days: 7, ...data },
});
const m = (j: unknown) => mapDodoEvent(j, "msg_1", PRODUCTS);
const ADDRESS = { city: "Imus", country: "PH", state: "Cavite", street: "1 Secret Street", zipcode: "4103" };

describe("billing country from the Dodo webhook", () => {
  it("takes the 2-letter country and nothing else from the billing address", () => {
    const c = m(ev("subscription.active", { billing: ADDRESS }))!;
    expect(c.country).toBe("PH");
    const flat = JSON.stringify(c);
    for (const secret of ["Imus", "Cavite", "Secret Street", "4103"]) expect(flat, secret).not.toContain(secret);
    expect(m(ev("subscription.renewed", { billing: ADDRESS }))).toMatchObject({ country: "PH" });
  });
  it("lower case is upper-cased; anything that is not two letters is dropped, never guessed", () => {
    expect(m(ev("subscription.active", { billing: { country: "ph" } }))).toMatchObject({ country: "PH" });
    for (const bad of [undefined, null, "", "P", "PHL", "Philippines", "P1", "--", "ß", "ﬁ", 63, { code: "PH" }, ["PH"]]) {
      const c = m(ev("subscription.active", { billing: { country: bad } }));
      expect(c, JSON.stringify(bad)).not.toBeNull();
      expect(c, JSON.stringify(bad)).not.toHaveProperty("country");
    }
    expect(m(ev("subscription.active"))).not.toHaveProperty("country"); // no billing object at all
    expect(m(ev("subscription.active", { billing: "PH" }))).not.toHaveProperty("country");
  });
  it("the store writes the country in its own statement after the plan change, and survives a missing column", () => {
    const s = readFileSync("src/lib/billing/store.ts", "utf8");
    expect(s).toMatch(/update public\.subscriptions set country = \$\{country\} where email_norm = \$\{buyer\} and country is distinct from \$\{country\}/);
    expect(s).toMatch(/if \(country && outcome === "applied"\) \{\s*try \{/);
    // The plan upserts themselves must not name the column: they have to keep working before the migration is applied.
    for (const up of s.match(/insert into public\.subscriptions \([^)]*\)/g) ?? []) expect(up).not.toContain("country");
    // No other address field is read anywhere in the billing code.
    for (const f of ["src/lib/billing/dodo.ts", "src/lib/billing/store.ts", "src/lib/billing/dashboard.ts"]) expect(readFileSync(f, "utf8"), f).not.toMatch(/\.(street|zipcode|city)\b/);
  });
});

describe("/admin: Buyers by country", () => {
  it("lists countries by name with buyers and how many have a plan now; unknown is labelled", () => {
    const html = renderToStaticMarkup(createElement(DashboardView, { d: sampleDashboard(30) }));
    const panel = html.slice(html.indexOf('data-testid="panel-country"'));
    expect(panel).toContain("Buyers by country");
    expect(panel).toContain("Philippines"); expect(panel).toContain("United States"); expect(panel).toContain("Not known yet");
    expect(panel.indexOf("Philippines")).toBeLessThan(panel.indexOf("United States"));
    expect(panel).toMatch(/Philippines.*?<strong>12<\/strong>.*?>9</s);
  });
  it("empty state, and a code the runtime does not know is shown as the code", () => {
    const html = renderToStaticMarkup(createElement(DashboardView, { d: emptyDashboard(30) }));
    expect(html).toContain("No buyers yet.");
    expect(countryName(null)).toBe("Not known yet");
    expect(countryName("PH")).toBe("Philippines");
    expect(typeof countryName("ZZ")).toBe("string");
  });
  it("the Privacy notice says we keep the billing country and only the country", () => {
    const p = readFileSync("src/app/(marketing)/privacy/page.tsx", "utf8");
    expect(p).toMatch(/the country of your billing address \(the country only, we do not keep the rest of the address\)/);
  });
});

describe("/admin: customers and revenue in one card", () => {
  it("one card holds the estimate and a per-plan breakdown that adds up to it; only paying rows earn", () => {
    const html = renderToStaticMarkup(createElement(DashboardView, { d: sampleDashboard(30) }));
    expect(html.match(/data-testid="stats-mrr"/g)).toHaveLength(1);
    const card = html.slice(html.indexOf('data-testid="panel-customers"'), html.indexOf('data-testid="panel-activity"') > 0 ? html.indexOf('data-testid="panel-activity"') : undefined);
    expect(card).toContain("Customers and revenue right now");
    expect(card).toContain("stats-mrr"); expect(card).toContain("stats-current"); expect(card).toContain("Est. per month");
    // sample: 9 Solo paying (9 x 29 = 261), 3 Family paying (3 x 79 = 237), total 498; the trial row earns nothing.
    expect(card).toMatch(/row-solo-active-month.*?US\$261/s);
    expect(card).toMatch(/row-family-active-month.*?US\$237/s);
    expect(card).toMatch(/row-solo-trialing-month.*?US\$0/s);
    expect(card).toMatch(/<tfoot>.*?US\$498.*?<\/tfoot>/s);
    expect(html).not.toContain('aria-label="Estimated monthly revenue"'); // the separate tile is gone
  });
  it("annual rows count at the yearly price divided by 12 and say so", async () => {
    const { rowMonthlyUsd } = await import("@/lib/billing/plans");
    expect(rowMonthlyUsd({ plan: "solo", status: "active", interval: "year", count: 2 })).toBe(50);
    expect(rowMonthlyUsd({ plan: "family", status: "trialing", count: 5 })).toBe(0);
    const d = sampleDashboard(30);
    const html = renderToStaticMarkup(createElement(DashboardView, { d: { ...d, stats: { ...d.stats, current: [{ plan: "solo", status: "active", interval: "year", count: 2 }], estMonthlyUsd: 50 } } }));
    expect(html).toContain("Solo, paying (annual)");
    expect(html).toMatch(/row-solo-active-year.*?US\$50/s);
  });
});
