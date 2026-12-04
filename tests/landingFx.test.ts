import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import BounceText, { splitWords } from "@/components/landing/BounceText";
import MarketBeat, { orangeLayout } from "@/components/landing/MarketBeat";
import StarCursor, { HOVER_TARGETS, starAllowed, starMode, STAR_QUERY, TEXT_TARGETS, TRAIL } from "@/components/landing/StarCursor";
import { SoundButton } from "@/components/landing/SoundBridge";
import Landing from "@/components/landing/Landing";
import { BEATS, MATH } from "@/components/landing/scenes";
import { WORLDS } from "@/lib/worlds/registry";

const css = readFileSync("src/components/landing/landing-fx.css", "utf8");
const landing = renderToStaticMarkup(createElement(Landing));
const flat = (h: string) => h.replace(/<\/?span[^>]*>/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("beats and dots (stage E: five)", () => {
  it("five beats, five step dots, in page order, math between the past and safety", () => {
    expect(BEATS.map((b) => b.id)).toEqual(["beat-hello", "beat-past", "beat-math", "beat-safe", "beat-cost"]);
    expect(BEATS.map((b) => b.n)).toEqual([1, 2, 3, 4, 5]);
    const nav = landing.match(/<nav class="lp-stepper"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect([...nav.matchAll(/href="#(beat-[a-z]+)"/g)].map((m) => m[1])).toEqual(BEATS.map((b) => b.id));
    expect(nav.match(/<a /g)).toHaveLength(5);
    expect(nav.match(/aria-current="step"/g)).toHaveLength(1); // real links, one current
    expect([...landing.matchAll(/<section id="(beat-[a-z]+)" data-beat-n="(\d)"/g)].map((m) => `${m[2]}:${m[1]}`)).toEqual(BEATS.map((b) => `${b.n}:${b.id}`));
  });
  it("the beat CSS selectors in landing.css use the new numbers (safe = 4, plans = 5)", () => {
    const base = readFileSync("src/components/landing/landing.css", "utf8");
    expect(base).toMatch(/\[data-beat="4"\] \.lp-stage-scrim/);
    expect(base).toMatch(/\[data-beat="5"\] \.lp-stage-plans/);
    expect(base).not.toMatch(/\[data-beat="3"\] \.lp-stage-scrim/);
    expect(base).not.toMatch(/\[data-beat="4"\] \.lp-stage-plans/);
  });
});

describe("Fair Share Market (the math beat)", () => {
  it("its numbers are the market world's: 12 oranges, 3 baskets, 4 each, the same label and the lesson's own explanation", () => {
    const w = WORLDS.market;
    expect(MATH.label).toBe(w.simulationNotice);
    expect(MATH.label).toBe("Pretend market · a practice scene");
    expect(w.targets.crate).toContain("12");
    expect(w.questions.q_share.prompt).toContain("12 oranges shared equally into 3 baskets");
    expect(w.questions.q_share.options.find((o) => o.correct)?.label).toBe("4");
    expect(w.questions.q_share.explain).toMatch(/^12 shared equally into 3 baskets is 4 in each/);
    expect(MATH.answer).toBe("12 shared equally into 3 baskets is 4 in each.");
    expect(MATH.total / MATH.baskets).toBe(MATH.each);
  });
  it("the static state (no JavaScript, reduced motion): 12 oranges sorted 4/4/4, the sentence, the label, a tutor beside it, an h2", () => {
    const html = renderToStaticMarkup(createElement(MarketBeat));
    expect(html.match(/data-testid="orange"/g)).toHaveLength(12);
    expect(html.match(/data-testid="basket-count"/g)).toHaveLength(3);
    expect(flat(html)).toContain("12 shared equally into 3 baskets is 4 in each.");
    expect(flat(html)).toContain("Pretend market · a practice scene");
    expect(html).toContain('data-testid="cutout-mia"');
    expect(html).toMatch(/<h2 id="b-math"[^>]*aria-label="Share fairly, one by one\."/);
    expect(html).toContain('id="beat-math" data-beat-n="3"');
    expect(html).not.toMatch(/style="[^"]*--p:/); // no scroll state in the server markup: CSS defaults --p to 1 (everything sorted)
    expect(css).toMatch(/\.lp-bm \{[^}]*--p: 1/);
    expect(css).toMatch(/--p, 1\)/); // every use falls back to the finished state
    expect(html).toContain('href="/learn"'); // the demo lesson
  });
  it("the layout sends 4 oranges to each basket, round and round, and each orange's hop window is inside the scroll range", () => {
    const o = orangeLayout();
    expect(o).toHaveLength(12);
    const per = [0, 1, 2].map((b) => o.filter((x) => x.i % 3 === b).length);
    expect(per).toEqual([4, 4, 4]);
    const dest = (x: (typeof o)[number]) => Math.round(x.x0 + x.dx);
    for (const b of [0, 1, 2]) { const xs = new Set(o.filter((x) => x.i % 3 === b).map((x) => Math.round(dest(x) / 100))); expect(xs.size).toBeLessThanOrEqual(2); }
    const starts = o.map((x) => x.s);
    expect(starts).toEqual([...starts].sort((a, b) => a - b)); // one by one, in order
    expect(Math.max(...starts) + 1 / 9).toBeLessThan(1); // the last orange lands before the end of the beat
    expect(new Set(o.map((x) => `${Math.round(x.x0 + x.dx)},${Math.round(x.y0 + x.dy)}`)).size).toBe(12); // no two end on the same spot
  });
  it("copy: no outcome claims, no staging language, says what the demo is", () => {
    const all = Object.values(MATH).join(" ");
    expect(all).not.toMatch(/master|improve|boost|guarantee|results|faster|coming soon|not switched on|at launch/i);
    expect(MATH.note).toMatch(/script/);
    expect(MATH.note).toMatch(/grades 2 to 4/);
  });
  it("moves with scroll through real SVG, not a canvas", () => {
    const src = readFileSync("src/components/landing/MarketBeat.tsx", "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""); // code only, not the comments
    expect(src).not.toMatch(/<canvas|getContext\(/);
    expect(src).toMatch(/passive: true/);
    expect(src).not.toMatch(/preventDefault|wheel|touchmove|scroll-snap/);
  });
});

describe("bouncing letters", () => {
  it("the heading's accessible name is the plain text; the letter spans are aria-hidden; words are never split", () => {
    const html = renderToStaticMarkup(createElement(BounceText, { as: "h2", id: "x", text: "Ask about the past, then look around.", accentFrom: true }));
    expect(html).toMatch(/^<h2 id="x" class="lp-bt" aria-label="Ask about the past, then look around\." data-bounce="true"><span aria-hidden="true">/);
    expect(flat(html).trim()).toBe("Ask about the past, then look around."); // what a crawler or copy-paste gets
    expect(html.match(/class="lp-bw"/g)).toHaveLength(7); // 7 words, each one unbreakable unit
    expect(html.match(/class="lp-bl"/g)!.length).toBe("Askaboutthepast,thenlookaround.".length);
    expect(html).toContain('<span class="lp-accent">');
    expect(splitWords("a  b ")).toEqual(["a", "b"]);
    expect(css).toMatch(/\.lp-bw \{[^}]*white-space: nowrap/); // line breaking can only happen at the spaces, as before
  });
  it("every landing h1 and h2 is a BounceText heading with its plain text as the name (and no duplicate text for a screen reader)", () => {
    const heads = [...landing.matchAll(/<(h[12]) id="([a-z-]+)"[^>]*>/g)];
    expect(heads.length).toBeGreaterThanOrEqual(6);
    for (const h of heads) { expect(h[0], h[2]).toMatch(/aria-label="[^"]+"/); expect(h[0]).toContain("data-bounce"); }
  });
  it("the bounce is off for reduced motion and does not call preventDefault", () => {
    const src = readFileSync("src/components/landing/BounceText.tsx", "utf8");
    expect(src).toMatch(/prefers-reduced-motion: reduce/);
    expect(src).not.toMatch(/preventDefault/);
  });
});

describe("sound button without script, privacy line, licence rows", () => {
  it("the Sound button is hidden when scripting is off", () => {
    expect(css).toMatch(/@media \(scripting: none\) \{ \.lp-sound \{ display: none; \} \}/);
  });
  it("/privacy says the Sound choice is kept in the browser (key gleeful.sound) and the analytics line is unchanged", () => {
    const priv = readFileSync("src/app/(marketing)/privacy/page.tsx", "utf8");
    expect(priv).toContain("gleeful.sound");
    expect(priv).toMatch(/Sound button[^<]*kept in your browser on that device/);
    expect(priv).toContain("It sets no cookie, stores nothing in your browser");
  });
  it("no licence row or cut-out script names a private build-machine path", () => {
    expect(readFileSync("ASSET_LICENSES.md", "utf8").split("\n").filter((l) => /Backdrop animal cut-out/.test(l) && /\/home\/claude/.test(l))).toEqual([]);
    expect(readFileSync("scripts/teacher-cutouts/README.md", "utf8")).not.toContain("/home/claude");
  });
});

describe("star cursor", () => {
  const mq = (match: boolean) => (q: string) => ({ matches: q === STAR_QUERY && match });
  it("exists only where a mouse is the main input: (pointer: fine) and (hover: hover); never on touch", () => {
    expect(STAR_QUERY).toBe("(pointer: fine) and (hover: hover)");
    expect(starAllowed(mq(true))).toBe(true);
    expect(starAllowed(mq(false))).toBe(false);
    expect(starAllowed(undefined)).toBe(false);
  });
  it("steps aside under forced colors (high-contrast mode keeps the system cursor)", () => {
    expect(starAllowed((q: string) => ({ matches: true }))).toBe(false);
    expect(starAllowed((q: string) => ({ matches: q === STAR_QUERY }))).toBe(true);
  });
  it("renders nothing on the server (no element for crawlers, touch or a failed script) and is a pooled trail of at most 6", () => {
    expect(renderToStaticMarkup(createElement(StarCursor))).toBe("");
    expect(TRAIL).toBeLessThanOrEqual(6);
    expect(landing).not.toContain("lp-starwrap");
  });
  it("steps aside over text fields and grows over links and buttons", () => {
    const el = (hit: string | null) => ({ closest: (sel: string) => (hit && (sel === TEXT_TARGETS ? hit === "text" : sel === HOVER_TARGETS ? hit === "link" : false) ? {} : null) }) as unknown as Element;
    expect(starMode(el("text"))).toBe("text");
    expect(starMode(el("link"))).toBe("link");
    expect(starMode(el(null))).toBe("plain");
    expect(starMode(null)).toBe("plain");
    for (const t of ["input", "textarea", "contenteditable"]) expect(TEXT_TARGETS).toContain(t);
    for (const t of ["a[href]", "button"]) expect(HOVER_TARGETS).toContain(t);
  });
  it("css: never blocks clicks, hidden by default, native cursor hidden only while the star is up, no pill", () => {
    expect(css).toMatch(/\.lp-starwrap \{[^}]*pointer-events: none/);
    const star = css.match(/\.lp-star \{[^}]*\}/)?.[0] ?? "";
    expect(star).toMatch(/pointer-events: none/); expect(star).toMatch(/opacity: 0/);
    expect(css).toMatch(/\.lp\[data-star="on"\]/);
    expect(css).not.toMatch(/\.lp \{[^}]*cursor: none/);
    const src = readFileSync("src/components/landing/StarCursor.tsx", "utf8");
    expect(src).toMatch(/prefers-reduced-motion: reduce/); // static: no easing, no trail
    expect(src).toMatch(/aria-hidden="true"/);
  });
});

describe("sound button and no pills", () => {
  it("the speaker button is in the top bar: a real button, aria-pressed (on by default), the word Sound, 44px, not a pill", () => {
    const html = renderToStaticMarkup(createElement(SoundButton));
    expect(html).toMatch(/<button type="button" class="lp-sound" data-sound-toggle="true" data-testid="sound-toggle" aria-pressed="true">/);
    expect(flat(html)).toContain("Sound");
    expect(landing.indexOf('data-testid="sound-toggle"')).toBeLessThan(landing.indexOf('data-testid="nav-try"')); // before Try free, inside the header
    expect(css).toMatch(/\.lp-sound \{[^}]*min-height: 44px[^}]*min-width: 44px/);
  });
  it("landing-fx.css has no pill or capsule: no radius of 999px, 50% or 100px+ on anything", () => {
    for (const m of css.matchAll(/border-radius:\s*([^;}]+)[;}]/g)) {
      for (const v of m[1].split(/[\s/]+/).filter(Boolean)) {
        const n = parseFloat(v);
        expect(v.endsWith("%") ? n < 50 : !(n >= 40), `border-radius ${m[1]}`).toBe(true);
      }
    }
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/999px|9999px|capsule|pill/i);
  });
  it("the test-only sound hook is installed only in a test build", () => {
    const src = readFileSync("src/components/landing/SoundBridge.tsx", "utf8");
    const uses = [...src.matchAll(/__sound/g)].length;
    expect(uses).toBeGreaterThan(0);
    for (const line of src.split("\n").filter((l) => l.includes("__sound = "))) expect(line).toContain('process.env.NEXT_PUBLIC_TEST_HOOKS === "1"');
  });
  it("llms.txt and the page copy list the math scene", () => {
    const txt = readFileSync("public/llms.txt", "utf8");
    expect(txt).toMatch(/Fair Share Market/);
    expect(txt).toMatch(/not the tutor's voice/);
    expect(txt).not.toMatch(/coming soon|not switched on|at launch/i);
  });
});

describe("the sound and the tutor, the 3D canvas and the beat change", () => {
  it("leaving the first beat stops speech and pauses the canvas; the tutor ducks the music while speaking", () => {
    const hero = readFileSync("src/components/landing/ClassroomHero.tsx", "utf8");
    expect(hero).toMatch(/BEAT_EVENT/);
    expect(hero).toMatch(/leaveBeatRef\.current = \(\) => \{ if \(voice\.current\) hush\(true\)/);
    expect(hero).toMatch(/emitSpeaking\(speaking\)/);
    const stage = readFileSync("src/components/Stage.tsx", "utf8");
    expect(stage).toMatch(/gleeful:beat/);
    expect(stage).toMatch(/setFrameloop\("never"\)/);
    const nav = readFileSync("src/components/landing/StageNav.tsx", "utf8");
    expect(nav).toMatch(/emitBeat\(next\)/);
    expect(nav).not.toMatch(/preventDefault\(\)[\s\S]{0,40}wheel/);
  });
  it("nothing sound-related is imported outside the landing and the sound library (the lesson app included)", () => {
    const { readdirSync, statSync, existsSync } = require("node:fs") as typeof import("node:fs");
    const { join } = require("node:path") as typeof import("node:path");
    // The guard's own targets must exist, or it would pass over nothing.
    for (const d of ["src", "src/app/learn", "src/components/landing", "src/lib/sound"]) expect(existsSync(d), d).toBe(true);
    const skip = ["src/components/landing", "src/lib/sound"];
    const allowed: string[] = []; // files that may import the sound library (none outside the two folders above; Stage.tsx only listens to the "gleeful:beat" event by name)
    const files: string[] = [];
    const walk = (dir: string) => { for (const n of readdirSync(dir)) { const f = join(dir, n); if (skip.includes(f)) continue; if (statSync(f).isDirectory()) walk(f); else if (/\.(ts|tsx)$/.test(n)) files.push(f); } };
    walk("src");
    expect(files.length).toBeGreaterThan(100); // really scanned the app
    expect(files.some((f) => f.startsWith(join("src", "app", "learn")))).toBe(true);
    const bad = files.filter((f) => !allowed.includes(f) && /lib\/sound|SoundBridge/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
