import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { canStartNow, START_NOW_LEAD_MS, TRIAL_MINUTES, type Subscription } from "@/lib/billing/plans";
import { dodoProvider } from "@/lib/billing/dodo";

/** "Start my plan now" (Kiko, 12 Dec 2026): a trial with its 2 hours used ends early and pays today, for a fresh month. */
const NOW = new Date("2026-12-12T06:00:00Z");
const trial = (end = "2026-12-15T10:00:00Z"): Subscription => ({ plan: "solo", status: "trialing", periodEnd: end });
const turnsFor = (min: number) => Math.ceil(min * 2.7) + 5;

describe("canStartNow", () => {
  it("only a trial whose hours are used up, still inside its trial", () => {
    expect(canStartNow(trial(), turnsFor(TRIAL_MINUTES), NOW)).toBe(true);
    expect(canStartNow(trial(), 0, NOW)).toBe(false); // hours left: not offered
    expect(canStartNow({ ...trial(), status: "active" }, turnsFor(TRIAL_MINUTES), NOW)).toBe(false);
    expect(canStartNow({ ...trial(), status: "canceled" }, turnsFor(TRIAL_MINUTES), NOW)).toBe(false);
    expect(canStartNow(null, 0, NOW)).toBe(false);
    expect(canStartNow(trial("2026-12-12T05:00:00Z"), turnsFor(TRIAL_MINUTES), NOW)).toBe(false); // trial already over
    expect(canStartNow(trial(new Date(NOW.getTime() + START_NOW_LEAD_MS - 1).toISOString()), turnsFor(TRIAL_MINUTES), NOW)).toBe(false); // ends anyway
  });
});

describe("Dodo startNow", () => {
  const cfg = { env: "test_mode", baseUrl: "https://test.dodopayments.com", apiKey: "k", webhookKey: "w", products: { solo: "pdt_a", family: "pdt_b", soloAnnual: null, familyAnnual: null, topup5: null, topup10: null } } as never;
  const TRIAL_END = "2026-12-15T10:51:35Z";
  const at = () => new Date(Date.now() + 120_000);
  const dodo = (getBody: unknown, patch = 200, calls: [string, RequestInit][] = []) => dodoProvider(cfg, (async (u: string, i: RequestInit) => {
    calls.push([u, i]);
    if (i.method === "GET") return new Response(JSON.stringify(getBody), { status: 200 });
    if (patch === 0) throw new Error("timeout");
    return new Response("{}", { status: patch });
  }) as never);
  const inTrial = { status: "active", next_billing_date: TRIAL_END, cancel_at_next_billing_date: false };
  it("reads the subscription first, then PATCHes only next_billing_date while it is still in its trial", async () => {
    const calls: [string, RequestInit][] = [];
    const t = at();
    expect(await dodo(inTrial, 200, calls).startNow("sub_0NtdOoX5jXVyQBmHIEWng", t, TRIAL_END)).toBe("started");
    expect(calls.map(([u, i]) => `${i.method} ${u}`)).toEqual(["GET https://test.dodopayments.com/subscriptions/sub_0NtdOoX5jXVyQBmHIEWng", "PATCH https://test.dodopayments.com/subscriptions/sub_0NtdOoX5jXVyQBmHIEWng"]);
    expect(JSON.parse(String(calls[1][1].body))).toEqual({ next_billing_date: t.toISOString() });
  });
  it("never charges twice: a date that already moved (second click, already renewed), a cancel, or not active sends nothing", async () => {
    for (const body of [{ ...inTrial, next_billing_date: new Date(Date.now() + 60_000).toISOString() }, { ...inTrial, next_billing_date: "2027-01-12T06:02:00Z" }, { ...inTrial, cancel_at_next_billing_date: true }, { ...inTrial, status: "on_hold" }, {}]) {
      const calls: [string, RequestInit][] = [];
      expect(await dodo(body, 200, calls).startNow("sub_x", at(), TRIAL_END)).toBe("refused");
      expect(calls.filter(([, i]) => i.method === "PATCH")).toEqual([]);
    }
  });
  it("Dodo says no = refused; no answer to the PATCH = unknown (it may have gone through); bad input sends nothing", async () => {
    expect(await dodo(inTrial, 422).startNow("sub_x", at(), TRIAL_END)).toBe("refused");
    expect(await dodo(inTrial, 0).startNow("sub_x", at(), TRIAL_END)).toBe("unknown");
    const calls: [string, RequestInit][] = [];
    expect(await dodo(inTrial, 200, calls).startNow("../customers", at(), TRIAL_END)).toBe("refused");
    expect(await dodo(inTrial, 200, calls).startNow("sub_x", new Date(Date.now() - 1000), TRIAL_END)).toBe("refused");
    expect(calls).toEqual([]);
  });
});

describe("/api/billing/start-now", () => {
  beforeEach(() => { vi.resetModules(); });
  const load = async (o: { sub?: Subscription | null; used?: number; site?: string; result?: "started" | "refused" | "unknown" }) => {
    process.env.PAYMENTS_MODE = "sandbox";
    const started: string[] = [];
    vi.doMock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({}) }));
    vi.doMock("@/lib/auth/parent", () => ({ currentParent: async () => ({ id: "p1", email: "mum@example.com" }) }));
    vi.doMock("@/lib/billing/store", () => ({ pgStore: { lookup: async () => ({ sub: o.sub ?? null, usedTurns: o.used ?? 0 }), subscriptionId: async () => "sub_abc" } }));
    vi.doMock("@/lib/billing/active", () => ({ activeProvider: () => ({ startNow: async (id: string) => { started.push(id); return o.result ?? "started"; } }) }));
    const { POST } = await import("@/app/api/billing/start-now/route");
    const req = (site = o.site ?? "same-origin") => new Request("https://getgleeful.com/api/billing/start-now", { method: "POST", headers: { "sec-fetch-site": site, origin: "https://getgleeful.com" } });
    const { NextRequest } = await import("next/server");
    return { run: async () => POST(new NextRequest(req())), started };
  };
  const end = new Date(Date.now() + 3 * 86_400_000).toISOString();
  it("a used-up trial: asks Dodo, then shows 'starting'", async () => {
    const t = await load({ sub: trial(end), used: turnsFor(TRIAL_MINUTES) });
    const r = await t.run();
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("https://getgleeful.com/parent?billing=starting");
    expect(t.started).toEqual(["sub_abc"]);
  });
  it("hours left, a paid plan, or a cross-site post: nothing is sent to Dodo", async () => {
    for (const o of [{ sub: trial(end), used: 0 }, { sub: { ...trial(end), status: "active" as const }, used: turnsFor(TRIAL_MINUTES) }, { sub: trial(end), used: turnsFor(TRIAL_MINUTES), site: "cross-site" }]) {
      const t = await load(o);
      const r = await t.run();
      expect(r.headers.get("location")).toBe("https://getgleeful.com/parent");
      expect(t.started).toEqual([]);
    }
  });
  it("Dodo says no: 'nothing was charged'; no answer: 'may still go through, don't press again'", async () => {
    const t = await load({ sub: trial(end), used: turnsFor(TRIAL_MINUTES), result: "refused" });
    expect((await t.run()).headers.get("location")).toBe("https://getgleeful.com/parent?billing=start-failed");
  });
  it("no answer from Dodo: 'may still go through'", async () => {
    const u = await load({ sub: trial(end), used: turnsFor(TRIAL_MINUTES), result: "unknown" });
    expect((await u.run()).headers.get("location")).toBe("https://getgleeful.com/parent?billing=start-unknown");
  });
  it("an annual trial is told the annual price, never the monthly one", () => {
    const s = readFileSync("src/app/parent/BillingSection.tsx", "utf8");
    expect(s).toMatch(/yearly \? `US\$\$\{p\.annualUsd\}, then yearly` : `US\$\$\{p\.priceUsd\}, then monthly`/);
  });
  it("the parent page shows the button only when canStartNow says so, as a plain same-site form", () => {
    const s = readFileSync("src/app/parent/BillingSection.tsx", "utf8");
    expect(s).toMatch(/startNow = startNote !== "starting" && startNote !== "unknown" && canStartNow\(sub, usedTurns, new Date\(\)\)/);
    expect(s).toContain('<form action="/api/billing/start-now" method="post">');
  });
});
