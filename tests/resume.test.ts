import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { firstMicUse, MIC_FACT, resetMicTold, cameBack, clearLesson, parseSaved, patchLesson, RESUME_KEY, RESUME_TTL_MS, saveLesson, savedLesson, stageBrainMemory, takeBrainMemory, welcomeBackLine } from "@/lib/session/resume";

/** Founder, 12 Dec 2026: a page refresh in the middle of a lesson must come back to the same place, not the start screen. */
const GADDI = "11111111-2222-4333-8444-555555555555";
const T0 = 1_800_000_000_000;
const base = { child: GADDI, teacher: "leo" as const, world: "winter" as const, startedAt: T0, lines: [{ role: "teacher" as const, text: "Snow starts in a cloud." }] };

function fakeStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}
let st: ReturnType<typeof fakeStorage>;
beforeEach(() => { st = fakeStorage(); vi.stubGlobal("sessionStorage", st); });
afterEach(() => { vi.unstubAllGlobals(); takeBrainMemory(); });

describe("lesson kept across a refresh", () => {
  it("comes back for the same child within 30 minutes, with place, tutor, clock and lines", () => {
    saveLesson(base, T0 + 1000);
    const s = savedLesson(GADDI, T0 + 60_000);
    expect(s).toMatchObject({ teacher: "leo", world: "winter", startedAt: T0, child: GADDI });
    expect(s?.lines).toEqual(base.lines);
  });
  it("is not offered to another child, to a visitor, or after 30 minutes", () => {
    saveLesson(base, T0 + 1000);
    expect(savedLesson("11111111-2222-4333-8444-666666666666", T0 + 2000)).toBeNull();
    expect(savedLesson(null, T0 + 2000)).toBeNull();
    expect(savedLesson(undefined, T0 + 2000)?.child).toBe(GADDI); // "any child": used to pick the profile again
    expect(savedLesson(GADDI, T0 + 1000 + RESUME_TTL_MS)).toBeNull();
  });
  it("a visitor's lesson (no child) is kept for the visitor only", () => {
    saveLesson({ ...base, child: null }, T0 + 1);
    expect(savedLesson(null, T0 + 2)?.world).toBe("winter");
    expect(savedLesson(GADDI, T0 + 2)).toBeNull();
  });
  it("landing somewhere new and new lines update it; ending the lesson removes it", () => {
    saveLesson(base, T0 + 1);
    patchLesson({ world: "market" }, T0 + 2);
    patchLesson({ lines: [{ role: "child", text: "why is snow white" }] }, T0 + 3);
    expect(savedLesson(GADDI, T0 + 4)).toMatchObject({ world: "market", lines: [{ role: "child", text: "why is snow white" }] });
    clearLesson();
    expect(savedLesson(GADDI, T0 + 5)).toBeNull();
    patchLesson({ world: "winter" }, T0 + 6); // nothing saved: an update must not create a lesson
    expect(st.m.has(RESUME_KEY)).toBe(false);
  });
  it("keeps only the last 12 lines, each cut to 300 characters", () => {
    saveLesson({ ...base, lines: Array.from({ length: 30 }, (_, i) => ({ role: "teacher" as const, text: `${i} ` + "x".repeat(400) })) }, T0 + 1);
    const s = savedLesson(GADDI, T0 + 2)!;
    expect(s.lines).toHaveLength(12);
    expect(s.lines[0].text.startsWith("18 ")).toBe(true);
    expect(s.lines.every((l) => l.text.length <= 300)).toBe(true);
  });
  it("the AI's recent lines ride along and survive a save of the same lesson, never another lesson", () => {
    saveLesson(base, T0 + 1);
    patchLesson({ brain: { sessionId: "abcdefgh-1234", history: [{ role: "child", text: "hi" }] } }, T0 + 2);
    saveLesson({ ...base, world: "market" }, T0 + 3);
    expect(savedLesson(GADDI, T0 + 4)?.brain?.sessionId).toBe("abcdefgh-1234");
    saveLesson({ ...base, startedAt: T0 + 3 }, T0 + 5); // a new lesson
    expect(savedLesson(GADDI, T0 + 6)?.brain).toBeUndefined();
  });
  it("anything odd in storage is ignored, never trusted", () => {
    const good = { v: 1, at: T0, child: GADDI, teacher: "leo", world: "winter", startedAt: T0 - 5, lines: [] };
    expect(parseSaved(good, T0 + 1)).not.toBeNull();
    for (const bad of [null, "x", { ...good, v: 2 }, { ...good, teacher: "zed" }, { ...good, world: "nowhere" }, { ...good, world: "constructor" }, { ...good, child: "<script>" },
      { ...good, at: T0 + 10_000 }, { ...good, startedAt: T0 + 5 }, { ...good, at: "now" }]) expect(parseSaved(bad, T0 + 1)).toBeNull();
    const odd = parseSaved({ ...good, lines: [{ role: "admin", text: "x" }, { role: "child", text: 5 }, { role: "child", text: "ok" }], brain: { sessionId: "bad id!", history: [] } }, T0 + 1)!;
    expect(odd.lines).toEqual([{ role: "child", text: "ok" }]);
    expect(odd.brain).toBeUndefined();
    st.setItem(RESUME_KEY, "{not json");
    expect(savedLesson(undefined, T0)).toBeNull();
  });
  it("the saved lines are handed to the next brain once only", () => {
    stageBrainMemory({ sessionId: "abcdefgh-1234", history: [] });
    expect(takeBrainMemory()?.sessionId).toBe("abcdefgh-1234");
    expect(takeBrainMemory()).toBeNull();
  });
  it("a record that is too old or broken is deleted, not kept around", () => {
    saveLesson(base, T0 + 1);
    expect(savedLesson(GADDI, T0 + 1 + RESUME_TTL_MS)).toBeNull();
    expect(st.m.has(RESUME_KEY)).toBe(false);
    st.setItem(RESUME_KEY, JSON.stringify({ v: 1, teacher: "zed" }));
    expect(savedLesson(undefined, T0)).toBeNull();
    expect(st.m.has(RESUME_KEY)).toBe(false);
  });
  it("what the mic does is said the first time the mic is used in a tab, once", () => {
    resetMicTold();
    expect(MIC_FACT).toMatch(/does not record voice/);
    expect(firstMicUse()).toBe(true);
    expect(firstMicUse()).toBe(false);
    resetMicTold(); // a refresh: the tab remembers
    expect(firstMicUse()).toBe(false);
  });
  it("only a refresh or Back carries a lesson on; a fresh visit does not", () => {
    expect(cameBack("reload")).toBe(true);
    expect(cameBack("back_forward")).toBe(true);
    expect(cameBack("navigate")).toBe(false);
    expect(cameBack("prerender")).toBe(false);
  });
  it("the welcome back line names the place, uses the nickname, and makes no claim", () => {
    expect(welcomeBackLine("winter", "Gaddi")).toBe("Welcome back, Gaddi! Here we are again: Snowy Town. What would you like to ask next?");
    expect(welcomeBackLine("classroom")).toBe("Welcome back! What would you like to ask next?");
  });
});
