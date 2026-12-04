import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import Landing from "@/components/landing/Landing";
import { TASTE_MAX_TURNS } from "@/lib/taste/protocol";
import { TRIAL_LINE_YEAR, HERO_H1, HERO_LINE, PRETEND_LABEL, SAFETY, SHOWCASE, SHOWCASE_H2, SHOWCASE_LINE, TRIAL_LINE } from "@/components/landing/scenes";
import { ICON_NAMES } from "@/components/landing/icons";
import { PLANS, TRIAL_DAYS } from "@/lib/billing/plans";

/**
 * The landing as a parent's six questions (founder, 4 Dec 2026): the no-JavaScript shell, the top bar, the honest money lines.
 * The browser checks (looks, tap sizes, reduced motion) are in scripts/landing-smoke.mjs and scripts/landing-shots.mjs.
 */
const grown = renderToStaticMarkup(createElement(Landing));
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("the parent's six questions, server-rendered (works with no JavaScript, what crawlers read)", () => {
  it("one h1 (what is this?), then one h2 per question in order: what it does, safety, cost, questions", () => {
    expect(grown.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(grown).toContain(`>${HERO_H1}</h1>`);
    expect(grown).toContain(HERO_LINE);
    const h2 = [...grown.matchAll(/<h2 id="(q-[a-z]+)"/g)].map((m) => m[1]);
    expect(h2).toEqual(["q-show", "q-safe", "q-cost", "q-faq"]);
  });
  it("showcase: Egypt works today, Rome and the Pacific say Coming soon; every picture says it is pretend and has alt text", () => {
    expect(SHOWCASE.map((s) => [s.id, s.soon])).toEqual([["egypt", false], ["rome", true], ["pacific", true]]);
    for (const s of SHOWCASE) expect(grown).toContain(`aria-label="${s.alt}"`);
    expect(grown.match(/data-testid="show-soon"/g)).toHaveLength(2);
    expect(grown.match(new RegExp(PRETEND_LABEL.replace(/\./g, "\\."), "g"))).toHaveLength(SHOWCASE.length);
  });
  it("safety: three points, and none claims more than today (no 'never wrong', no outcome claims, no live voice)", () => {
    expect(SAFETY).toHaveLength(3);
    const all = SAFETY.map((s) => s.title + " " + s.body).join(" ");
    expect(all).toMatch(/can be wrong/);
    // HIGH-1 (reviewer, 4 Dec): the mic path is named, because the browser's own speech service does hear the child.
    expect(SAFETY[0].body).toMatch(/browser's own speech service \(Google, Microsoft or Apple\)/);
    expect(SAFETY[0].body).toMatch(/Typing works instead\./);
    expect(all).not.toMatch(/guarantee|100%|always safe|never wrong|live voice|lip.?sync|COPPA.?(compliant|certified)/i);
    expect(grown).toContain('href="/privacy"');
  });
  it("the copy keeps to the rules (no 'anything', no 'real <place>', no outcome or speed claims)", () => {
    const all = [HERO_H1, HERO_LINE, SHOWCASE_H2, SHOWCASE_LINE, ...SHOWCASE.flatMap((s) => [s.ask, s.place, s.alt])].join(" ");
    expect(all).not.toMatch(/\banything\b|\breal (Egypt|Rome|Mars|place)|guarantee|faster|smarter|grades? up|live voice|lip.?sync/i);
  });
  it("the classroom still is a poster of our own, not a blank box, before the 3D stage is ready", () => {
    expect(grown).toMatch(/class="lp-class-still"><svg class="lp-class-poster" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet"/);
    expect(grown).toMatch(/<noscript>[\s\S]*Asking needs JavaScript[\s\S]*<\/noscript>/);
  });
});

describe("top bar (founder, 4 Dec 2026): logo, Try free, Menu; nothing else", () => {
  it("no copy-mode toggle and no sound control until sound exists", () => {
    expect(grown).not.toMatch(/for=kids|data-testid="nav-kids"|data-testid="nav-sound"|lp-pill"|Grown-ups/);
    const top = grown.match(/<header class="lp-top">[\s\S]*?<\/header>/)?.[0] ?? "";
    expect(top).toContain('data-testid="nav-try"');
    expect(top).toContain('<details class="lp-menu">');
  });
  it("Pricing, About, FAQ and Sign in are in the menu (a <details>, no JavaScript) and Pricing, Privacy, Sign in in the footer", () => {
    const menu = grown.match(/<details class="lp-menu">[\s\S]*?<\/details>/)?.[0] ?? "";
    for (const h of ["/pricing", "/about", "/faq", "/sign-in"]) expect(menu).toContain(`href="${h}"`);
    const foot = grown.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? "";
    for (const h of ["/pricing", "/privacy", "/sign-in"]) expect(foot).toContain(`href="${h}"`);
  });
});

describe("money copy (founder, 4 Dec 2026): card required, said plainly, beside the trial button", () => {
  const pricing = JSON.parse(fs.readFileSync("config/pricing.json", "utf8")) as { plans: { name: string; price: number }[] };
  it("price and trial length come from the billing rules, which equal config/pricing.json", () => {
    expect(PLANS.solo.priceUsd).toBe(pricing.plans.find((p) => p.name === "Solo")?.price);
    expect(PLANS.family.priceUsd).toBe(pricing.plans.find((p) => p.name === "Family")?.price);
    expect(TRIAL_LINE).toBe(`${TRIAL_DAYS} days free, then from US$${PLANS.solo.priceUsd} a month. Card required, cancel anytime.`);
  });
  it("cost, nothing extra configured: monthly prices only, no switch, no packs; trial box says Card required and payments are off", () => {
    for (const p of ["solo", "family"] as const) expect(text(grown)).toContain(`US$${PLANS[p].priceUsd} a month`);
    expect(grown).not.toMatch(/US\$300|US\$850|data-testid="pricing-toggle"|data-testid="pricing-packs"/);
    const box = grown.match(/<div class="lp-trial2" data-testid="trial-box">[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(box).toContain('href="/sign-in" data-testid="scene-trial">Start 7-day free trial</a>');
    expect(text(box)).toContain(TRIAL_LINE);
    expect(text(box)).not.toContain(TRIAL_LINE_YEAR);
    expect(text(box)).toMatch(/Payments are not switched on yet, so nothing is charged today\./);
    expect(text(grown)).toContain(`Try it first: ${TASTE_MAX_TURNS} free questions on this page while the live tutor is on, no card needed.`);
  });
  it("cost, annual and packs configured: Monthly by default, both prices in the HTML, annual trial line, packs with the estimate note", () => {
    const all = renderToStaticMarkup(createElement(Landing, { catalog: { soloAnnual: true, familyAnnual: true, topup5: true, topup10: true } }));
    for (const p of ["solo", "family"] as const) {
      expect(text(all)).toContain(`US$${PLANS[p].priceUsd} a month`);
      expect(text(all)).toContain(`US$${PLANS[p].annualUsd} a year`);
    }
    expect(all).toMatch(/<input class="lp-bill-r" type="radio" id="bill-m"[^>]*checked=""[^>]*value="monthly"/);
    expect(all).not.toMatch(/<input[^>]*value="annual"[^>]*checked/);
    expect(text(all)).toContain(TRIAL_LINE_YEAR);
    expect(TRIAL_LINE_YEAR).toBe(`${TRIAL_DAYS} days free, then from US$${PLANS.solo.annualUsd} a year. Card required, cancel anytime.`);
    expect(text(all)).toContain("Paid plans can add About 5 hours · US$25 or About 10 hours · US$40 (best value). Unused extra hours end when that month's hours reset. Hours are estimated from lesson activity.");
  });
  it("the in-hero paywall carries the same card-required line", () => {
    const src = fs.readFileSync("src/components/landing/ClassroomHero.tsx", "utf8");
    expect(src).toMatch(/data-testid="paywall-trial-note"><Icon name="lock" size=\{16\} \/> \{TRIAL_LINE\}/);
    // the noscript note is shown only when scripting is off (with scripting on its contents are raw text)
    const css = fs.readFileSync("src/components/landing/landing.css", "utf8");
    expect(css).not.toMatch(/^\s*\.lp-class-ui noscript \{ display: contents; \}/m);
    expect(css).toMatch(/@media \(scripting: none\) \{ \.lp-class-ui noscript \{ display: contents; \} \}/);
  });
});

describe("type and icons: licensed, pinned, self-hosted", () => {
  it("Fraunces is pinned exactly and imported as the soft build; Atkinson stays the text face", () => {
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    expect(pkg.dependencies["@fontsource-variable/fraunces"]).toMatch(/^\d+\.\d+\.\d+$/);
    const layout = fs.readFileSync("src/app/(marketing)/layout.tsx", "utf8");
    expect(layout).toContain('import "@fontsource-variable/fraunces/soft.css";');
    const css = fs.readFileSync("src/components/landing/landing.css", "utf8");
    expect(css).toMatch(/--display: "Fraunces Variable"/);
    expect(css).toMatch(/--display-axes: "SOFT" 100;/);
    expect(css).not.toMatch(/"WONK"/); // the soft build has no WONK axis
    expect(css).toMatch(/--body: "Atkinson Hyperlegible"/);
  });
  it("licence rows exist for Fraunces, Phosphor and the scene posters; the MIT notice is kept in icons.tsx", () => {
    const lic = fs.readFileSync("ASSET_LICENSES.md", "utf8");
    const ver = JSON.parse(fs.readFileSync("package.json", "utf8")).dependencies["@fontsource-variable/fraunces"];
    expect(lic).toMatch(new RegExp(`Fraunces[^\\n]*@fontsource-variable/fraunces ${ver.replace(/\./g, "\\.")}[^\\n]*SIL Open Font License 1\\.1`));
    expect(lic).toMatch(/Phosphor Icons[^\n]*MIT/);
    expect(lic).toMatch(/Landing scene posters[^\n]*src\/components\/landing\/ScenePosters\.tsx/);
    const icons = fs.readFileSync("src/components/landing/icons.tsx", "utf8");
    expect(icons).toMatch(/MIT License\. Copyright \(c\) 2023 Phosphor Icons\./);
    expect(icons).not.toMatch(/from "@phosphor-icons|https?:\/\/(?!phosphoricons\.com)/);
  });
  it("about a dozen icons, all decorative paths drawn in currentColor", () => {
    expect(ICON_NAMES.length).toBeGreaterThanOrEqual(10);
    expect(ICON_NAMES.length).toBeLessThanOrEqual(14);
    expect(grown).toMatch(/<svg class="lp-icon" viewBox="0 0 256 256"[^>]*aria-hidden="true"/);
    expect(grown).not.toMatch(/lp-icon[^>]*>[^<]*<path[^>]*fill="(?!currentColor)/);
  });
});
