import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MIC_FACT, OnboardingView } from "@/components/Hud";
import { previewLine } from "@/lib/voice/preview";
import { probeBrain, resetReach, useReach } from "@/lib/brain/reach";
import { setTesterCode } from "@/lib/brain/tester";
import { ScriptedBrain } from "@/lib/brain/scriptedBrain";
import type { BrainContext, BrainInput } from "@/lib/brain/types";
import { emptyProfile } from "@/lib/learner/profile";

/**
 * The badge never says "AI" when the prepared lesson answers, so nothing the
 * prepared lesson SAYS may call the tutor an AI. (Model builds disclose AI in their own copy.)
 */
const CLAIM = /\b(AI|artificial intelligence|robot|chatbot)\b/i;
const ctx = (world: "classroom" | "mars"): BrainContext => {
  const profile = emptyProfile();
  return { world, teacher: "mia", teacherName: "Mia", profile, session: 0, record: (a) => profile.attempts.push({ ...a, at: new Date().toISOString() }) } as BrainContext;
};

/** Public wording (8 Dec 2026): nothing the prepared lesson SAYS may sound like a prototype. The tester found "my lesson is scripted" spoken aloud. */
const PROTOTYPE = /\b(scripted|script|early version|test version|test build|demo|prototype|beta)\b/i;
describe("prepared lesson lines carry no prototype wording", () => {
  const asked: BrainInput[] = [{ kind: "session_start" }, { kind: "text", text: "why do we have night" }, { kind: "text", text: "can we go somewhere fun" }, { kind: "text", text: "asdf qwer" }, { kind: "text", text: "are you an AI?" }, { kind: "text", text: "hello" }, { kind: "resume" }, { kind: "more", topic: "the pyramids" }, { kind: "text", text: "can you jump?" }];
  for (const world of ["classroom", "mars"] as const) for (const input of asked) {
    it(`${input.kind} ${"text" in input ? input.text : ""} in ${world}`, () => {
      for (const s of new ScriptedBrain().respond(input, ctx(world)).segments) expect(s.say, s.say).not.toMatch(PROTOTYPE);
    });
  }
});

describe("scripted lesson never claims to be AI", () => {
  const inputs: [BrainInput, "classroom" | "mars"][] = [
    [{ kind: "session_start" }, "classroom"],
    [{ kind: "text", text: "Why is Mars red?" }, "classroom"],
    [{ kind: "text", text: "are you an AI?" }, "classroom"],
    [{ kind: "text", text: "hello" }, "classroom"],
    [{ kind: "transit_cruise", to: "mars" }, "classroom"],
    [{ kind: "world_ready", world: "mars" }, "mars"],
    [{ kind: "world_ready", world: "classroom" }, "classroom"],
    [{ kind: "text", text: "show me a crater" }, "mars"],
    [{ kind: "text", text: "go back to class" }, "mars"],
    [{ kind: "resume" }, "mars"],
  ];
  for (const [input, world] of inputs) {
    it(`${input.kind} ${"text" in input ? input.text : ""} in ${world}`, () => {
      const r = new ScriptedBrain().respond(input, ctx(world));
      for (const s of r.segments) expect(s.say ?? "", s.say).not.toMatch(CLAIM);
    });
  }
});

/**
 * What the visitor SEES and HEARS before the lesson must match what will answer.
 * Rendered for real (react-dom/server), not matched against source text.
 * The four deployments: scripted build; model build with no key; model build +
 * key + tester gate + no code (the planned private-test setup); and with a valid code.
 */
describe("start screen and voice preview claim AI only when this visitor can reach it", () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } });
    resetReach();
  });
  afterEach(() => { vi.unstubAllGlobals(); resetReach(); });

  const probe = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;
  const screen = () => renderToStaticMarkup(createElement(OnboardingView, { ai: useReach.getState().ai }));
  // The tap-to-hear hello is one recorded line per tutor: it never claims AI, whoever is listening.
  const heard = () => previewLine("mia") + " " + previewLine("leo");
  const NOT_AI = (html: string) => { expect(html).not.toMatch(/AI tutors|AI teachers|from an AI|Claude/); expect(html).toMatch(/prepared answers, not AI/); };

  it("before the probe answers: scripted copy", () => { NOT_AI(screen()); expect(heard()).not.toMatch(CLAIM); });
  it("scripted build: never probes, never claims AI", async () => {
    const f = vi.fn(probe({ configured: true, testerRequired: false }));
    await probeBrain(f, "/api/brain", false);
    NOT_AI(screen()); expect(heard()).not.toMatch(CLAIM);
  });
  it("model build, no key: no AI claim", async () => {
    await probeBrain(probe({ configured: false, testerRequired: false }), "/api/brain", true);
    NOT_AI(screen()); expect(heard()).not.toMatch(CLAIM);
  });
  it("model build, probe fails: no AI claim", async () => {
    await probeBrain((async () => { throw new TypeError("offline"); }) as unknown as typeof fetch, "/api/brain", true);
    NOT_AI(screen()); expect(heard()).not.toMatch(CLAIM);
  });
  it("model build + key + tester gate + NO code (planned Vercel setup): no AI claim", async () => {
    await probeBrain(probe({ configured: true, testerRequired: true }), "/api/brain", true);
    NOT_AI(screen()); expect(heard()).not.toMatch(CLAIM);
  });
  it("model build + key + gate + a tester code: discloses AI", async () => {
    setTesterCode("kiko-private-test-7f3a9c");
    await probeBrain(probe({ configured: true, testerRequired: true }), "/api/brain", true);
    const html = screen();
    expect(html).toMatch(/Leo and Mia are AI tutors/);
    expect(html).toMatch(/can make mistakes/);
    expect(html).not.toMatch(/prepared answers, not AI/);
    expect(heard()).not.toMatch(CLAIM);
  });
  it("model build + key, anonymous visitor, no passcode accepted: no AI claim (nobody reaches the AI anonymously)", async () => {
    await probeBrain(probe({ configured: true, testerRequired: false, signedIn: false, consented: false }), "/api/brain", true);
    NOT_AI(screen()); expect(heard()).not.toMatch(CLAIM);
  });
  it("model build + key, signed-in parent WITHOUT consent: no AI claim", async () => {
    await probeBrain(probe({ configured: true, testerRequired: false, signedIn: true, consented: false }), "/api/brain", true);
    NOT_AI(screen()); expect(heard()).not.toMatch(CLAIM);
  });
  it("model build + key, signed-in parent WITH consent: discloses AI", async () => {
    await probeBrain(probe({ configured: true, testerRequired: false, signedIn: true, consented: true }), "/api/brain", true);
    expect(screen()).toMatch(/AI tutors/);
  });
  it("a parent who is signed in but the server says the model is not configured: no AI claim", async () => {
    await probeBrain(probe({ configured: false, testerRequired: false, signedIn: true, consented: true }), "/api/brain", true);
    NOT_AI(screen());
  });
});

/**
 * Public wording (founder, 8 Dec 2026): the lesson reads like a finished product. The FACTS stay: AI or prepared answers,
 * that AI can make mistakes, and what the mic does. The AI vendor is named in the Privacy Notice, not on a child's screen.
 */
describe("start screen: public wording, same facts", () => {
  const html = (ai: boolean, child: { id: string; name: string; grade: number } | null = null, kids: { id: string; name: string; grade: number }[] = []) =>
    renderToStaticMarkup(createElement(OnboardingView, { ai, child, kids }));
  const GADDI = { id: "11111111-2222-4333-8444-555555555555", name: "Gaddi", grade: 3 };
  const GOLD = { id: "11111111-2222-4333-8444-666666666666", name: "Gold", grade: 6 };
  for (const ai of [true, false]) {
    it(`no prototype wording and no vendor name (ai=${ai})`, () => {
      const h = html(ai, GADDI);
      const words = h.replace(/<[^>]*>/g, " "); // what a person reads (class names are not copy)
      expect(words).not.toMatch(/test version|test build|scripted|Claude|Anthropic|teacher/i);
      // The mic facts moved off this card (founder, 12 Dec 2026): they stay in the lesson's info panel and the Privacy Notice.
      expect(words).toMatch(ai ? /AI tutors and can make mistakes/ : /prepared answers, not AI/);
      expect(MIC_FACT).toMatch(/Gleeful does not record voice/);
      expect(MIC_FACT).toMatch(/your browser sends your speech to its own service \(Google, Microsoft or Apple\)/);
      expect(h).toMatch(/href="\/privacy"/);
    });
  }
  it("greets a signed-in parent's child by first name, and nobody when there is no child", () => {
    expect(html(true, GADDI)).toMatch(/Hi, Gaddi!/);
    expect(html(false)).toMatch(/Choose your tutor/);
    expect(html(false)).not.toMatch(/Hi, /);
  });
  it("a family with more than one child first sees a profile screen; one child goes straight to the tutor pick", () => {
    const one = html(true, GADDI, [GADDI]);
    expect(one).not.toMatch(/learning today/); expect(one).toMatch(/data-testid="pick-leo"/);
    const two = html(true, null, [GADDI, GOLD]);
    expect(two).toMatch(/Who’s learning today\?/);
    expect(two).toMatch(/>Gaddi</); expect(two).toMatch(/>Gold</);
    expect(two).toMatch(/data-testid="profile-0"/); expect(two).toMatch(/data-testid="profile-1"/);
    expect(two).not.toMatch(/data-testid="pick-leo"/); // the tutor pick comes after
    expect(two).not.toMatch(/Hi, /); // nobody picked yet: no name is guessed
    expect(two).toMatch(/action="\/auth\/sign-out"/); // a grown-up can still sign out from here
  });
  it("each tutor button has a name a screen reader can say, and shows the tutor's real picture", () => {
    const h = html(true);
    expect(h).toMatch(/aria-label="Leo\. I love space/);
    expect(h).toMatch(/aria-label="Mia\. I love market days/);
    expect(h).toMatch(/\/assets\/app\/leo-face-200\.webp/);
    expect(h).toMatch(/\/assets\/app\/mia-face-400\.avif/);
  });
  it("the main button says tutor, never teacher", () => expect(html(true)).toMatch(/Pick a tutor/));
});
