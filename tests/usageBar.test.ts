import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { Subscription } from "@/lib/billing/plans";

vi.mock("server-only", () => ({}));
vi.mock("postgres", () => ({ default: () => { throw new Error("no real database in unit tests"); } }));
const { usageBar, childUsage, formatDuration } = await import("@/lib/billing/usage");
const { parseChildUsage, fetchChildUsage } = await import("@/lib/billing/usageClient");
const { turnsForMinutes } = await import("@/lib/billing/plans");

const NOW = new Date("2026-12-10T00:00:00Z");
const END = "2026-12-31T00:00:00.000Z";
const PLAN: Subscription = { plan: "solo", status: "active", periodEnd: END };
const TRIAL: Subscription = { plan: "family", status: "trialing", periodEnd: "2026-12-15T00:00:00.000Z" };
const usedMin = (m: number) => turnsForMinutes(m);

describe("usage bar math", () => {
  it("plan: allowance 10 h, filled by use, 'About ... left of 10 h · resets <date>'", () => {
    const b = usageBar(PLAN, usedMin(220), NOW)!;
    expect(b.capMinutes).toBe(600);
    expect(b.fraction).toBeCloseTo(220 / 600, 2);
    expect(b.level).toBe("calm");
    expect(b.leftMinutes).toBe(380);
    expect(b.label).toBe("About 6 h 20 min left of 10 h · resets December 31, 2026");
  });
  it("trial: 'of your 2-hour trial · ends <date>'", () => {
    const b = usageBar(TRIAL, usedMin(20), NOW)!;
    expect(b.trial).toBe(true);
    expect(b.label).toBe("About 1 h 40 min left of your 2-hour trial · ends December 15, 2026");
    const cancelledTrial = usageBar({ ...TRIAL, status: "canceled", wasTrial: true }, 0, NOW)!;
    expect(cancelledTrial.label).toMatch(/of your 2-hour trial · ends/);
  });
  it("plan + top-up: allowance includes this period's bonus", () => {
    const b = usageBar({ ...PLAN, bonusMinutes: 300 }, usedMin(600), NOW)!;
    expect(b.capMinutes).toBe(900);
    expect(b.label).toMatch(/^About 5 h left of 15 h/);
    expect(b.level).toBe("calm");
  });
  it("levels: amber from 80%, red at 100%; the words say it too", () => {
    expect(usageBar(PLAN, usedMin(479), NOW)!.level).toBe("calm");
    expect(usageBar(PLAN, usedMin(480), NOW)!).toMatchObject({ level: "amber", status: "Running low" });
    expect(usageBar(PLAN, usedMin(600), NOW)!).toMatchObject({ level: "red", status: "This month's time is used up" });
  });
  it("over the cap clamps: 0 left, bar full, never negative", () => {
    const b = usageBar(PLAN, usedMin(600) + 500, NOW)!;
    expect(b.fraction).toBe(1);
    expect(b.leftMinutes).toBe(0);
    expect(b.label).toMatch(/^About 0 min left of 10 h/);
    expect(usageBar(PLAN, -50, NOW)!.fraction).toBe(0);
    expect(usageBar(PLAN, NaN, NOW)!.leftMinutes).toBe(600);
  });
  it("period rollover: a new period starts full with no bonus; an ended period shows no bar", () => {
    const next: Subscription = { ...PLAN, periodEnd: "2027-01-31T00:00:00.000Z" }; // lookup gives no bonus/usage for the new period
    expect(usageBar(next, 0, NOW)).toMatchObject({ capMinutes: 600, fraction: 0, leftMinutes: 600 });
    expect(usageBar({ ...PLAN, periodEnd: "2026-12-01T00:00:00.000Z" }, 0, NOW)).toBeNull();
  });
  it("nothing to measure: no plan, refunded, payment failed", () => {
    expect(usageBar(null, 0, NOW)).toBeNull();
    expect(usageBar({ ...PLAN, status: "refunded" }, 0, NOW)).toBeNull();
    expect(usageBar({ ...PLAN, status: "past_due" }, 0, NOW)).toBeNull();
  });
  it("durations read naturally", () => {
    expect([formatDuration(0), formatDuration(45), formatDuration(60), formatDuration(380), formatDuration(-3)]).toEqual(["0 min", "45 min", "1 h", "6 h 20 min", "0 min"]);
  });
});

describe("honesty: every line says About (an estimate)", () => {
  it("parent and child labels all start with 'About'", () => {
    for (const [s, used] of [[PLAN, 0], [PLAN, usedMin(590)], [PLAN, usedMin(9999)], [TRIAL, 0], [{ ...PLAN, bonusMinutes: 300 }, 10]] as const) {
      const b = usageBar(s, used, NOW)!;
      expect(b.label.startsWith("About ")).toBe(true);
      expect(childUsage(b)!.label.startsWith("About ")).toBe(true);
    }
  });
  it("the parent page carries the estimate note and the HUD meter is labelled an estimate", () => {
    expect(readFileSync("src/app/parent/BillingSection.tsx", "utf8")).toContain("Hours are estimated from lesson activity.");
    expect(readFileSync("src/components/UsageMeter.tsx", "utf8")).toContain("Lesson time used (estimate)");
  });
});

describe("child view (lesson app)", () => {
  it("'About 6 h left this month'; under an hour shows minutes; trial says so", () => {
    expect(childUsage(usageBar(PLAN, usedMin(220), NOW))!.label).toBe("About 6 h left this month");
    expect(childUsage(usageBar(PLAN, usedMin(570), NOW))!.label).toBe("About 30 min left this month");
    expect(childUsage(usageBar(TRIAL, 0, NOW))!.label).toBe("About 2 h left in the free trial");
  });
  it("a gentle grown-up note from 90% until used up (the existing cap message covers 100%)", () => {
    expect(childUsage(usageBar(PLAN, usedMin(530), NOW))!.note).toBeNull();
    expect(childUsage(usageBar(PLAN, usedMin(540), NOW))!.note).toBe("Almost out of hours this month — ask a grown-up");
    expect(childUsage(usageBar(PLAN, usedMin(600), NOW))!.note).toBeNull();
  });
  it("has no price, no date, no button, no plan or ids", () => {
    for (const used of [0, usedMin(540), usedMin(600)]) {
      const c = childUsage(usageBar({ ...PLAN, bonusMinutes: 300 }, used, NOW))!;
      expect(Object.keys(c).sort()).toEqual(["fraction", "label", "level", "note"]);
      expect(JSON.stringify(c)).not.toMatch(/\$|US|usd|price|2026|solo|family|http|top-?up|add /i);
    }
  });
  it("the client reader drops anything unexpected (a price, markup, a bad level)", () => {
    expect(parseChildUsage({ fraction: 0.5, level: "calm", label: "About 5 h left this month", note: null })).toMatchObject({ label: "About 5 h left this month" });
    expect(parseChildUsage({ fraction: 0.5, level: "calm", label: "Buy more for US$25" })).toBeNull();
    expect(parseChildUsage({ fraction: 0.5, level: "calm", label: "<b>x</b>" })).toBeNull();
    expect(parseChildUsage({ fraction: 0.5, level: "purple", label: "About 5 h left" })).toBeNull();
    expect(parseChildUsage({ fraction: 5, level: "red", label: "About 0 min left this month" })!.fraction).toBe(1);
    expect(parseChildUsage(null)).toBeNull();
  });
  it("fetch failures mean no bar, never an error", async () => {
    expect(await fetchChildUsage((async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBeNull();
    expect(await fetchChildUsage((async () => new Response("", { status: 500 })) as unknown as typeof fetch)).toBeNull();
  });
  it("the HUD reads usage only when the lesson menu opens, and shows no price or link", () => {
    const hud = readFileSync("src/components/Hud.tsx", "utf8");
    expect(hud).toMatch(/if \(!infoOpen\) return;[\s\S]*fetchChildUsage\(\)/);
    const start = hud.indexOf("{usage && <UsageMeter");
    const block = hud.slice(start, hud.indexOf("</p>}", start) + 5);
    expect(block).toContain('testId="hud-usage"');
    expect(block).not.toMatch(/\$|href|topup|checkout/i);
  });
});

describe("/api/billing/usage", () => {
  beforeEach(() => { vi.resetModules(); });
  const load = async (opts: { mode?: string; parent?: { id: string; email: string | null } | null; sub?: Subscription | null; used?: number; fail?: boolean }) => {
    vi.resetModules();
    process.env.PAYMENTS_MODE = opts.mode ?? "sandbox";
    vi.doMock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({}) }));
    vi.doMock("@/lib/auth/parent", () => ({ currentParent: async () => (opts.parent === undefined ? { id: "p", email: "mum@example.com" } : opts.parent) }));
    vi.doMock("@/lib/billing/store", () => ({ pgStore: { lookup: async () => { if (opts.fail) throw new Error("db"); return { sub: opts.sub ?? null, usedTurns: opts.used ?? 0 }; } } }));
    return (await import("@/app/api/billing/usage/route")).GET;
  };
  it("signed-in parent with a plan: the child-safe view only, not cached", async () => {
    const GET = await load({ sub: { plan: "solo", status: "active", periodEnd: "2099-01-01T00:00:00.000Z" }, used: usedMin(220) });
    const r = await GET();
    expect(r.headers.get("cache-control")).toContain("no-store");
    const j = await r.json();
    expect(j).toEqual({ usage: { fraction: expect.any(Number), level: "calm", label: "About 6 h left this month", note: null }, canTopUp: true });
    expect(JSON.stringify(j)).not.toMatch(/mum@|solo|2099|\$/);
  });
  it("a paid plan that already bought the most packs this period: canTopUp false", async () => {
    const GET = await load({ sub: { plan: "solo", status: "active", periodEnd: "2099-01-01T00:00:00.000Z", topups: 4 } as Subscription, used: usedMin(10) });
    expect((await (await GET()).json()).canTopUp).toBe(false);
  });
  it("a trial can never buy extra hours: canTopUp false (Kiko, 12 Dec 2026)", async () => {
    const GET = await load({ sub: { plan: "solo", status: "trialing", periodEnd: "2099-01-01T00:00:00.000Z" } as Subscription, used: usedMin(10) });
    expect((await (await GET()).json()).canTopUp).toBe(false);
  });
  it("payments off, signed out, no verified e-mail or database down: usage null", async () => {
    expect(await (await (await load({ mode: "off" }))()).json()).toEqual({ usage: null, canTopUp: false });
    expect(await (await (await load({ parent: null }))()).json()).toEqual({ usage: null, canTopUp: false });
    expect(await (await (await load({ parent: { id: "p", email: null } }))()).json()).toEqual({ usage: null, canTopUp: false });
    expect(await (await (await load({ fail: true }))()).json()).toEqual({ usage: null, canTopUp: false });
    delete process.env.PAYMENTS_MODE;
  });
});
