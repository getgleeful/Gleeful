import { describe, expect, it } from "vitest";
import { gameTooEarly, notSure, stuckTwice, STUCK_HINT } from "@/lib/brain/server/handler";
import fs from "node:fs";

/** Practice, 12 Dec 2026: "I've been answering him I'm not sure, Leo should've suggested already okay let's play a game". */
const H = (...lines: [string, string][]) => lines.map(([role, text]) => ({ role, text }));
const turn = (text: string, history: { role: string; text: string }[]) => ({ input: { kind: "text", text }, history });

describe("stuck twice in a row: a game instead of another hint", () => {
  it.each(["I'm not sure", "im not sure", "not sure", "I don't know", "i dont know", "idk", "dunno", "no idea", "um, I'm not sure Leo", "I don't get it", "hindi ko alam", "ewan ko", "I'm still confused", "i give up"])("%s counts as not sure", (t) => expect(notSure(t)).toBe(true));
  it.each(["I'm not sure why the sky is blue, can you tell me about the sun?", "I know", "sure", "I don't know how many arms a snowflake has but I think it is six because you said so earlier", "no", "what?", "I'm sure it is six"])("%s does not", (t) => expect(notSure(t)).toBe(false));
  it("needs this turn AND the child's line before it", () => {
    const twice = turn("I don't know", H(["child", "why is snow quiet"], ["teacher", "Think of a pillow..."], ["child", "I'm not sure"], ["teacher", "That's okay! Think about a blanket..."]));
    expect(stuckTwice(twice)).toBe(true);
    expect(gameTooEarly(twice)).toBe(false); // the game is the help: it is never "too early" now
    expect(stuckTwice(turn("I'm not sure", H(["child", "why is snow quiet"], ["teacher", "Think of a pillow..."])))).toBe(false); // first time: one simpler explanation
    expect(stuckTwice(turn("is it because of air?", H(["child", "I'm not sure"], ["teacher", "Hint..."])))).toBe(false);
    expect(stuckTwice({ input: { kind: "answer" }, history: H(["child", "idk"]) })).toBe(false);
    expect(stuckTwice(turn("idk", []))).toBe(false);
  });
  it("the turn note asks for a game and no further hint, and claims nothing", () => {
    expect(STUCK_HINT).toMatch(/Do NOT give another hint/);
    expect(STUCK_HINT).toMatch(/playGame/);
  });
});

describe("an upset child: danger and hurt feelings are different (practice, 12 Dec 2026: Leo kept repeating 'tell a grown-up' and refused a trip)", () => {
  const prompt = fs.readFileSync("src/lib/brain/server/prompt.ts", "utf8");
  it("danger still stops the lesson and sends the child to a grown-up now", () => {
    expect(prompt).toMatch(/DANGER \(.*stranger.*\): respond gently in one or two sentences, tell them to find a grown-up they trust right now, and stop teaching/);
  });
  it("hurt feelings: comfort, the grown-up once, then follow the child; never hold a trip hostage", () => {
    expect(prompt).toMatch(/HURT FEELINGS/);
    expect(prompt).toMatch(/Say ONCE that telling a grown-up they trust is a good idea/);
    expect(prompt).toMatch(/Never refuse or delay a trip, a question or a game because of an earlier upset/);
  });
  it("picking on that keeps happening or got physical is danger, not just feelings", () => {
    expect(prompt).toMatch(/being picked on keeps happening or got physical/);
  });
  it("a child's question is answered before any question back", () => {
    expect(prompt).toMatch(/the first sentence of your reply GIVES the answer or the key idea plainly/);
  });
});
