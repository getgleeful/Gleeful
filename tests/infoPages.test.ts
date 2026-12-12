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
    expect(s).toContain("<InfoFooter />");
  });
});

describe("shared frame", () => {
  it("every scene prefixes its gradient ids with its uid and is hidden from assistive tech", () => {
    const s = readFileSync("src/components/landing/InfoScenes.tsx", "utf8");
    const ids = [...s.matchAll(/<(?:radial|linear)Gradient id=\{u\("([a-z]+)"\)\}/g)];
    expect(ids.length).toBeGreaterThanOrEqual(4);
    expect([...s.matchAll(/<svg [^>]*aria-hidden="true"/g)].length).toBe(6); // 5 scenes + the terms balloon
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
  it("narrow screens get a dropdown contents list, not a sideways-scrolling strip (Kiko, 12 Dec 2026)", () => {
    const tsx = readFileSync("src/components/landing/InfoPage.tsx", "utf8");
    const css = readFileSync("src/components/landing/info.css", "utf8");
    expect(tsx).toContain('<details className="lp-toc lp-toc-drop">');
    expect(css).not.toMatch(/\.lp-toc[^{]*\{[^}]*overflow-x/);
  });
  it("the hero lines read as a launched product: no early-access, plain-language or lawyer lines (Kiko, 12 Dec 2026)", () => {
    for (const d of PAGES) {
      const hero = src(d).match(/<InfoHero[\s\S]*?<\/InfoHero>/)?.[0] ?? "";
      expect(hero.length).toBeGreaterThan(40);
      expect(hero).not.toMatch(/early.access|plain language|lawyer|test product/i);
    }
  });
  it("has a licence row", () => {
    expect(readFileSync("ASSET_LICENSES.md", "utf8")).toContain("| Info-page scenes");
  });
});

describe("the admin account only uses /admin (Kiko, 12 Dec 2026)", () => {
  it.each([
    ["src/app/learn/layout.tsx", 'if (await isAdminSession()) redirect("/admin");'],
    ["src/app/start/page.tsx", 'if (await isAdminSession()) redirect("/admin");'],
    ["src/app/parent/page.tsx", 'if (await isAdminSession()) redirect("/admin");'],
    ["src/app/sign-in/page.tsx", 'redirect((await isAdminSession()) ? "/admin" : next)'],
  ])("%s sends the admin to /admin", (f, line) => {
    expect(readFileSync(f, "utf8")).toContain(line);
  });
  it("requireAdmin and isAdminSession share one check, and a failure still ends in notFound", () => {
    const g = readFileSync("src/lib/admin/guard.ts", "utf8");
    expect(g).toMatch(/if \(!\(await isAdminSession\(\)\)\) notFound\(\);/);
    expect(g).toMatch(/catch \{\s*ok = false;/);
  });
});

describe("launch wording (Kiko, 12 Dec 2026): no early-access or lawyer lines in anything a visitor or crawler reads", () => {
  const FILES = [
    "src/app/(marketing)/terms/page.tsx", "src/app/(marketing)/privacy/page.tsx", "src/app/(marketing)/refunds/page.tsx",
    "src/app/(marketing)/layout.tsx", "src/lib/seo/site.ts", "src/components/landing/chapters.ts", "src/components/landing/aboutCopy.ts",
    "src/app/start/page.tsx", "public/llms.txt",
  ];
  it.each(FILES)("%s", (f) => {
    const s = readFileSync(f, "utf8");
    expect(s.length).toBeGreaterThan(100);
    expect(s).not.toMatch(/early.access|lawyer|plain.language/i);
  });
  it("the consent points the parent agrees to", async () => {
    const { CONSENT_POINTS } = await import("@/lib/consent/text");
    expect(CONSENT_POINTS.join(" ")).not.toMatch(/early.access|lawyer/i);
  });
});

describe("/about and /faq use the picture-hero frame (Kiko, 12 Dec 2026)", () => {
  it.each([["about", "seaside"], ["faq", "orchard"]])("/%s", (d, tone) => {
    const s = src(d);
    expect(s).toContain(`<InfoHero tone="${tone}"`);
    expect(s).toContain("<InfoFooter />");
    expect(s).not.toMatch(/<h1/);
    expect(s).not.toMatch(/style=\{/);
  });
  it("the footer links every public page", () => {
    const f = readFileSync("src/components/landing/InfoFooter.tsx", "utf8");
    for (const h of ["/", "/pricing", "/faq", "/about", "/privacy", "/terms", "/refunds"]) expect(f).toContain(`href="${h}"`);
  });
});

describe("every page shows its own tutor poses (Kiko, 12 Dec 2026)", () => {
  it("no pose is used on two pages", () => {
    const page = readFileSync("src/components/landing/InfoPage.tsx", "utf8");
    const cast = page.match(/const CAST[^=]*= \{([^}]*)\}/)?.[1] ?? "";
    const poses = [...cast.matchAll(/"([a-zA-Z]+)"/g)].map((m) => m[1]);
    const shell = readFileSync("src/app/start/StartShell.tsx", "utf8");
    poses.push(...[...shell.matchAll(/<Host who="([a-zA-Z]+)"/g)].map((m) => m[1]));
    expect(poses.length).toBe(10);
    expect(new Set(poses).size).toBe(poses.length);
  });
});

describe("extra hours on /pricing are for paid plans only (Kiko, 12 Dec 2026)", () => {
  it("buttons show only when the server says this family can buy (the checkout's own top-up rule)", () => {
    const c = readFileSync("src/components/landing/ExtraHours.tsx", "utf8");
    expect(c).toMatch(/if \(signedIn\) fetchCanTopUp\(\)\.then\(setCan\)/);
    expect(c).toMatch(/\{can \? \(/);
    const r = readFileSync("src/app/api/billing/usage/route.ts", "utf8");
    expect(r).toMatch(/const o = topupOffer\(sub, usedTurns, now\);/);
    expect(r).toMatch(/o === "available" \|\| o === "prominent"/);
  });
  it("the usage route still gives the browser no plan, price, date or e-mail", () => {
    const r = readFileSync("src/app/api/billing/usage/route.ts", "utf8");
    expect(r).toMatch(/JSON\.stringify\(\{ usage, canTopUp \}\)/);
  });
  it("fetchCanTopUp is false on anything unexpected", async () => {
    const { fetchCanTopUp } = await import("@/lib/billing/usageClient");
    const res = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;
    expect(await fetchCanTopUp(res({ canTopUp: true }))).toBe(true);
    expect(await fetchCanTopUp(res({ canTopUp: "yes" }))).toBe(false);
    expect(await fetchCanTopUp(res({}, false))).toBe(false);
    expect(await fetchCanTopUp((async () => { throw new Error("x"); }) as unknown as typeof fetch)).toBe(false);
  });
});
