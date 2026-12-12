import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { attemptContext, localDay, recordProgress, validTurn, type ProgressDb } from "@/lib/progress/server/record";
import { loadProgress } from "@/lib/progress/server/load";

/** Founder, 12 Dec 2026: lesson progress saved to the account. Review: every dashboard word maps to something measured. */
const SID = "11111111-2222-4333-8444-555555555555", KID = "22222222-2222-4333-8444-555555555555";
const TURN = { sessionId: SID, childId: KID, teacher: "leo" as const, world: "winter", tz: "Asia/Manila" };
const ANSWER = { skill: "science.weather.snow", questionId: "q_snowflake", answerId: "six", correct: true, hintsUsed: 0 };

/** A tiny stand-in for the Supabase client: records calls, answers selects from `rows`, can fail on demand. */
function fake(rows: Record<string, unknown[]> = {}, fail: Record<string, boolean> = {}) {
  const calls: { op: string; table?: string; args?: unknown }[] = [];
  const db = {
    rpc: (name: string, args: unknown) => { calls.push({ op: "rpc", table: name, args }); return Promise.resolve({ error: fail.rpc ? { code: "PGRST202" } : null }); },
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      const chain = () => q;
      Object.assign(q, { select: chain, eq: chain, gte: chain, order: chain, limit: chain,
        insert: (row: unknown) => { calls.push({ op: "insert", table, args: row }); return Promise.resolve({ error: fail[`insert:${table}`] ? { code: "42501" } : null }); },
        then: (res: (v: unknown) => void) => { calls.push({ op: "select", table }); res(fail[`select:${table}`] ? { data: null, error: { code: "42P01" } } : { data: rows[table] ?? [], error: null }); } });
      return q;
    },
  };
  return { calls, client: async () => ({ db, parentId: "parent-1" }) as unknown as ProgressDb };
}
const NOON = () => new Date("2026-12-12T04:00:00Z"); // 12:00 in Manila

describe("another day means another calendar day, in the family's own time zone", () => {
  const now = { sessionId: SID, questionId: "q", at: NOON(), tz: "Asia/Manila" };
  const e = (created_at: string, session_id: string | null = "other", question_id = "q") => ({ created_at, session_id, question_id });
  it("first answer: taught; after a hint: taught", () => {
    expect(attemptContext(0, [], now)).toBe("taught");
    expect(attemptContext(1, [e("2026-12-01T00:00:00Z")], now)).toBe("taught");
  });
  it("a reload two minutes later is a new lesson id but NOT another day (review, 12 Dec)", () => {
    expect(attemptContext(0, [e("2026-12-12T03:58:00Z")], now)).toBe("recheck");
    expect(attemptContext(0, [e("2026-12-11T16:30:00Z")], now)).toBe("recheck"); // 00:30 the same Manila day
  });
  it("an answer on an earlier calendar day makes it a later check", () => {
    expect(attemptContext(0, [e("2026-12-11T15:30:00Z")], now)).toBe("later_check"); // 23:30 the day before in Manila
    expect(attemptContext(0, [e("garbage")], now)).toBe("recheck");
  });
  it("a card answered again in the same lesson is not saved twice", () => {
    expect(attemptContext(0, [e("2026-12-12T03:59:00Z", SID, "q")], now)).toBe("skip");
    expect(attemptContext(0, [e("2026-12-12T03:59:00Z", SID, "another_q")], now)).toBe("recheck");
  });
  it("an unknown time zone falls back to UTC and never throws", () => {
    expect(localDay("2026-12-12T04:00:00Z", "Not/AZone")).toBe("2026-12-12");
    expect(localDay("2026-12-11T17:00:00Z", "Asia/Manila")).toBe("2026-12-12");
    expect(localDay("nope")).toBe("");
  });
});

describe("recordProgress", () => {
  it("a plain turn only moves the lesson row", async () => {
    const f = fake();
    expect(await recordProgress(TURN, {}, { client: f.client })).toBe(true);
    expect(f.calls).toEqual([{ op: "rpc", table: "record_lesson_turn", args: { p_session: SID, p_learner: KID, p_teacher: "leo", p_world: "winter" } }]);
  });
  it("an answer is saved with ids, a flag and a count only, under the signed-in parent", async () => {
    const f = fake({ attempts: [] });
    expect(await recordProgress(TURN, { answer: ANSWER }, { client: f.client, now: NOON })).toBe(true);
    const ins = f.calls.find((c) => c.op === "insert")!;
    expect(ins).toEqual({ op: "insert", table: "attempts", args: { learner_id: KID, parent_id: "parent-1", session_id: SID, skill: "science.weather.snow", question_id: "q_snowflake", answer_id: "six", correct: true, hints_used: 0, context: "taught" } });
  });
  it("the same card again in the same lesson saves nothing more", async () => {
    const f = fake({ attempts: [{ session_id: SID, question_id: "q_snowflake", created_at: "2026-12-12T03:59:00Z" }] });
    expect(await recordProgress(TURN, { answer: ANSWER }, { client: f.client, now: NOON })).toBe(true);
    expect(f.calls.some((c) => c.op === "insert")).toBe(false);
  });
  it("a game score is saved without its name or questions", async () => {
    const f = fake();
    expect(await recordProgress(TURN, { game: { kind: "quiz", score: 2, total: 3 } }, { client: f.client })).toBe(true);
    expect(f.calls.at(-1)).toEqual({ op: "insert", table: "game_results", args: { learner_id: KID, parent_id: "parent-1", session_id: SID, world: "winter", kind: "quiz", score: 2, total: 3 } });
  });
  it("bad values never reach the database", async () => {
    const f = fake();
    expect(await recordProgress({ ...TURN, sessionId: "abc" }, {}, { client: f.client })).toBe(false);
    expect(await recordProgress({ ...TURN, world: "Bad World" }, {}, { client: f.client })).toBe(false);
    expect(f.calls).toHaveLength(0);
    await recordProgress(TURN, { game: { kind: "quiz", score: 4, total: 3 } }, { client: f.client });
    await recordProgress(TURN, { game: { kind: "bingo" as "quiz", score: 1, total: 3 } }, { client: f.client });
    await recordProgress(TURN, { game: { kind: "quiz", score: 1.5, total: 3 } }, { client: f.client });
    await recordProgress(TURN, { answer: { ...ANSWER, skill: "<script>" } }, { client: f.client });
    await recordProgress(TURN, { answer: { ...ANSWER, questionId: "__proto__ x" } }, { client: f.client });
    expect(f.calls.some((c) => c.op === "insert")).toBe(false);
    expect(validTurn({ ...TURN, tz: "x".repeat(65) })).toBe(false);
  });
  it("migration missing, a refused write, no session, a throwing client: false, never a throw", async () => {
    expect(await recordProgress(TURN, {}, { client: fake({}, { rpc: true }).client })).toBe(false);
    const f = fake({}, { rpc: true });
    await recordProgress(TURN, { answer: ANSWER }, { client: f.client });
    expect(f.calls.some((c) => c.op === "insert")).toBe(false); // no lesson row, so nothing points at it
    expect(await recordProgress(TURN, { answer: ANSWER }, { client: fake({}, { "select:attempts": true }).client })).toBe(false);
    expect(await recordProgress(TURN, { answer: ANSWER }, { client: fake({ attempts: [] }, { "insert:attempts": true }).client, now: NOON })).toBe(false);
    expect(await recordProgress(TURN, {}, { client: async () => null })).toBe(false);
    expect(await recordProgress(TURN, {}, { client: async () => { throw new Error("down"); } })).toBe(false);
  });
});

describe("loadProgress", () => {
  const rows = {
    lesson_sessions: [{ id: "s1", learner_id: KID, started_at: "2026-12-12T03:00:00Z", active_seconds: 300, worlds_visited: ["winter"] }, { id: "s2", learner_id: "someone-else", started_at: "2026-12-12T03:00:00Z", active_seconds: 300, worlds_visited: [] }, { id: "s3", learner_id: "__proto__", started_at: "x", active_seconds: 1, worlds_visited: [] }],
    attempts: [{ learner_id: KID, skill: "science.weather.snow", correct: true, hints_used: 0, context: "taught", created_at: "2026-12-12T03:01:00Z", session_id: "s1" }],
    game_results: [{ learner_id: KID, world: "winter", kind: "quiz", score: 2, total: 3, created_at: "2026-12-12T03:02:00Z" }],
  };
  const db = async (r = rows, fail = {}) => (await fake(r, fail).client())!.db as never;
  it("rows are grouped by the children asked for; anything else is dropped", async () => {
    const out = await loadProgress(await db(), "parent-1", [KID]);
    expect(Object.keys(out!)).toEqual([KID]);
    expect(out![KID].sessions).toEqual([{ id: "s1", started_at: "2026-12-12T03:00:00Z", active_seconds: 300, worlds_visited: ["winter"] }]);
    expect(out![KID].attempts).toHaveLength(1);
    expect(out![KID].games).toHaveLength(1);
    expect(({} as Record<string, unknown>).sessions).toBeUndefined(); // no prototype pollution
  });
  it("no children: nothing is read; a missing table (migration not applied): null, never a throw", async () => {
    expect(await loadProgress(await db(), "parent-1", [])).toEqual({});
    expect(await loadProgress(await db(rows, { "select:game_results": true }), "parent-1", [KID])).toBeNull();
    expect(await loadProgress({ from: () => { throw new Error("down"); } } as never, "parent-1", [KID])).toBeNull();
  });
});
