import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import Landing from "@/components/landing/Landing";
import { TRIAL_CAP, TRIAL_MONEY, TRIAL_MONEY_YEAR, TRIAL_LINE_YEAR, HERO_H1, HERO_LINE, SAFETY, SHOWCASE, SHOWCASE_H2, SHOWCASE_LINE, TRIAL_LINE } from "@/components/landing/scenes";
import { FAQ, faqItems } from "@/components/landing/content";
import { beatAt } from "@/components/landing/StageNav";
import { ICON_NAMES } from "@/components/landing/icons";
import PlanPicker from "@/components/landing/PlanPicker";
import { ASK_NOTE, EGYPT_COPY, HERO_COPY, MARKET_COPY, SPACE_COPY, STORY_COPY } from "@/components/landing/trip/copy";
import { TASTE_MAX_TURNS } from "@/lib/taste/protocol";
import { PLANS, TOPUP_PACKS, TRIAL_DAYS, TRIAL_MINUTES } from "@/lib/billing/plans";

/**
 * The landing as ONE stage with five beats (stage E added Fair Share Market) (founder, 4 Dec 2026): the no-JavaScript shell, the top bar, the honest money lines.
 * The browser checks (looks, tap sizes, reduced motion) are in scripts/landing-smoke.mjs and scripts/landing-shots.mjs.
 */
const grown = renderToStaticMarkup(createElement(Landing));
/** Inline spans (the big price numerals) carry no word break, so drop them before the tag-to-space pass. */
const flat = (html: string) => html.replace(/<\/?span[^>]*>/g, "");
const text = (html: string) => flat(html).replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("one continuous field trip, server-rendered (works with no JavaScript, what crawlers read)", () => {
  it("one h1 (what is this?), then one h2 per scene in story order", () => {
    expect(grown.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(grown).toContain(`<h1 id="class-h" class="lp-bt lp-class-h" aria-label="${HERO_H1}"`); // BounceText: the heading carries the plain text, the letters are aria-hidden
    expect(grown).toContain(HERO_COPY.line);
    const h2 = [...grown.matchAll(/<h2 id="([a-z-]+)"/g)].map((m) => m[1]);
    expect(h2).toEqual(["trip-egypt-h", "trip-market-h", "trip-space-h", "trip-story-h", "trip-finale-h"]);
  });
  it("the scenes are real sections inside ONE scroll track and ONE stage (not stacked blocks with their own backgrounds)", () => {
    expect(grown.match(/data-trip-track/g)).toHaveLength(1);
    expect(grown.match(/data-testid="trip-stage"/g)).toHaveLength(1);
    const track = grown.match(/<div class="lp-trip" data-trip-track[\s\S]*<\/main>/)?.[0] ?? "";
    expect([...track.matchAll(/<section class="tr-scene [a-z-]+" id="(trip-[a-z]+)"/g)].map((m) => m[1])).toEqual(["trip-egypt", "trip-market", "trip-space", "trip-story"]);
    expect(track).toContain('aria-labelledby="class-h"');
    expect(grown).not.toMatch(/lp-stagewrap|data-beat-n="[2-9]"|lp-stepper|lp-stage-past|lp-stage-plans|lp-stage-scrim/); // the old stacked beats, their backgrounds and the step dots are gone
  });
  it("pricing and the FAQ are their own pages: neither block is on the landing (founder, 5 Dec 2026)", () => {
    expect(grown).not.toMatch(/id="faq"|id="beat-cost"|id="beat-safe"|data-testid="trial-box"|lp-faq2|US\$\s?\d/);
    const top = grown.match(/<header class="lp-top">[\s\S]*?<\/header>/)?.[0] ?? "";
    expect(top).toMatch(/<a class="lp-top-link" href="\/pricing" data-testid="nav-pricing">Pricing<\/a>/);
    expect(grown).not.toMatch(/Sound (on|off)/i); // the speaker button is the word Sound plus an icon and aria-pressed: the state is never a changing label
  });
  it("Egypt: the question, one step of the answer, a note on the stone; none of the removed captions; nothing says coming soon", () => {
    expect(text(grown)).toContain(EGYPT_COPY.question);
    expect(text(grown)).toContain(EGYPT_COPY.line);
    expect(grown).toMatch(/<button type="button" class="tr-stone" aria-expanded="false" aria-controls="trip-stone-note"/);
    expect(text(grown)).not.toMatch(/An illustration of the idea|Pretend picture|Pretend market|practice scene|follows a script|not the live AI|coming soon|preview only/i);
  });
  it("no em dashes or en dashes anywhere in the landing's words, and no dash rules (founder, 5 Dec 2026)", () => {
    expect(text(grown)).not.toMatch(/[\u2014\u2013]/);
    for (const c of [HERO_COPY, EGYPT_COPY, MARKET_COPY, SPACE_COPY, STORY_COPY]) expect(Object.values(c).join(" ")).not.toMatch(/[\u2014\u2013]|--/);
  });
  it("the safety points (kept in scenes.ts, not shown on the landing since 5 Dec): none claims more than today", () => {
    expect(SAFETY).toHaveLength(3);
    const all = SAFETY.map((s) => s.title + " " + s.body).join(" ");
    expect(all).toMatch(/can be wrong/);
    expect(SAFETY[0].body).toMatch(/browser's own speech service \(Google, Microsoft or Apple\)/);
    expect(SAFETY[0].body).toMatch(/Typing works instead\./);
    expect(all).not.toMatch(/guarantee|100%|always safe|never wrong|live voice|lip.?sync|COPPA.?(compliant|certified)/i);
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
  it("before the 3D stage is ready the page shows a still of that same room (not a blank box, not a different cartoon)", () => {
    expect(grown).toContain('<picture class="lp-class-shot"><source media="(max-aspect-ratio: 9/10)" srcSet="/assets/landing/classroom-m.webp"/><img src="/assets/landing/classroom-d.webp"');
    // the still must be taken away again: the listener for the stage's "ready" signal and the time limit both exist (5 Dec 2026: it once stayed on top of the live room for good)
    const hero = fs.readFileSync("src/components/landing/ClassroomHero.tsx", "utf8");
    expect(hero).toMatch(/addEventListener\("gleeful:stage-ready", up\)/);
    expect(hero).toMatch(/setTimeout\(up, 9000\)/);
    expect(fs.readFileSync("src/components/scene/TeacherActor.tsx", "utf8")).toMatch(/dispatchEvent\(new Event\("gleeful:stage-ready"\)\)/);
    for (const f of ["classroom-d", "classroom-m"]) expect(fs.statSync(`public/assets/landing/${f}.webp`).size).toBeLessThan(120_000);
    expect(grown).toMatch(/<noscript>[\s\S]*Asking needs JavaScript[\s\S]*<\/noscript>/);
  });
  it("the stage never hijacks scrolling: no wheel/touch/key listeners, no preventDefault on scroll, a passive scroll listener only", () => {
    const trip = fs.readFileSync("src/components/landing/trip/FieldTrip.tsx", "utf8");
    expect(trip).not.toMatch(/addEventListener\("(wheel|touchmove|touchstart|keydown)"/);
    expect(trip).toMatch(/addEventListener\("scroll", onScroll, \{ passive: true \}\)/);
    // the page is moved for the visitor only inside the click handler (Scroll to explore, Try free)
    expect(trip.match(/window\.scrollTo\(/g)).toHaveLength(2);
    expect(trip.slice(trip.indexOf("const onClick"), trip.indexOf("setPin();")).match(/window\.scrollTo\(/g)).toHaveLength(2);
    for (const f of ["landing.css", "trip/trip.css"]) expect(fs.readFileSync(`src/components/landing/${f}`, "utf8")).not.toMatch(/scroll-snap-type/);
    // reduced motion: the stage only pins when reduced motion is off
    expect(trip).toMatch(/pinned = !rm\?\.matches;/);
  });
  it("the free tries are the live AI (founder, 5 Dec 2026): each scene has one live button that says what it costs, and the landing never says demo or scripted", () => {
    expect(grown.match(/data-trip-go="ask" data-ask-q="[^"]+" data-ask-who="(leo|mia)"/g)).toHaveLength(4);
    expect(text(grown).match(new RegExp(ASK_NOTE.replace(/\./g, "\\."), "g"))).toHaveLength(4);
    expect(grown).toMatch(/data-testid="trip-ask-egypt">Ask Leo<\/a>/); expect(grown).toMatch(/data-testid="trip-ask-market">Ask Mia<\/a>/);
    // shown only while a question can really be asked (reviewer, 5 Dec): the hero marks the page, the CSS hides the buttons otherwise
    expect(fs.readFileSync("src/components/landing/trip/trip.css", "utf8")).toContain('.lp:not([data-taste="live"]) .tr-ask { display: none; }');
    expect(fs.readFileSync("src/components/landing/ClassroomHero.tsx", "utf8")).toMatch(/setAttribute\("data-taste", phase === "live" && \(over \|\| used >= TASTE_MAX_TURNS\) \? "used" : phase\)/);
    expect(fs.readFileSync("src/components/landing/ClassroomHero.tsx", "utf8")).toMatch(/if \(pendingAsk\.current \|\| busyRef\.current\) return;/); // one question, one try
    // the trip leaves nothing in the shared scene state, and the lesson camera ignores it anyway
    expect(fs.readFileSync("src/components/landing/trip/FieldTrip.tsx", "utf8")).toMatch(/fx\.tripDolly = 0; fx\.landingTextLeft = false; later\.reset\(\);/);
    expect(fs.readFileSync("src/components/scene/CameraRig.tsx", "utf8")).toMatch(/const trip = fx\.startFrame === "landing";[\s\S]*const back = trip && fx\.tripBook\.on;/);
    expect(ASK_NOTE).toBe(`Live AI tutor. Uses 1 of your ${TASTE_MAX_TURNS} free tries.`);
    expect(text(grown)).not.toMatch(/\bdemo\b|scripted|follows a script|preview/i);
    expect(fs.readFileSync("src/components/landing/ClassroomHero.tsx", "utf8")).not.toMatch(/demo lesson|follows a script/);
  });
  it("the scripted examples never call the tutor: the field trip has no fetch, no taste client and no mic", () => {
    for (const f of ["FieldTrip.tsx", "later.ts", "art.tsx", "art2.tsx", "timeline.ts", "layout.ts", "copy.ts"]) {
      expect(fs.readFileSync(`src/components/landing/trip/${f}`, "utf8"), f).not.toMatch(/fetch\(|askTaste|TASTE_ENDPOINT|listenOnce|speakTaste|\/api\//);
    }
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

describe("money copy (founder, 4 Dec 2026): card required, said plainly, beside the trial button (the plan picker, on /pricing since 5 Dec)", () => {
  const grown = renderToStaticMarkup(createElement(PlanPicker, { catalog: { soloAnnual: false, familyAnnual: false, topup5: false, topup10: false } }));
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
  });
  it("cost, annual and packs configured: Monthly by default, both prices in the HTML, annual trial line, packs with the estimate note", () => {
    const all = renderToStaticMarkup(createElement(PlanPicker, { catalog: { soloAnnual: true, familyAnnual: true, topup5: true, topup10: true } }));
    for (const p of ["solo", "family"] as const) {
      expect(text(all)).toContain(`US$${PLANS[p].priceUsd} a month`);
      expect(text(all)).toContain(`US$${PLANS[p].annualUsd} a year`);
    }
    expect(all).toMatch(/<input class="lp-bill-r" type="radio" id="bill-m"[^>]*checked=""[^>]*value="monthly"/);
    expect(all).not.toMatch(/<input[^>]*value="annual"[^>]*checked/);
    expect(text(all)).toContain(TRIAL_MONEY_YEAR);
    expect(TRIAL_LINE_YEAR).toBe(`${TRIAL_DAYS} days free, with ${TRIAL_CAP}. Then from US$${PLANS.solo.annualUsd} a year. Card required, cancel anytime.`);
    // Packs are buttons straight to checkout (Kiko, 12 Dec 2026), with the estimate note beside them.
    // Extra hours are for paid plans (Kiko, 12 Dec 2026): the server HTML shows the plain line, no buy buttons (they appear only after
    // /api/billing/usage says this family can buy; tests/infoPages.test.ts checks that wiring).
    expect(text(all)).toContain("Paid plans can add 5 or 10 extra hours from the parent area. Hours are estimated from lesson activity.");
    expect(all).not.toContain("/api/checkout?plan=topup");
    expect(all).not.toContain("<details");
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
  it("the trial box (heading and both lines), the paywall and the FAQ answer all say it", () => {
    const box = renderToStaticMarkup(createElement(PlanPicker, { catalog: { soloAnnual: false, familyAnnual: false, topup5: false, topup10: false } })).match(/<div class="lp-trial2" data-testid="trial-box">[\s\S]*?<\/div>/)?.[0] ?? "";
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
     
      "src/app/sign-in/page.tsx", "src/app/sign-in/SignUpFlow.tsx", "src/lib/auth/signin.ts"]);
  it.each(files)("%s has no 'switched on', 'nothing is charged', 'at launch' or 'coming soon'", (f) => {
    expect(fs.readFileSync(f, "utf8")).not.toMatch(/switched on|nothing is charged|at launch|coming soon/i);
  });
  it.each(["src/app/sign-in/page.tsx", "src/app/sign-in/SignUpFlow.tsx", "src/lib/auth/signin.ts"])("%s says nothing about versions or what is switched on (a click-time fallback is neutral)", (f) => {
    expect(fs.readFileSync(f, "utf8")).not.toMatch(/in this version|not (yet )?(available|built|ready)|isn't (connected|available) yet/i);
  });
  it("the pricing page does not promise yearly plans (an annual product may not be configured)", () => {
    expect(fs.readFileSync("src/app/(marketing)/pricing/page.tsx", "utf8")).not.toMatch(/monthly or yearly/);
  });
});
