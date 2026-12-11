// Tester, 12 Dec 2026: gaps found in the unpushed batch (6ae72eb). These FAIL on that commit by design.
import { describe, expect, it } from "vitest";
import { isFarewell } from "@/lib/brain/farewell";
import { closeFarewell } from "@/lib/brain/server/sanitize";
import { parseRequest } from "@/lib/brain/server/request";

describe("a goodbye detector must not fire on ordinary lesson lines", () => {
  for (const t of ["I can see you Leo!", "I want to see you dance", "let's see you jump", "we must stop pollution", "I have to eat my vegetables to grow", "good night moon is my favourite book", "Can I say goodbye to the fish", "I'm going to sleep in a tent on Mars one day"]) {
    it(JSON.stringify(t), () => expect(isFarewell(t)).toBe(false));
  }
});

describe("a goodbye reply asks nothing, even without a question mark", () => {
  it("imperative 'tell me one thing you remember' and an unpunctuated question are cut", () => {
    const r = { segments: [{ say: "Bye for now! Before you go, tell me one thing you remember. Can you name a planet" }] };
    closeFarewell(r, "FALLBACK");
    expect(r.segments.map((s) => s.say).join(" ")).toBe("Bye for now!");
  });
});

describe("a stale or tampered played-games list must not turn the AI off", () => {
  it("one unusable entry is dropped, not a 400 for every turn", () => {
    const base = { v: 1, learnerId: "demo-learner-1", sessionId: "s1", tz: "UTC", world: "classroom", teacher: "leo", session: 1, input: { kind: "text", text: "why is mars red" }, hintsUsed: 0, history: [], skills: [] };
    const ok = parseRequest({ ...base });
    expect(ok.ok).toBe(true);
    expect(parseRequest({ ...base, played: ["@@@"] }).ok).toBe(true);
  });
});
