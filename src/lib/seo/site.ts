/**
 * Discoverability policy for search engines and AI crawlers.
 *
 * Founder decision (Kiko, 4 Dec 2026): "all should be indexable". Every PUBLIC page may be indexed and is in the sitemap:
 * /, /pricing, /faq, /about, /privacy, /terms, /refunds and /learn (the public demo lesson: no account, no personal data, nothing
 * sensitive in its URL). Everything private or technical (/admin, /api, /auth, /feedback, /parent, /sign-in, /tester, /voice-lab) is
 * disallowed in robots.txt AND sent with `X-Robots-Tag: noindex` (next.config.mjs), because robots.txt alone is a request, not a
 * control. No child data or session id ever appears in a URL.
 *
 * Indexing is OFF unless the env `SITE_INDEXING=on` is set AT BUILD TIME (robots, meta robots and headers are baked into the build:
 * setting it only at runtime on Vercel gives a header/meta mismatch, so set it in the Vercel env BEFORE the production build or
 * redeploy; docs/BILLING_GO_LIVE.md). While off, robots.txt disallows everything and every page is noindex.
 */
export const SITE_URL = normaliseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export function normaliseSiteUrl(raw: string | undefined): string {
  const fallback = "https://gleeful-six.vercel.app";
  if (!raw) return fallback;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return fallback;
    return u.origin;
  } catch {
    return fallback;
  }
}

export function indexingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.SITE_INDEXING === "on";
}

/** Paths that may appear in the sitemap and be indexed (when indexing is on). */
export const PUBLIC_PATHS: readonly string[] = ["/", "/pricing", "/faq", "/about", "/privacy", "/terms", "/refunds", "/learn"];

/** Never indexed, always disallowed. Keep in sync with next.config.mjs (tested). */
export const PRIVATE_PREFIXES: readonly string[] = ["/admin", "/api", "/auth", "/feedback", "/parent", "/sign-in", "/start", "/tester", "/voice-lab"];

export function isPrivatePath(pathname: string): boolean {
  const p = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  return PRIVATE_PREFIXES.some((pre) => p === pre || p.startsWith(pre + "/"));
}

/** Crawlers we explicitly welcome on public pages (search and AI answer engines). */
export const WELCOMED_BOTS: readonly string[] = [
  "Googlebot",
  "Bingbot",
  "GPTBot",
  "OAI-SearchBot",
  "ClaudeBot",
  "PerplexityBot",
  "Google-Extended",
];

export type RobotsRule = { userAgent: string | string[]; allow?: string | string[]; disallow?: string | string[] };
export type RobotsConfig = { rules: RobotsRule[]; sitemap?: string; host?: string };

export function robotsConfig(indexing: boolean, siteUrl: string = SITE_URL): RobotsConfig {
  if (!indexing) return { rules: [{ userAgent: "*", disallow: "/" }] };
  const disallow = PRIVATE_PREFIXES.flatMap((p) => [p, p + "/"]);
  return {
    rules: [
      { userAgent: [...WELCOMED_BOTS], allow: [...PUBLIC_PATHS, "/llms.txt"], disallow },
      { userAgent: "*", allow: [...PUBLIC_PATHS, "/llms.txt"], disallow },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}

export function sitemapEntries(siteUrl: string = SITE_URL, now: Date = new Date()) {
  return PUBLIC_PATHS.filter((p) => !isPrivatePath(p)).map((p) => ({
    url: `${siteUrl}${p === "/" ? "" : p}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: p === "/" ? 1 : 0.5,
  }));
}

/** The one share card (src/app/opengraph-image.tsx). A page that sets its own openGraph loses the root card unless it names it again. */
const SHARE_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "Gleeful: a talking tutor for kids in interactive 3D worlds (early test)" };
/**
 * Per-page SEO for a PUBLIC page: its own description, canonical URL and social card (the root layout's defaults are the landing's, and
 * Next replaces `openGraph` wholesale, so the whole object is given here). The page keeps its own `title`.
 */
export function pageSeo(path: string, title: string, description: string) {
  return {
    description,
    alternates: { canonical: path },
    openGraph: { type: "website" as const, siteName: "Gleeful", title, description, url: path, locale: "en_US", images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image" as const, title, description, images: [SHARE_IMAGE.url] },
  };
}

export const SITE_NAME = "Gleeful";
export const SITE_TITLE = "Gleeful: a talking AI tutor for kids, in 3D worlds (early access)";
export const SITE_DESCRIPTION =
  "Gleeful is a talking tutor for kids from kindergarten to grade 12: your child asks, and the tutor takes them into interactive 3D worlds to see the answer. Early access: the demo lesson is scripted, the Ask box is the real AI, and full live lessons are in private testing.";

/** schema.org JSON-LD. Static facts only: no ratings, prices we do not charge yet, or features we have not shipped. */
export function jsonLd(siteUrl: string = SITE_URL) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${siteUrl}/#org`, name: SITE_NAME, url: siteUrl },
      {
        "@type": "SoftwareApplication",
        "@id": `${siteUrl}/#app`,
        name: SITE_NAME,
        url: siteUrl,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web browser",
        description: SITE_DESCRIPTION,
        audience: { "@type": "EducationalAudience", educationalRole: "student", audienceType: "Children from kindergarten to grade 12, with a parent" },
        publisher: { "@id": `${siteUrl}/#org` },
        releaseNotes: "Early access. A scripted demo lesson is public, the Ask box is the real AI, and full live lessons are in private testing.",
      },
    ],
  };
}

/** Serialise for a <script type="application/ld+json"> data block: `<` is escaped so no tag can close early. */
export function serialiseJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
