import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gameSig, playedBefore, parseGame, type GameSpec } from "@/lib/game/spec";
import { playedGames, rememberGames } from "@/lib/game/played";

/** Founder, 11 Dec 2026: "this already the 2nd time Leo shared this game". */
const oranges = { game: "quiz", title: "Sharing oranges", questions: [{ q: "12 oranges are shared equally into 3 baskets. How many oranges go in each basket?", options: ["4", "3", "6"], answer: 0 }, { q: "6 apples in 2 bags. How many in each?", options: ["3", "2"], answer: 0 }] };
const spec = (a: unknown): GameSpec => { const p = parseGame(a); if (!p.ok) throw new Error(p.error); return p.spec; };

describe("no repeat games", () => {
  it("the same first question is the same game; a new idea is not, even with the same title", () => {
    const played = [gameSig(spec(oranges))];
    expect(playedBefore(spec(oranges), played)).toBe(true);
    expect(playedBefore(spec({ ...oranges, title: "Fruit fun" }), played)).toBe(true); // same first question
    expect(playedBefore(spec({ ...oranges, title: "SHARING ORANGES!", questions: [{ q: "How many legs does a spider have?", options: ["8", "6"], answer: 0 }, oranges.questions[1]] }), played)).toBe(false); // a shared title alone is not a repeat (review, 12 Dec)
    expect(playedBefore(spec({ ...oranges, title: "Quiz", questions: [{ q: "12 oranges are shared equally into 3 baskets. How many oranges go in each basket?", options: ["4", "5"], answer: 0 }, oranges.questions[1]] }), played)).toBe(true);
    expect(playedBefore(spec({ ...oranges, title: "Bakery share", questions: [{ q: "10 cookies on 2 plates. How many on each plate?", options: ["5", "2"], answer: 0 }, oranges.questions[1]] }), played)).toBe(false);
  });
  it("signatures are short plain words", () => {
    const sig = gameSig(spec({ ...oranges, title: "<b>Hi</b>" }));
    expect(sig).not.toMatch(/[<>]/);
    expect(sig.length).toBeLessThanOrEqual(140);
  });
});

describe("played games on this device", () => {
  const mem = new Map<string, string>();
  beforeEach(() => { mem.clear(); vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) }); });
  afterEach(() => vi.unstubAllGlobals());
  it("remembers per child, newest 8, and ignores bad games", () => {
    rememberGames("kid-a", [{ name: "playGame", args: oranges }, { name: "gesture", args: {} }, { name: "playGame", args: { game: "nope" } }]);
    expect(playedGames("kid-a")).toEqual([gameSig(spec(oranges))]);
    expect(playedGames("kid-b")).toEqual([]);
    for (let i = 0; i < 12; i++) rememberGames("kid-a", [{ name: "playGame", args: { ...oranges, title: `Game ${i}`, questions: [{ q: `Question ${i}?`, options: ["a", "b"], answer: 0 }, oranges.questions[1]] } }]);
    expect(playedGames("kid-a")).toHaveLength(8);
    expect(playedGames("kid-a").at(-1)).toMatch(/Game 11/);
  });
  it("broken storage never throws", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } });
    expect(playedGames("k")).toEqual([]);
    expect(() => rememberGames("k", [{ name: "playGame", args: oranges }])).not.toThrow();
  });
});

describe("odd one out", () => {
  it("two different odd-one-out games are not the same game", () => {
    const a = spec({ game: "odd_one_out", title: "Odd one out", questions: [{ options: ["cat", "dog", "car"], answer: 2 }, { options: ["red", "blue", "ten"], answer: 2 }] });
    const b = spec({ game: "odd_one_out", title: "Find it", questions: [{ options: ["apple", "pear", "shoe"], answer: 2 }, { options: ["one", "two", "sky"], answer: 2 }] });
    expect(playedBefore(b, [gameSig(a)])).toBe(false);
    expect(playedBefore(spec({ game: "odd_one_out", title: "Again", questions: [{ options: ["dog", "car", "cat"], answer: 1 }, { options: ["x", "y", "z"], answer: 0 }] }), [gameSig(a)])).toBe(true);
  });
});
