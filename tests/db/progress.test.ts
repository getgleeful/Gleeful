/**
 * Lesson progress on the account: real migrations on real Postgres (PGlite).
 * Run by `npm run mutate`: every weakening of 20261212050412_lesson_progress.sql must turn this red.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const MIGRATIONS = process.env.MIGRATIONS_DIR || path.join(ROOT, "supabase/migrations");
const A = "00000000-0000-4000-8000-0000000000f1";
const B = "00000000-0000-4000-8000-0000000000f2";
const S1 = "10000000-0000-4000-8000-000000000001";
const S2 = "10000000-0000-4000-8000-000000000002";
const S3 = "10000000-0000-4000-8000-000000000003";
const SB = "10000000-0000-4000-8000-00000000000b";
let db: PGlite;
type Who = "anon" | "authenticated" | "service_role";
async function as<T = Record<string, unknown>>(role: Who, uid: string | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ""]);
    await tx.query(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
async function refused(p: Promise<unknown>, re?: RegExp) {
  let err: unknown = null;
  try { await p; } catch (e) { err = e; }
  expect(err, "expected the database to refuse").not.toBeNull();
  if (re) expect(String((err as Error).message)).toMatch(re);
}
const TURN = `select public.record_lesson_turn($1, $2, $3, $4)`;
const GAME = `insert into public.game_results (learner_id, parent_id, session_id, world, kind, score, total) values ($1, $2, $3, $4, $5, $6, $7) returning id`;
let kidA = "", kidA2 = "", kidB = "";
type Row = { learner_id: string; parent_id: string; teacher: string; brain: string; active_seconds: number; ended_at: string | null; worlds_visited: string[] };
const row = async (id: string) => (await db.query<Row>(`select * from public.lesson_sessions where id = $1`, [id])).rows[0];

beforeAll(async () => {
  db = new PGlite();
  await db.exec(fs.readFileSync(path.join(ROOT, "tests/db/supabase-stub.sql"), "utf8"));
  for (const f of fs.readdirSync(MIGRATIONS).filter((x) => x.endsWith(".sql")).sort()) await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), "utf8"));
  await db.query(`insert into auth.users (id, email) values ($1, 'a@p.test'), ($2, 'b@p.test')`, [A, B]);
  const kid = async (p: string, n: string) => (await as<{ id: string }>("authenticated", p, `insert into public.learners (parent_id, nickname, grade) values ($1, $2, 3) returning id`, [p, n]))[0].id;
  kidA = await kid(A, "Kid"); kidA2 = await kid(A, "Sib"); kidB = await kid(B, "Other");
}, 60_000);

describe("record_lesson_turn", () => {
  it("the first turn starts the lesson as the signed-in parent; later turns move it on", async () => {
    await as("authenticated", A, TURN, [S1, kidA, "leo", "classroom"]);
    let r = await row(S1);
    expect(r).toMatchObject({ learner_id: kidA, parent_id: A, teacher: "leo", brain: "model", active_seconds: 0, ended_at: null, worlds_visited: ["classroom"] });
    await db.query(`update public.lesson_sessions set started_at = now() - interval '30 seconds' where id = $1`, [S1]);
    await as("authenticated", A, TURN, [S1, kidA, "leo", "garden"]);
    r = await row(S1);
    expect(r.active_seconds).toBeGreaterThanOrEqual(29);
    expect(r.active_seconds).toBeLessThanOrEqual(32);
    expect(r.ended_at).not.toBeNull();
    expect(r.worlds_visited).toEqual(["classroom", "garden"]);
    await as("authenticated", A, TURN, [S1, kidA, "leo", "garden"]);
    expect((await row(S1)).worlds_visited).toEqual(["classroom", "garden"]); // no duplicates
  });
  it("a long gap (tab left open) adds at most 120 seconds", async () => {
    const before = (await row(S1)).active_seconds;
    await db.query(`update public.lesson_sessions set started_at = now() - interval '5 hours', ended_at = now() - interval '4 hours' where id = $1`, [S1]);
    await as("authenticated", A, TURN, [S1, kidA, "leo", "garden"]);
    expect((await row(S1)).active_seconds).toBe(before + 120);
  });
  it("another family cannot touch this lesson, even knowing its id", async () => {
    const before = await row(S1);
    await refused(as("authenticated", B, TURN, [S1, kidB, "mia", "ocean"]));
    await refused(as("authenticated", B, TURN, [S1, kidA, "mia", "ocean"]));
    expect(await row(S1)).toEqual(before);
  });
  it("a lesson cannot be started for another family's child, or moved to a sibling", async () => {
    await refused(as("authenticated", A, TURN, [S2, kidB, "leo", "classroom"]));
    expect(await row(S2)).toBeUndefined();
    await refused(as("authenticated", A, TURN, [S1, kidA2, "leo", "classroom"]), /does not belong/);
    expect((await row(S1)).learner_id).toBe(kidA);
  });
  it("nobody signed out can record, and bad values are refused", async () => {
    await refused(as("anon", null, TURN, [S2, kidA, "leo", "classroom"]));
    await refused(as("authenticated", A, TURN, [S2, kidA, "leo", "Not A World!"]), /bad world/);
    await refused(as("authenticated", A, TURN, [S2, kidA, "bob", "classroom"]));
    await refused(as("authenticated", A, TURN, [S2, kidA, "leo", null]), /bad world/); // NULL !~ pattern is NULL, not true (tester, 12 Dec)
    await refused(as("authenticated", A, TURN, [S1, kidA, "leo", null]), /bad world/);
    expect((await row(S1)).worlds_visited).not.toContain(null);
    expect(await row(S2)).toBeUndefined();
  });
  it("the parent can only change the columns meant for it", async () => {
    await as("authenticated", A, `update public.lesson_sessions set active_seconds = 5 where id = $1`, [S1]);
    await refused(as("authenticated", A, `update public.lesson_sessions set active_seconds = 90000 where id = $1`, [S1]));
    await refused(as("authenticated", A, `update public.lesson_sessions set teacher = 'mia' where id = $1`, [S1]), /permission denied/);
    await refused(as("authenticated", A, `update public.lesson_sessions set started_at = now() where id = $1`, [S1]), /permission denied/);
  });
});

describe("game_results", () => {
  let id = 0;
  it("a parent saves and reads their own child's score", async () => {
    id = (await as<{ id: number }>("authenticated", A, GAME, [kidA, A, S1, "market", "quiz", 2, 3]))[0].id;
    const rows = await as<{ score: number; total: number; created_at: string }>("authenticated", A, `select * from public.game_results`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ score: 2, total: 3 });
  });
  it("the time is the database's, whatever the client sends", async () => {
    const r = await as<{ created_at: string }>("authenticated", A, `insert into public.game_results (learner_id, parent_id, world, kind, score, total, created_at) values ($1, $2, 'market', 'match', 1, 2, '2001-01-01') returning created_at`, [kidA, A]);
    expect(new Date(r[0].created_at).getFullYear()).toBeGreaterThan(2020);
  });
  it("another family sees nothing and cannot add, change or delete", async () => {
    expect(await as("authenticated", B, `select * from public.game_results`)).toHaveLength(0);
    // No RETURNING here: a refused read-back must not be what stops the insert.
    const PLAIN = `insert into public.game_results (learner_id, parent_id, world, kind, score, total) values ($1, $2, 'market', 'quiz', 3, 3)`;
    await refused(as("authenticated", B, PLAIN, [kidA, A]), /row-level security/);
    await refused(as("authenticated", B, PLAIN, [kidA, B]));
    expect((await db.query(`select 1 from public.game_results`)).rows.length).toBe(2);
    await refused(as("authenticated", B, GAME, [kidB, B, S1, "market", "quiz", 3, 3])); // another family's lesson id
    await as("authenticated", B, `delete from public.game_results`);
    expect((await db.query(`select 1 from public.game_results`)).rows.length).toBe(2);
  });
  it("signed-out visitors have no access at all", async () => {
    await refused(as("anon", null, `select * from public.game_results`), /permission denied/);
    await refused(as("anon", null, GAME, [kidA, A, null, "market", "quiz", 1, 1]), /permission denied/);
  });
  it("scores are append-only and must make sense", async () => {
    await refused(as("authenticated", A, `update public.game_results set score = 3 where id = $1`, [id]), /permission denied/);
    await refused(as("authenticated", A, GAME, [kidA, A, null, "market", "quiz", 4, 3]));
    await refused(as("authenticated", A, GAME, [kidA, A, null, "market", "quiz", 0, 0]));
    await refused(as("authenticated", A, GAME, [kidA, A, null, "market", "quiz", 1, 11]));
    await refused(as("authenticated", A, GAME, [kidA, A, null, "market", "quiz", -1, 3]));
    await refused(as("authenticated", A, GAME, [kidA, A, null, "market", "bingo", 1, 3]));
    await refused(as("authenticated", A, GAME, [kidA, A, null, "<b>", "quiz", 1, 3]));
    await refused(as("authenticated", A, `select nextval('public.game_results_id_seq')`), /permission denied/);
  });
  it("deleting a lesson keeps the score; deleting the child deletes everything", async () => {
    await as("authenticated", A, TURN, [S3, kidA2, "mia", "ocean"]);
    await as("authenticated", A, GAME, [kidA2, A, S3, "ocean", "true_false", 1, 2]);
    await as("authenticated", A, `delete from public.lesson_sessions where id = $1`, [S3]);
    expect((await db.query<{ session_id: string | null }>(`select session_id from public.game_results where learner_id = $1`, [kidA2])).rows).toEqual([{ session_id: null }]);
    await as("authenticated", A, `delete from public.learners where id = $1`, [kidA2]);
    expect((await db.query(`select 1 from public.game_results where learner_id = $1`, [kidA2])).rows).toHaveLength(0);
  });
  it("B's own lesson works and stays B's", async () => {
    await as("authenticated", B, TURN, [SB, kidB, "mia", "moon"]);
    expect(await as("authenticated", A, `select * from public.lesson_sessions where id = $1`, [SB])).toHaveLength(0);
  });
});
