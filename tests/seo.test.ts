import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  PRIVATE_PREFIXES, PUBLIC_PATHS, WELCOMED_BOTS, indexingEnabled, isPrivatePath, jsonLd,
  normaliseSiteUrl, pageSeo, robotsConfig, serialiseJsonLd, sitemapEntries,
} from "@/lib/seo/site";
import nextConfig, { PRIVATE_ROUTE_SOURCES } from "../next.config.mjs";

const SITE = "https://gleeful.example";
type HeaderRule = { source: string; headers: { key: string; value: string }[] };

describe("indexing switch", () => {
  it("is off unless SITE_INDEXING is exactly 'on'", () => {
    expect(indexingEnabled({})).toBe(false);
    expect(indexingEnabled({ SITE_INDEXING: "true" })).toBe(false);
    expect(indexingEnabled({ SITE_INDEXING: "on" })).toBe(true);
  });
  it("robots.txt disallows everything while off", () => {
    const r = robotsConfig(false, SITE);
    expect(r.rules).toEqual([{ userAgent: "*", disallow: "/" }]);
    expect(r.sitemap).toBeUndefined();
  });
});

describe("robots.txt when indexing is on", () => {
  const r = robotsConfig(true, SITE);
  it("welcomes the named search and AI crawlers", () => {
    const bots = r.rules[0].userAgent as string[];
    for (const b of ["GPTBot", "ClaudeBot", "PerplexityBot", "OAI-SearchBot", "Google-Extended", "Googlebot", "Bingbot"]) expect(bots).toContain(b);
    expect(WELCOMED_BOTS).toEqual(bots);
  });
  it("every rule disallows every private prefix", () => {
    for (const rule of r.rules) for (const p of PRIVATE_PREFIXES) expect(rule.disallow).toContain(p);
  });
  it("points at the sitemap on our own origin", () => {
    expect(r.sitemap).toBe(`${SITE}/sitemap.xml`);
  });
});

describe("private paths", () => {
  it.each(["/api", "/api/brain", "/admin", "/auth/callback", "/feedback", "/parent", "/parent/", "/PARENT", "/sign-in", "/start", "/tester", "/tester/x", "/voice-lab"])("%s is private", (p) => expect(isPrivatePath(p)).toBe(true));
  it.each(["/", "/pricing", "/faq", "/about", "/privacy", "/terms", "/refunds", "/learn", "/learn/", "/parents-guide", "/apiary", "/testers"])("%s is not private", (p) => expect(isPrivatePath(p)).toBe(false));
  it("the public set is exactly the eight pages the founder named (4 Dec 2026: all public pages indexable), and the private set the nine technical ones", () => {
    expect([...PUBLIC_PATHS]).toEqual(["/", "/pricing", "/faq", "/about", "/privacy", "/terms", "/refunds", "/learn"]);
    expect([...PRIVATE_PREFIXES]).toEqual(["/admin", "/api", "/auth", "/feedback", "/parent", "/sign-in", "/start", "/tester", "/voice-lab"]);
  });
  it("the sitemap lists exactly the public pages, absolute https URLs, no private ones", () => {
    const urls = sitemapEntries(SITE).map((e) => e.url);
    expect(urls).toEqual([SITE, ...PUBLIC_PATHS.filter((p) => p !== "/").map((p) => `${SITE}${p}`)]);
    for (const u of sitemapEntries("https://gleeful.example").map((e) => e.url)) expect(u).toMatch(/^https:\/\//);
    for (const p of PUBLIC_PATHS) expect(isPrivatePath(p)).toBe(false);
    for (const p of PRIVATE_PREFIXES) expect(urls.some((u) => u.endsWith(p))).toBe(false);
  });
  it("robots.txt (indexing on) allows every public page and disallows the private set; off, it disallows everything", () => {
    const on = robotsConfig(true, SITE).rules[1];
    for (const p of PUBLIC_PATHS) expect(on.allow).toContain(p);
    for (const p of PRIVATE_PREFIXES) expect(on.disallow).toContain(p);
    expect(robotsConfig(false, SITE).rules).toEqual([{ userAgent: "*", disallow: "/" }]);
  });
  it("X-Robots-Tag noindex is sent ONLY on the private set (while indexing is on), never on a public page", async () => {
    const rules = (await nextConfig.headers!()) as HeaderRule[];
    for (const r of rules.filter((x) => x.headers.some((h) => h.key === "X-Robots-Tag" && x.source !== "/:path*"))) {
      expect(PRIVATE_ROUTE_SOURCES).toContain(r.source);
    }
    for (const p of PUBLIC_PATHS) expect(PRIVATE_ROUTE_SOURCES.some((src) => isPrivatePath(src.replace("/:path*", "")) && p === src.replace("/:path*", ""))).toBe(false);
  });
  it("with SITE_INDEXING=on no X-Robots-Tag rule matches any public path; with it unset a site-wide /:path* rule does", async () => {
    const matches = (source: string, path: string) => {
      if (source === "/:path*") return true;
      const base = source.replace("/:path*", "");
      return path === base || path.startsWith(base + "/");
    };
    const saved = process.env.SITE_INDEXING;
    try {
      process.env.SITE_INDEXING = "on";
      const on = (await nextConfig.headers!()) as HeaderRule[];
      const tagged = on.filter((x) => x.headers.some((h) => h.key === "X-Robots-Tag"));
      expect(tagged.length).toBeGreaterThan(0);
      for (const p of PUBLIC_PATHS) expect(tagged.filter((r) => matches(r.source, p)).map((r) => r.source), `public path ${p}`).toEqual([]);
      delete process.env.SITE_INDEXING;
      const off = (await nextConfig.headers!()) as HeaderRule[];
      expect(off.some((r) => r.source === "/:path*" && r.headers.some((h) => h.key === "X-Robots-Tag" && /noindex/.test(h.value)))).toBe(true);
    } finally {
      if (saved === undefined) delete process.env.SITE_INDEXING; else process.env.SITE_INDEXING = saved;
    }
  });
  it("each public page has its own title, description and canonical URL (and /learn is not noindex in its layout)", () => {
    const files: Record<string, string> = { "/pricing": "src/app/(marketing)/pricing/page.tsx", "/faq": "src/app/(marketing)/faq/page.tsx", "/about": "src/app/(marketing)/about/page.tsx",
      "/privacy": "src/app/(marketing)/privacy/page.tsx", "/terms": "src/app/(marketing)/terms/page.tsx", "/refunds": "src/app/(marketing)/refunds/page.tsx", "/learn": "src/app/learn/layout.tsx" };
    const titles = new Set<string>();
    for (const [path, f] of Object.entries(files)) {
      const src = readFileSync(f, "utf8");
      expect(src, `${path} sets its own canonical`).toContain(`pageSeo("${path}"`);
      expect(src, `${path} must not be noindex by itself (the root switch decides)`).not.toMatch(/robots:\s*\{/);
      const t = src.match(/pageSeo\("[^"]+", "([^"]+)"/)?.[1] ?? ""; expect(t.length).toBeGreaterThan(3);
      expect(titles.has(t), `duplicate title ${t}`).toBe(false); titles.add(t);
    }
  });
  it("pageSeo gives every public page the share card (a page-level openGraph replaces the root one, so it must name the image)", () => {
    const s = pageSeo("/pricing", "Pricing", "d");
    expect(s.openGraph.images[0].url).toBe("/opengraph-image");
    expect(s.twitter.images).toEqual(["/opengraph-image"]);
  });
  it("every private area sets meta noindex in its own layout, whatever SITE_INDEXING says (tester, voice lab, parent, feedback, sign-in, admin)", () => {
    for (const f of ["tester", "voice-lab", "parent", "feedback", "sign-in", "admin"]) {
      expect(readFileSync(`src/app/${f}/layout.tsx`, "utf8"), f).toMatch(/robots:\s*\{\s*index:\s*false/);
    }
  });
  it("next.config sends X-Robots-Tag noindex on every private prefix", async () => {
    const rules = (await nextConfig.headers!()) as HeaderRule[];
    expect(PRIVATE_ROUTE_SOURCES.map((s) => s.replace("/:path*", ""))).toEqual([...PRIVATE_PREFIXES]);
    for (const src of PRIVATE_ROUTE_SOURCES) {
      const rule = rules.find((x) => x.source === src);
      expect(rule?.headers.find((h) => h.key === "X-Robots-Tag")?.value).toMatch(/noindex/);
    }
  });
});

describe("site URL", () => {
  it("falls back for missing, invalid or plain-http values", () => {
    expect(normaliseSiteUrl(undefined)).toBe("https://gleeful-six.vercel.app");
    expect(normaliseSiteUrl("not a url")).toBe("https://gleeful-six.vercel.app");
    expect(normaliseSiteUrl("http://evil.example")).toBe("https://gleeful-six.vercel.app");
    expect(normaliseSiteUrl("https://gleeful.ai/some/path?x=1")).toBe("https://gleeful.ai");
  });
});

describe("JSON-LD", () => {
  it("describes an EducationalApplication and an Organization", () => {
    const g = jsonLd(SITE)["@graph"] as Record<string, unknown>[];
    expect(g.find((n) => n["@type"] === "Organization")).toBeTruthy();
    expect(g.find((n) => n["@type"] === "SoftwareApplication")?.applicationCategory).toBe("EducationalApplication");
  });
  it("makes no claims we cannot back (no ratings, offers or free claim)", () => {
    const s = JSON.stringify(jsonLd(SITE));
    for (const k of ["aggregateRating", "review", "offers", "isAccessibleForFree"]) expect(s).not.toContain(k);
  });
  it("cannot break out of its script tag", () => {
    const out = serialiseJsonLd({ x: "</script><script>alert(1)</script>&" });
    expect(out).not.toMatch(/[<>&]/);
    expect(JSON.parse(out).x).toBe("</script><script>alert(1)</script>&");
  });
});

describe("llms.txt", () => {
  const txt = readFileSync("public/llms.txt", "utf8");
  it("states the honest status and the planned prices", () => {
    expect(txt).not.toMatch(/early test version|early access/i); // launch wording (Kiko, 12 Dec 2026)
    expect(txt).toMatch(/scripted, not live AI/);
    expect(txt).toMatch(/US\$29/);
    expect(txt).toMatch(/US\$79/);
    expect(txt).toMatch(/7-day free trial/);
  });
  it("tells crawlers the private routes are off limits, and lists the public pages", () => {
    // /admin is deliberately NOT named in the public llms.txt (no hint it exists); it is still in robots.txt and noindex.
    for (const p of PRIVATE_PREFIXES.filter((x) => x !== "/admin")) expect(txt).toContain(p);
    expect(txt).not.toContain("/admin");
    for (const p of PUBLIC_PATHS) expect(txt).toContain(`(${p})`);
  });
});

describe("page titles do not overclaim (the public demo is scripted)", () => {
  it("no title or description says the tutor is 'live' without saying it is private testing", async () => {
    const { SITE_TITLE, SITE_DESCRIPTION } = await import("@/lib/seo/site");
    const layout = readFileSync(new URL("../src/app/(marketing)/layout.tsx", import.meta.url), "utf8");
    for (const text of [SITE_TITLE, layout.match(/title: \{ absolute: "([^"]+)"/)?.[1] ?? ""]) {
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toMatch(/\blive\b/i);
      expect(text).not.toMatch(/early access/i); // launch wording (Kiko, 12 Dec 2026)
    }
    expect(SITE_DESCRIPTION).toMatch(/scripted/i);
    expect(layout).toMatch(/scripted/i);
  });
});

describe("/about is public (founder, 4 Dec 2026: all public pages indexable; the long copy lives here, not on the landing page)", () => {
  it("is in the sitemap and not private", () => {
    expect(isPrivatePath("/about")).toBe(false);
    expect(PUBLIC_PATHS).toContain("/about");
    expect(sitemapEntries(SITE).map((e) => e.url)).toContain(`${SITE}/about`);
    expect(PRIVATE_ROUTE_SOURCES).not.toContain("/about/:path*");
  });
  it("the landing page no longer carries the long sections, and links to /about", () => {
    const land = readFileSync("src/components/landing/Landing.tsx", "utf8");
    expect(land).not.toMatch(/Ask\. Watch\. Explore|Answerable to parents|Honest status|Philippines/);
    expect(land + readFileSync("src/components/landing/SiteHeader.tsx", "utf8")).toMatch(/href="\/about"/); // the menu lives in the shared SiteHeader the landing renders
  });
  it("the about copy makes no live-voice, lip-sync, latency or Philippines claims", () => {
    const copy = readFileSync("src/components/landing/aboutCopy.ts", "utf8");
    expect(copy).not.toMatch(/lip.?sync|live voice|latency|milliseconds|Philippine|remembers|memory/i);
  });
});
