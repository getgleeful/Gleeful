import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * /terms and /privacy (11 Dec 2026): a picture hero plus a contents list. The list is a hand-written constant next to the headings, so it
 * can drift: every entry must point at an h2 with the same id and the same words. Also guards the shared pieces of the frame.
 */
const PAGES = ["terms", "privacy"] as const;
const src = (d: string) => readFileSync(`src/app/(marketing)/${d}/page.tsx`, "utf8");

describe.each(PAGES)("/%s contents list", (d) => {
  const s = src(d);
  const toc = [...s.matchAll(/\{ id: "([a-z-]+)", label: "([^"]+)" \}/g)].map((m) => ({ id: m[1], label: m[2] }));
  const h2 = [...s.matchAll(/<h2 id="([a-z-]+)">([^<]+)<\/h2>/g)].map((m) => ({ id: m[1], label: m[2] }));
  it("finds its entries and its headings (a guard that scans nothing proves nothing)", () => {
    expect(toc.length).toBeGreaterThanOrEqual(8);
    expect(h2.length).toBeGreaterThanOrEqual(8);
  });
  it("has one entry per h2, in the same order, with the same id and the same words", () => {
    expect(toc).toEqual(h2);
  });
  it("has no heading without an id and no duplicate id", () => {
    expect([...s.matchAll(/<h2>/g)]).toEqual([]);
    expect(new Set(h2.map((h) => h.id)).size).toBe(h2.length);
  });
  it("keeps the page's own header, footer links and a single h1 (in the hero)", () => {
    expect(s).toContain("<SiteHeader");
    expect(s).toContain("<InfoHero");
    expect(s).not.toMatch(/<h1/);
    expect(s).toContain('<nav aria-label="Footer">');
  });
});

describe("shared frame", () => {
  it("every scene prefixes its gradient ids with its uid and is hidden from assistive tech", () => {
    const s = readFileSync("src/components/landing/InfoScenes.tsx", "utf8");
    const ids = [...s.matchAll(/<(?:radial|linear)Gradient id=\{u\("([a-z]+)"\)\}/g)];
    expect(ids.length).toBeGreaterThanOrEqual(4);
    expect([...s.matchAll(/<svg [^>]*aria-hidden="true"/g)].length).toBe(4); // 3 scenes + the terms balloon
    expect(s).not.toMatch(/<(?:radial|linear)Gradient id="/);
  });
  it("the picture styles are loaded by both layouts that use them", () => {
    expect(readFileSync("src/app/(marketing)/layout.tsx", "utf8")).toContain("landing/info.css");
    expect(readFileSync("src/app/start/layout.tsx", "utf8")).toContain("landing/info.css");
  });
  it("/start keeps its test ids and shows the step as real text", () => {
    const shell = readFileSync("src/app/start/StartShell.tsx", "utf8");
    expect(shell).toContain('data-testid="ap-step"');
    expect(shell).toContain("Step {step} of {STEP_TOTAL}");
    expect(shell).toContain("<AppHeader signOut />");
    // nothing you can tap sits inside the hidden picture side
    const aside = shell.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
    expect(aside).toContain('aria-hidden="true"');
    expect(aside).not.toMatch(/<(a|button|input)\b/);
  });
  it("the set-up step names are one list shared by sign-in and /start", () => {
    expect(readFileSync("src/app/sign-in/page.tsx", "utf8")).toContain("SETUP_STEPS");
    expect(readFileSync("src/app/start/StartShell.tsx", "utf8")).toContain("SETUP_STEPS");
  });
  it("has a licence row", () => {
    expect(readFileSync("ASSET_LICENSES.md", "utf8")).toContain("| Info-page scenes");
  });
});
