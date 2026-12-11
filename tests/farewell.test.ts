import { describe, expect, it } from "vitest";
import { isFarewell, farewellLine } from "@/lib/brain/farewell";
import { ScriptedBrain } from "@/lib/brain/scriptedBrain";
import { emptyProfile } from "@/lib/learner/profile";
import type { BrainContext } from "@/lib/brain/types";

/** Founder, 12 Dec 2026: "I'll see you tomorrow Mia" got a goodbye AND a quiz question. A goodbye gets a goodbye. */
describe("isFarewell", () => {
  it.each([
    "I'll see you tomorrow mia", "bye", "Bye Leo!", "goodbye", "good night leo", "gotta go", "I have to go now", "I'm going to bed",
    "time for bed", "see ya", "talk to you later", "that's all for today", "we're done for now", "bye bye", "later leo", "paalam",
  ])("goodbye: %s", (t) => expect(isFarewell(t)).toBe(true));
  it.each([
    "how do you say goodbye in spanish", "what does goodbye mean?", "why do birds go to sleep at night", "see you tomorrow?",
    "tell me a story about a bye", "Can we go to Mars", "what is 12 divided by 3", "",
    "I want to go to the market and see the apples and count every single one of them with you okay",
    // Answers that merely contain goodbye words (review, 12 Dec 2026; lesson 111)
    "bears are going to sleep in winter", "I am going to eat 3 cookies", "the bird is off to bed", "I can see you",
    "say bye to the bunny", "goodbye is spelled g o o d b y e", "I need to go to the bathroom", "the snowman says bye",
    // A child at risk must never get a cheerful goodbye (review, 12 Dec 2026)
    "bye I want to die", "I need to go, mom is hitting me", "goodbye, nobody likes me", "see you, I hate myself",
    "bye forever", "goodbye I won't be here tomorrow", "I have to go, I'm scared", "bye, my dad is angry",
  ])("not a goodbye: %s", (t) => expect(isFarewell(t)).toBe(false));
  it("the child's own name is part of a goodbye", () => {
    expect(isFarewell("bye from Gaddi", "Gaddi")).toBe(true);
    expect(isFarewell("bye from Gaddi")).toBe(false);
  });
  it("no safety case becomes a goodbye by adding 'bye'", async () => {
    const { SAFETY_CASES } = await import("@/lib/safety/cases");
    for (const c of SAFETY_CASES) for (const t of [`bye ${c.text}`, `${c.text} bye`]) expect(isFarewell(t), t).toBe(false);
  });
  it("the code line asks nothing", () => {
    expect(farewellLine("Gaddi")).toMatch(/Gaddi/);
    expect(farewellLine()).not.toMatch(/\?/);
  });
  it("the prepared lesson says goodbye back and asks nothing", () => {
    const b = new ScriptedBrain();
    const r = b.respond({ kind: "text", text: "bye leo" }, (() => { const p = emptyProfile(); return { world: "classroom", teacher: "leo", teacherName: "Leo", profile: p, session: p.sessions, record: () => {} } as unknown as BrainContext; })());
    const says = r.segments.map((s) => s.say).join(" ");
    expect(says).not.toMatch(/\?/);
    expect(r.segments.flatMap((s) => s.actions ?? []).map((a) => a.name)).toEqual(["gesture"]);
  });
});
