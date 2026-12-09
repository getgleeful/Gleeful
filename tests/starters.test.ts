import { describe, expect, it } from "vitest";
import { AI_STARTERS, SCRIPTED_STARTERS, pickStarters } from "@/lib/brain/starters";
import { emptyProfile, type LearnerProfile } from "@/lib/learner/profile";
import { ScriptedBrain } from "@/lib/brain/scriptedBrain";
import { parseSceneCommand } from "@/lib/scene/commands";
import { contextFor } from "@/lib/worlds/registry";

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const withAttempts = (xs: [string, boolean, string][]): LearnerProfile => ({
  ...emptyProfile(), sessions: 3,
  attempts: xs.map(([skill, correct, context]) => ({ skill, correct, context, questionId: "q", optionId: "o", hintsUsed: 0, at: "2026-12-01" }) as unknown as LearnerProfile["attempts"][number]),
});

describe("opening topic buttons (founder, 10 Dec 2026: random each session, shaped by past lessons)", () => {
  it("three different buttons, and they change from session to session", () => {
    const sets = new Set<string>();
    for (let s = 1; s < 30; s++) {
      const c = pickStarters(emptyProfile(), true, seeded(s));
      expect(c).toHaveLength(3);
      expect(new Set(c.map((x) => x.id)).size).toBe(3);
      sets.add(c.map((x) => x.id).sort().join(","));
    }
    expect(sets.size).toBeGreaterThan(10);
  });
  it("never three of one subject when new", () => {
    for (let s = 1; s < 50; s++) {
      const subj = pickStarters(emptyProfile(), true, seeded(s)).map((c) => AI_STARTERS.find((a) => a.id === c.id)!.subject);
      expect(new Set(subj).size).toBeGreaterThan(1);
    }
  });
  it("without the AI only prepared lessons are offered, always Mars and the market (the journey smoke relies on it)", () => {
    for (let s = 1; s < 20; s++) {
      const c = pickStarters(emptyProfile(), false, seeded(s));
      for (const x of c) expect(SCRIPTED_STARTERS.some((y) => y.id === x.id)).toBe(true);
      expect(c.map((x) => x.id)).toEqual(expect.arrayContaining(["mars", "market"]));
    }
  });
  it("a skill missed and not yet got right later comes back as 'Again: ...'", () => {
    const p = withAttempts([["science.animals.ocean_mammals", false, "taught"]]);
    for (let s = 1; s < 20; s++) expect(pickStarters(p, true, seeded(s)).some((c) => c.id === "s_dolphin" && c.label.startsWith("Again:"))).toBe(true);
  });
  it("a skill now done without help is not offered again; a new topic from their favourite subject is", () => {
    const p = withAttempts([["geography.biomes.desert", true, "taught"], ["geography.biomes.desert", true, "later_check"], ["geography.landforms.island", true, "taught"]]);
    for (let s = 1; s < 20; s++) {
      const c = pickStarters(p, true, seeded(s));
      expect(c.some((x) => x.id === "s_desert")).toBe(false);
      expect(c.some((x) => x.id === "s_city")).toBe(true); // the one geography topic they have not tried
    }
  });
  it("every label is a valid choice for the scene command", () => {
    for (const s of [...AI_STARTERS, ...SCRIPTED_STARTERS]) {
      expect(parseSceneCommand("offerChoices", { choices: [{ id: s.id, label: `Again: ${s.label}` }] }, contextFor("classroom")).ok).toBe(true);
      expect(`Again: ${s.label}`.length).toBeLessThanOrEqual(48); // the command keeps 48 characters
    }
  });
  it("the hello offers AI starters only when the AI is answering", () => {
    const ctx = (ai: boolean) => ({ world: "classroom" as const, teacher: "leo" as const, teacherName: "Leo", profile: emptyProfile(), session: 1, record() {}, aiStarters: ai });
    const ids = (ai: boolean) => (new ScriptedBrain(seeded(3)).respond({ kind: "session_start" }, ctx(ai)) as { segments: { actions?: { name: string; args: { choices?: { id: string }[] } }[] }[] }).segments
      .flatMap((s) => s.actions ?? []).find((a) => a.name === "offerChoices")!.args.choices!.map((c) => c.id);
    expect(ids(true).every((id) => id.startsWith("s_"))).toBe(true);
    expect(ids(false).every((id) => SCRIPTED_STARTERS.some((s) => s.id === id))).toBe(true);
  });
});
