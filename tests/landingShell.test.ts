import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import Landing from "@/components/landing/Landing";
import { audienceOf, SCENES, TRIAL_LINE } from "@/components/landing/scenes";
import { ICON_NAMES } from "@/components/landing/icons";
import { PLANS, TRIAL_DAYS } from "@/lib/billing/plans";

/**
 * Landing step 1 (docs/LANDING_DIRECTION.md section 7): the no-JavaScript shell, the pill nav, the honest trial line.
 * The browser checks (looks, tap sizes, reduced motion) are in scripts/landing-smoke.mjs and scripts/landing-shots.mjs.
 */
const grown = renderToStaticMarkup(createElement(Landing));
const kids = renderToStaticMarkup(createElement(Landing, { aud: "kids" }));
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("six scenes, server-rendered (works with no JavaScript, what crawlers read)", () => {
  it("one h1 (the classroom, scene 1) and an h2 for each of scenes 2-6", () => {
    expect(grown.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(SCENES.map((s) => s.id)).toEqual(["egypt", "rome", "pacific", "space", "evening"]);
    for (const s of SCENES) {
      expect(grown).toContain(`data-testid="scene-${s.id}"`);
      expect(grown).toMatch(new RegExp(`<h2 id="sc-${s.id}"[^>]*>${s.h2.grownups.replace(/[.?]/g, "\\$&")}</h2>`));
    }
    expect(grown.match(/<h2[\s>]/g)).toHaveLength(SCENES.length);
  });
  it("every poster has alt text and says it is pretend (or a simulation); scenes with no 3D files say Preview", () => {
    for (const s of SCENES) expect(grown).toContain(`aria-label="${s.alt}"`);
    expect(grown.match(/A pretend picture to help us imagine, not the real thing\./g)).toHaveLength(SCENES.filter((s) => !s.sim).length);
    expect(grown.match(/A simulation to help us imagine, not the real thing\./g)).toHaveLength(SCENES.filter((s) => s.sim).length);
    expect(grown.match(/data-testid="scene-preview"/g)).toHaveLength(SCENES.filter((s) => s.preview).length);
    expect(SCENES.find((s) => s.id === "pacific")?.place).toMatch(/Pacific/);
  });
  it("the copy keeps to the rules (no 'anything', no 'real <place>', no outcome or speed claims)", () => {
    const all = SCENES.flatMap((s) => [s.h2.grownups, s.h2.kids, s.line.grownups, s.line.kids, s.place, s.alt]).join(" ");
    expect(all).not.toMatch(/\banything\b|\breal (Egypt|Rome|Mars|place)|guarantee|faster|smarter|grades? up|live voice|lip.?sync/i);
  });
  it("the classroom still is a poster of our own, not a blank box, before the 3D stage is ready", () => {
    expect(grown).toMatch(/class="lp-class-still"><svg class="lp-class-poster" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet"/);
    expect(grown).toMatch(/<noscript>[\s\S]*Asking needs JavaScript[\s\S]*<\/noscript>/);
  });
});

describe("pill nav", () => {
  it("Kids | Grown-ups are real links (no JavaScript needed); Grown-ups is the default", () => {
    expect(grown).toMatch(/<a href="\/\?for=kids" data-testid="nav-kids">Kids<\/a>/);
    expect(grown).toMatch(/<a href="\/" aria-current="true" data-testid="nav-grownups">Grown-ups<\/a>/);
    expect(kids).toMatch(/<a href="\/\?for=kids" aria-current="true" data-testid="nav-kids">Kids<\/a>/);
  });
  it("only the words change between the two", () => {
    expect(kids).toContain(SCENES[0].line.kids);
    expect(grown).toContain(SCENES[0].line.grownups);
    const secs = (h: string) => (h.match(/<section class="lp-sc [^"]*"[^>]*data-testid="scene-[a-z]+"/g) ?? []).join("|");
    expect(secs(kids)).toBe(secs(grown));
    expect(secs(grown).split("|")).toHaveLength(5);
  });
  it("Sound is visible but says it is not built yet (never a toggle that does nothing silently)", () => {
    expect(grown).toMatch(/<button type="button" class="lp-pill-btn lp-sound" aria-disabled="true" aria-label="Sound: coming soon"/);
    expect(grown).not.toMatch(/aria-pressed[^>]*lp-sound|lp-sound[^>]*aria-pressed/);
  });
  it("Pricing, About, FAQ and Sign in are in the menu (a <details>, no JavaScript) and the footer", () => {
    const menu = grown.match(/<details class="lp-menu">[\s\S]*?<\/details>/)?.[0] ?? "";
    for (const h of ["/pricing", "/about", "/faq", "/sign-in"]) expect(menu).toContain(`href="${h}"`);
  });
  it("hostile or repeated ?for= values fall back to the grown-ups' words", () => {
    for (const v of [undefined, "", "KIDS", ["kids", "kids"], "kids ", "__proto__", { toString: () => "kids" }]) expect(audienceOf(v)).toBe("grownups");
    expect(audienceOf("kids")).toBe("kids");
  });
});

describe("money copy (founder, 4 Dec 2026): card required, said plainly, beside the trial button", () => {
  const pricing = JSON.parse(fs.readFileSync("config/pricing.json", "utf8")) as { plans: { name: string; price: number }[] };
  it("price and trial length come from the billing rules, which equal config/pricing.json", () => {
    expect(PLANS.solo.priceUsd).toBe(pricing.plans.find((p) => p.name === "Solo")?.price);
    expect(PLANS.family.priceUsd).toBe(pricing.plans.find((p) => p.name === "Family")?.price);
    expect(TRIAL_LINE).toBe(`${TRIAL_DAYS} days free, then from US$${PLANS.solo.priceUsd} a month. Card required, cancel anytime.`);
  });
  it("grown-ups: the trial button, the card-required line and the payments-off line sit in one box", () => {
    const box = grown.match(/<div class="lp-trial" data-testid="trial-box">[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(box).toContain('href="/sign-in" data-testid="scene-trial">Start 7-day free trial</a>');
    expect(text(box)).toContain(TRIAL_LINE);
    expect(text(box)).toMatch(/Payments are not switched on yet, so nothing is charged today\./);
    expect(text(grown)).toMatch(/3 free tries when the live tutor is on, no card needed\./);
  });
  it("kids, server-rendered first paint only: no price, card, trial or charge words (the menu link to /pricing stays; the hero paywall for kids is checked by smoke:landing)", () => {
    expect(text(kids)).not.toMatch(/US\$|\bcard\b|trial|charged|price/i);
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
