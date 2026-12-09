// /admin "Visuals to build next": every state of the panel renders, and a problem in it never takes another panel down.
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { GapRow } from "@/lib/kit/gaps";

type Gaps = () => Promise<GapRow[]>;
async function render(opts: { configured: boolean; gaps?: Gaps; feedback?: () => Promise<never[]> }) {
  vi.resetModules();
  vi.doMock("@/lib/admin/guard", () => ({ requireAdmin: async () => {} }));
  vi.doMock("@/lib/billing/store", async (orig) => ({ ...(await orig<Record<string, unknown>>()), billingConfigured: () => opts.configured }));
  vi.doMock("@/lib/billing/dashboard", async (orig) => ({ ...(await orig<Record<string, unknown>>()), loadDashboard: async () => { throw Object.assign(new Error("no db in this test"), { code: "08006" }); } }));
  vi.doMock("@/lib/feedback/store", async (orig) => ({ ...(await orig<Record<string, unknown>>()), recentFeedback: opts.feedback ?? (async () => []) }));
  const topGaps = vi.fn(opts.gaps ?? (async () => []));
  vi.doMock("@/lib/kit/gaps", async (orig) => ({ ...(await orig<Record<string, unknown>>()), topGaps }));
  const { default: Page } = await import("@/app/admin/page");
  return { html: renderToStaticMarkup(await Page()), topGaps };
}
const panel = (html: string) => {
  const at = html.indexOf('data-testid="panel-gaps"');
  expect(at, "panel-gaps is on the page").toBeGreaterThan(-1);
  return html.slice(at, html.indexOf("</section>", at));
};

describe("/admin: Visuals to build next", () => {
  afterEach(() => { vi.doUnmock("@/lib/billing/store"); vi.doUnmock("@/lib/billing/dashboard"); vi.doUnmock("@/lib/feedback/store"); vi.doUnmock("@/lib/kit/gaps"); vi.doUnmock("@/lib/admin/guard"); vi.resetModules(); });

  it("database not configured: the panel says so, asks the database nothing, and shows no table", async () => {
    const { html, topGaps } = await render({ configured: false, gaps: async () => { throw new Error("must not be called"); } });
    const p = panel(html);
    expect(topGaps).not.toHaveBeenCalled();
    expect(p).toContain("Not available until the database connection works.");
    expect(p).not.toContain("gaps-table");
    expect(p).toContain("Visuals to build next");
  });

  it("zero rows: a designed empty state, not an empty table", async () => {
    const { html, topGaps } = await render({ configured: true, gaps: async () => [] });
    const p = panel(html);
    expect(topGaps).toHaveBeenCalledTimes(1);
    expect(p).toContain("Nothing missing yet.");
    expect(p).not.toContain("gaps-table");
    expect(p).not.toContain("gaps-off");
  });

  it("rows: label, count and dates only; a hostile label is escaped", async () => {
    const rows: GapRow[] = [
      { label: "toy car", asks: 12, firstAt: "2026-12-01T03:04:05.000Z", lastAt: "2026-12-09T01:02:03.000Z" },
      { label: "<img src=x onerror=alert(1)>", asks: 1, firstAt: "2026-12-02T00:00:00.000Z", lastAt: "2026-12-02T00:00:00.000Z" },
    ];
    const p = panel((await render({ configured: true, gaps: async () => rows })).html);
    expect(p).toContain('data-testid="gaps-table"');
    expect(p).toContain("toy car");
    expect(p).toMatch(/<td>12<\/td><td>2026-12-09<\/td><td>2026-12-01<\/td>/);
    expect(p).not.toContain("<img");
    expect(p).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(p).not.toContain("T01:02:03"); // days only
  });

  it("migration not applied (42P01) or a stuck query: the panel names the kind of problem and the page still renders", async () => {
    const missing = await render({ configured: true, gaps: async () => { throw Object.assign(new Error('relation "visual_gaps" does not exist: secret detail'), { code: "42P01" }); } });
    const p = panel(missing.html);
    expect(p).toContain("error 42P01");
    expect(p).toContain("migration may not be applied");
    expect(p).not.toContain("secret detail"); // no message text reaches the page
    expect(p).not.toContain("gaps-table");
    for (const t of ["panel-feedback", "panel-switches", "panel-voice"]) expect(missing.html, t).toContain(t);
  });

  it("a broken visuals list does not switch the feedback inbox off", async () => {
    // Customers is made to fail in every test here, so read the inbox on its own: gaps failing must not add to what it shows.
    const okGaps = (await render({ configured: true, gaps: async () => [] })).html;
    const badGaps = (await render({ configured: true, gaps: async () => { throw new Error("boom"); } })).html;
    const inbox = (h: string) => { const at = h.indexOf('data-testid="panel-feedback"'); return h.slice(at, h.indexOf("</section>", at)); };
    expect(inbox(badGaps)).toBe(inbox(okGaps));
    expect(panel(badGaps)).toContain("could not be read just now (error)");
  });
});
