import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import Landing from "@/components/landing/Landing";
import { TASTE_MAX_TURNS } from "@/lib/taste/protocol";
import { BEATS, TRIAL_CAP, TRIAL_MONEY, TRIAL_MONEY_YEAR, TRIAL_LINE_YEAR, HERO_H1, HERO_LINE, PRETEND_LABEL, SAFETY, SHOWCASE_CAPTION, SHOWCASE, SHOWCASE_H2, SHOWCASE_LINE, TRIAL_LINE } from "@/components/landing/scenes";
import { FAQ, faqItems } from "@/components/landing/content";
import { beatAt } from "@/components/landing/StageNav";
import { ICON_NAMES } from "@/components/landing/icons";
import { PLANS, TOPUP_PACKS, TRIAL_DAYS, TRIAL_MINUTES } from "@/lib/billing/plans";

/**
 * The landing as ONE stage with five beats (stage E added Fair Share Market) (founder, 4 Dec 2026): the no-JavaScript shell, the top bar, the honest money lines.
 * The browser checks (looks, tap sizes, reduced motion) are in scripts/landing-smoke.mjs and scripts/landing-shots.mjs.
 */
const grown = renderToStaticMarkup(createElement(Landing));
/** Inline spans (the big price numerals) carry no word break, so drop them before the tag-to-space pass. */
const flat = (html: string) => html.replace(/<\/?span[^>]*>/g, "");
const text = (html: string) => flat(html).replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("one stage, five beats, server-rendered (works with no JavaScript, what crawlers read)", () => {
  it("one h1 (what is this?), then one h2 per beat in order (the past, math, safety, cost), then the FAQ after the stage", () => {
    expect(grown.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(grown).toContain(`<h1 id="class-h" class="lp-bt lp-class-h" aria-label="${HERO_H1}"`); // BounceText: the heading carries the plain text, the letters are aria-hidden
    expect(grown).toContain(HERO_LINE);
    const h2 = [...grown.matchAll(/<h2 id="([a-z-]+)"/g)].map((m) => m[1]);
    expect(h2).toEqual(["b-past", "b-math", "b-safe", "b-cost", "q-faq"]);
  });
  it("the beats are real sections in page order, each labelled by its heading, inside ONE stage wrapper (one stage, not stacked blocks)", () => {
    const stage = grown.match(/<div class="lp-stagewrap" data-stage="[^"]*" data-beat="1" data-testid="stage">[\s\S]*<\/main>/)?.[0] ?? "";
    const ids = [...stage.matchAll(/<section id="(beat-[a-z]+)" data-beat-n="(\d)"/g)].map((m) => `${m[2]}:${m[1]}`);
    expect(ids).toEqual(BEATS.map((b) => `${b.n}:${b.id}`));
    expect(stage).toContain('aria-labelledby="class-h"');
    for (const h of ["b-past", "b-math", "b-safe", "b-cost"]) expect(stage).toContain(`aria-labelledby="${h}"`);
    // the FAQ comes after the stage, not as a fifth beat
    expect(grown.indexOf('id="faq"')).toBeGreaterThan(grown.indexOf('id="beat-cost"'));
    expect(grown).not.toMatch(/data-testid="q-(show|safe|cost)"|class="lp-q /);
  });
  it("the step dots: five in-page links to the beats, the first marked current, no counter text and no bottom bar", () => {
    const nav = grown.match(/<nav class="lp-stepper" aria-label="Steps on this page">[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect([...nav.matchAll(/href="#(beat-[a-z]+)"/g)].map((m) => m[1])).toEqual(BEATS.map((b) => b.id));
    expect(nav.match(/aria-current="step"/g)).toHaveLength(1);
    expect(nav).toMatch(/href="#beat-hello"[^>]*aria-current="step"/);
    expect([...nav.matchAll(/<span class="lp-step-t">([^<]+)<\/span>/g)].map((m) => m[1])).toEqual(BEATS.map((b) => b.pill)); // the label is real text (the accessible name), shown only on hover and focus
    expect(grown).not.toMatch(/stage-counter|lp-count2|01 \/ 04/); // founder 4 Dec 20:12: no counter, no bar
    expect(BEATS).toHaveLength(5);
    expect(grown).not.toMatch(/Sound (on|off)/i); // the speaker button is the word Sound plus an icon and aria-pressed: the state is never a changing label
  });
  it("the past: one example that works today (Egypt), its picture says it is pretend and has alt text; nothing says coming soon", () => {
    expect(SHOWCASE.id).toBe("egypt");
    expect(grown).toContain(`aria-label="${SHOWCASE.alt}"`);
    expect(text(grown)).toContain(`“${SHOWCASE.ask}”`);
    // the label shows twice: under the section's picture and on the stage's full-screen copy of it (aria-hidden)
    expect(grown.match(new RegExp(PRETEND_LABEL.replace(/\./g, "\\."), "g"))).toHaveLength(2);
    expect(text(grown)).not.toMatch(/coming soon|preview only/i);
  });
  it("safety: three points, and none claims more than today (no 'never wrong', no outcome claims, no live voice)", () => {
    expect(SAFETY).toHaveLength(3);
    const all = SAFETY.map((s) => s.title + " " + s.body).join(" ");
    expect(all).toMatch(/can be wrong/);
    // HIGH-1 (reviewer, 4 Dec): the mic path is named, because the browser's own speech service does hear the child.
    expect(SAFETY[0].body).toMatch(/browser's own speech service \(Google, Microsoft or Apple\)/);
    expect(SAFETY[0].body).toMatch(/Typing works instead\./);
    expect(all).not.toMatch(/guarantee|100%|always safe|never wrong|live voice|lip.?sync|COPPA.?(compliant|certified)/i);
    for (const s of SAFETY) expect(text(grown)).toContain(s.body.replace(/'/g, "'"));
    expect(grown).toContain('href="/privacy"');
  });
  it("the copy keeps to the rules (no 'anything', no 'real <place>', no outcome or speed claims)", () => {
    const all = [HERO_H1, HERO_LINE, SHOWCASE_H2, SHOWCASE_LINE, SHOWCASE.ask, SHOWCASE.place, SHOWCASE.alt].join(" ");
    expect(all).not.toMatch(/\banything\b|\breal (Egypt|Rome|Mars|place)|guarantee|faster|smarter|grades? up|live voice|lip.?sync/i);
  });
  it("launch copy: no staging notes anywhere on the page, the FAQ included (founder, 4 Dec 2026)", () => {
    expect(text(grown)).not.toMatch(/not switched on|nothing is charged|payments (are )?(off|not)|at launch|coming soon/i);
    expect(FAQ.map((f) => f.a).join(" ")).not.toMatch(/not switched on|nothing is charged|at launch/i);
  });
  it("the classroom still is a poster of our own, not a blank box, before the 3D stage is ready", () => {
    expect(grown).toMatch(/class="lp-class-still"><svg class="lp-class-poster" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet"/);
    expect(grown).toMatch(/<noscript>[\s\S]*Asking needs JavaScript[\s\S]*<\/noscript>/);
  });
  it("the stage never hijacks scrolling: no wheel/touch listeners, no preventDefault on scroll, passive scroll listener only", () => {
    const nav = fs.readFileSync("src/components/landing/StageNav.tsx", "utf8");
    expect(nav).not.toMatch(/addEventListener\("(wheel|touchmove|touchstart|keydown)"/);
    expect(nav).toMatch(/addEventListener\("scroll", onScroll, \{ passive: true \}\)/);
    expect(nav).not.toMatch(/scroll-snap|scrollTo\(/);
    const css = fs.readFileSync("src/components/landing/landing.css", "utf8");
    expect(css).not.toMatch(/scroll-snap-type/);
    // reduced motion: StageNav only pins when reduced motion is off
    expect(nav).toMatch(/const on = !rm\?\.matches;/);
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
    expect(TRIAL_LINE).toBe(`${TRIAL_DAYS} days free, with ${TRIAL_CAP}. Then from US$${PLANS.solo.priceUsd} a month. Card required, cancel anytime.`);
  });
  it("cost, nothing extra configured: monthly prices only, no switch, no packs; trial box says Card required, with no staging note", () => {
    for (const p of ["solo", "family"] as const) expect(text(grown)).toContain(`US$${PLANS[p].priceUsd} a month`);
    expect(grown).not.toMatch(/US\$300|US\$850|data-testid="pricing-toggle"|data-testid="pricing-packs"/);
    const box = grown.match(/<div class="lp-trial2" data-testid="trial-box">[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(box).toMatch(/href="\/sign-in" data-testid="scene-trial">Start 7-day free trial <svg/);
    expect(text(box)).toContain(`${TRIAL_DAYS} days free, ${TRIAL_CAP}.`); // the heading states days and cap ...
    expect(text(box)).toContain(TRIAL_MONEY); // ... the note states the money
    expect(text(box)).not.toContain(TRIAL_MONEY_YEAR);
    expect(text(box)).not.toMatch(/not switched on|nothing is charged/i);
    expect(text(grown)).toContain(`Try it first: ask Leo or Mia ${TASTE_MAX_TURNS} questions free, right here. No card.`);
  });
  it("cost, annual and packs configured: Monthly by default, both prices in the HTML, annual trial line, packs with the estimate note", () => {
    const all = renderToStaticMarkup(createElement(Landing, { catalog: { soloAnnual: true, familyAnnual: true, topup5: true, topup10: true } }));
    for (const p of ["solo", "family"] as const) {
      expect(text(all)).toContain(`US$${PLANS[p].priceUsd} a month`);
      expect(text(all)).toContain(`US$${PLANS[p].annualUsd} a year`);
    }
    expect(all).toMatch(/<input class="lp-bill-r" type="radio" id="bill-m"[^>]*checked=""[^>]*value="monthly"/);
    expect(all).not.toMatch(/<input[^>]*value="annual"[^>]*checked/);
    expect(text(all)).toContain(TRIAL_MONEY_YEAR);
    expect(TRIAL_LINE_YEAR).toBe(`${TRIAL_DAYS} days free, with ${TRIAL_CAP}. Then from US$${PLANS.solo.annualUsd} a year. Card required, cancel anytime.`);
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

describe("beat picking (StageNav.beatAt): the centre line decides, with hysteresis", () => {
  const H = 800;
  it("picks the last beat whose top has passed the middle of the screen", () => {
    expect(beatAt([0, 800, 1600, 2400], H, 1)).toBe(1);
    expect(beatAt([-900, -100, 700, 1500], H, 1)).toBe(2);
    expect(beatAt([-3000, -2200, -1400, -100], H, 3)).toBe(4);
  });
  it("does not flicker when a beat edge parks near the middle", () => {
    expect(beatAt([-400, 390, 1200, 2000], H, 1)).toBe(1); // 10px past the line: not yet
    expect(beatAt([-400, 340, 1200, 2000], H, 1)).toBe(2); // clearly past
    expect(beatAt([-400, 410, 1200, 2000], H, 2)).toBe(2); // 10px back: stays
    expect(beatAt([-400, 460, 1200, 2000], H, 2)).toBe(1); // clearly back
  });
  it("a jump over several beats (a step link) lands on the right one", () => {
    expect(beatAt([-2600, -1800, -1000, 0], H, 1)).toBe(4);
  });
});

describe("FAQ (founder, 4 Dec 2026): parent questions, confident answers, numbers from the billing rules, no staging words", () => {
  const all = faqItems({ topup5: true, topup10: true });
  const none = faqItems({ topup5: false, topup10: false });
  const body = (f: readonly { q: string; a: string }[]) => f.map((x) => `${x.q} ${x.a}`).join(" ");
  it("hours, children, trial days and pack prices equal src/lib/billing/plans.ts", () => {
    const t = body(all);
    expect(t).toContain(`Solo is up to ${PLANS.solo.monthlyMinutes / 60} hours a month for one child`);
    expect(t).toContain(`up to ${PLANS.family.monthlyMinutes / 60} hours a month for up to ${PLANS.family.maxChildren} children`);
    expect(t).toContain(`${TRIAL_DAYS} days free with a card, and the trial includes ${TRIAL_CAP}. You're charged on day ${TRIAL_DAYS + 1}`);
    for (const p of Object.values(TOPUP_PACKS)) expect(t).toContain(`${p.minutes / 60} hours for US$${p.priceUsd}`);
  });
  it("hour packs are offered only when they can be bought (the catalog)", () => {
    expect(body(none)).not.toMatch(/US\$\d+|Running low/);
  });
  it("no staging, apology or meta lines; the honest ones stay (it can be wrong, no recordings, the homework answer is not handed over)", () => {
    const t = body(all);
    expect(t).not.toMatch(/charged today|today's demo|at launch|coming soon|switched (on|off)|early access|for now|scripted|page says so|instead of faking/i);
    expect(t).toMatch(/It can: it's an AI\./);
    expect(t).toMatch(/We never record your child's voice/);
    expect(t).toMatch(/browser's own speech service \(Google, Microsoft or Apple\)[^.]*typing works instead/); // mic on = a third party turns speech into text
    expect(t).not.toMatch(/No ads, ever|hands theirs back/); // not what the prompts do / promise; see families-not-advertisers line
    expect(t).toContain("paid for by families, not advertisers");
    expect(t).toContain("After a second miss, it walks through the problem and asks your child to redo a similar one"); // prompt.ts PROBLEM_RULES
    expect(t).toMatch(/one step or hint at a time/);
    expect(all.find((f) => /privacy|keep/.test(f.q))?.link?.href).toBe("/privacy");
    expect(all.find((f) => /cancel/.test(f.q))?.link?.href).toBe("/refunds");
  });
  it("the homework answer claim is backed by the lesson prompt (PROBLEM_RULES is in the system prompt)", () => {
    const prompt = fs.readFileSync("src/lib/brain/server/prompt.ts", "utf8");
    expect(prompt).toMatch(/do NOT state the final answer in your first reply/);
    expect(prompt).toMatch(/const parts = \[SAFETY_RULES, PROBLEM_RULES/);
  });
});

describe("the trial cap is disclosed everywhere the trial is (reviewer B1, 4 Dec 2026): hours come from TRIAL_MINUTES, never typed", () => {
  const hours = TRIAL_MINUTES / 60;
  it("TRIAL_CAP is built from the constant the server enforces", () => {
    expect(Number.isInteger(hours)).toBe(true); // if this ever fails, TRIAL_CAP falls back to minutes: update the llms.txt line too
    expect(TRIAL_CAP).toBe(`up to ${hours} hours of tutoring`);
  });
  it("the landing trial box (heading and both lines), the paywall and the FAQ answer all say it", () => {
    const box = grown.match(/<div class="lp-trial2" data-testid="trial-box">[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(text(box)).toContain(`Start with ${TRIAL_DAYS} days free, ${TRIAL_CAP}.`);
    expect(TRIAL_LINE).toContain(TRIAL_CAP);
    expect(TRIAL_LINE_YEAR).toContain(TRIAL_CAP);
    expect(faqItems().map((f) => f.a).join(" ").match(new RegExp(`${TRIAL_DAYS} days free with a card, and the trial includes ${TRIAL_CAP}`))).not.toBeNull();
  });
  it("/refunds, /terms and /pricing import TRIAL_CAP; llms.txt states the same number of hours", () => {
    for (const d of ["refunds", "terms"]) expect(fs.readFileSync(`src/app/(marketing)/${d}/page.tsx`, "utf8")).toMatch(/\{TRIAL_CAP\}/);
    expect(fs.readFileSync("public/llms.txt", "utf8")).toContain(`${TRIAL_DAYS}-day free trial with a card, which includes ${TRIAL_CAP}`);
    expect(fs.readFileSync("src/app/(marketing)/pricing/page.tsx", "utf8")).toMatch(/PlanPicker/); // the pricing page renders the same trial box
  });
  it("no public page types the trial as days with no cap: every '7-day' or 'days free' source line sits next to the cap or is metadata", () => {
    const srcs = ["src/components/landing/PlanPicker.tsx", "src/components/landing/scenes.ts", "src/components/landing/content.ts"];
    for (const f of srcs) {
      for (const line of fs.readFileSync(f, "utf8").split("\n")) {
        if (/days free/.test(line) && !/^\s*(\/\*|\*|\/\/)/.test(line)) expect(line, `${f}: ${line.trim()}`).toMatch(/TRIAL_CAP|\$\{TRIAL_DAYS\} days free, with/);
      }
    }
  });
});

describe("showcase picture claims (reviewer S1, 4 Dec 2026): only what the product renders", () => {
  it("copy says simple cards for the place, date or flag; the Egypt scene is captioned as an illustration of the idea", () => {
    expect(HERO_LINE).toContain("simple cards for the place, date or flag");
    expect(SHOWCASE_LINE).toContain("a simple card for the place, date or flag");
    expect(text(grown)).toContain(`${SHOWCASE_CAPTION} ${PRETEND_LABEL}`);
    expect(text(grown)).not.toMatch(/pretend pictures\b|with a picture of the place|pictures of the place/i);
  });
});

describe("SVG ids are unique on the page (a duplicate id inside a hidden copy blanked the plans backdrop with reduced motion)", () => {
  it("every id= in the landing HTML appears once", () => {
    const ids = [...grown.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(dup).toEqual([]);
  });
});

describe("launch copy on every public page source (founder, 4 Dec 2026): no staging words", () => {
  // Every string a visitor can reach in one click from a public button: the pages, the copy files, and the sign-in page and its messages (reviewer B2, 4 Dec 2026).
  const files = ["pricing", "privacy", "refunds", "terms", "faq", "about"].map((d) => `src/app/(marketing)/${d}/page.tsx`)
    .concat(["public/llms.txt", "src/components/landing/aboutCopy.ts", "src/components/landing/tasteCopy.ts", // scenes.ts and content.ts are checked as rendered text above (their comments name the banned words)
     
      "src/app/sign-in/page.tsx", "src/app/sign-in/SignInForm.tsx", "src/lib/auth/signin.ts"]);
  it.each(files)("%s has no 'switched on', 'nothing is charged', 'at launch' or 'coming soon'", (f) => {
    expect(fs.readFileSync(f, "utf8")).not.toMatch(/switched on|nothing is charged|at launch|coming soon/i);
  });
  it.each(["src/app/sign-in/page.tsx", "src/app/sign-in/SignInForm.tsx", "src/lib/auth/signin.ts"])("%s says nothing about versions or what is switched on (a click-time fallback is neutral)", (f) => {
    expect(fs.readFileSync(f, "utf8")).not.toMatch(/in this version|not (yet )?(available|built|ready)|isn't (connected|available) yet/i);
  });
  it("the pricing page does not promise yearly plans (an annual product may not be configured)", () => {
    expect(fs.readFileSync("src/app/(marketing)/pricing/page.tsx", "utf8")).not.toMatch(/monthly or yearly/);
  });
});
