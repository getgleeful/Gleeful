/**
 * learners.avatar: real migrations on real Postgres (PGlite).
 * Run by `npm run mutate`: every weakening of 20261211014936_learner_avatar.sql must turn this red.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { AVATARS } from "@/lib/learner/avatars";

const ROOT = path.resolve(import.meta.dirname, "../..");
const MIGRATIONS = process.env.MIGRATIONS_DIR || path.join(ROOT, "supabase/migrations");
const A = "00000000-0000-4000-8000-0000000000e1";
const B = "00000000-0000-4000-8000-0000000000e2";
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
let idA = "", idB = "";

beforeAll(async () => {
  db = new PGlite();
  await db.exec(fs.readFileSync(path.join(ROOT, "tests/db/supabase-stub.sql"), "utf8"));
  for (const f of fs.readdirSync(MIGRATIONS).filter((x) => x.endsWith(".sql")).sort()) await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), "utf8"));
  await db.query(`insert into auth.users (id, email) values ($1, 'a@e.test'), ($2, 'b@e.test')`, [A, B]);
  idA = (await as<{ id: string }>("authenticated", A, `insert into public.learners (parent_id, nickname, grade) values ($1, 'Kid', 3) returning id`, [A]))[0].id;
  idB = (await as<{ id: string }>("authenticated", B, `insert into public.learners (parent_id, nickname, grade) values ($1, 'Other', 2) returning id`, [B]))[0].id;
}, 60_000);

const set = (uid: string, id: string, avatar: unknown) => as<{ id: string }>("authenticated", uid, `update public.learners set avatar = $2 where id = $1 returning id`, [id, avatar]);
const get = async (id: string) => (await as<{ avatar: string | null }>("service_role", null, `select avatar from public.learners where id = $1`, [id]))[0].avatar;

describe("learners.avatar", () => {
  it("defaults to null; a parent can set every id on the fixed list for their own child, and clear it", async () => {
    expect(await get(idA)).toBeNull();
    for (const a of AVATARS) { expect((await set(A, idA, a.id)).length, a.id).toBe(1); expect(await get(idA)).toBe(a.id); }
    await set(A, idA, null);
    expect(await get(idA)).toBeNull();
  });
  it("anything not on the list is refused: another word, another case, a link, markup, an empty string", async () => {
    for (const bad of ["dragon", "Lion", "lion ", "https://evil.example/x.png", "<img src=x>", "", "../lion", "lion,bear"])
      await refused(set(A, idA, bad), /learners_avatar_check/);
    await refused(as("authenticated", A, `insert into public.learners (parent_id, nickname, grade, avatar) values ($1, 'K', 3, 'dragon')`, [A]), /learners_avatar_check/);
  });
  it("a parent cannot set another family's child's picture, and anon cannot write at all", async () => {
    expect((await set(A, idB, "lion")).length).toBe(0); // row-level security: no row matches
    expect(await get(idB)).toBeNull();
    await refused(as("anon", null, `update public.learners set avatar = 'lion' where id = $1`, [idB]));
  });
  it("the new grant covers only this column: ids, ownership and timestamps still cannot be rewritten", async () => {
    await refused(as("authenticated", A, `update public.learners set parent_id = $2 where id = $1`, [idA, B]), /permission denied/);
    await refused(as("authenticated", A, `update public.learners set created_at = now() where id = $1`, [idA]), /permission denied/);
    await refused(as("authenticated", A, `update public.learners set id = gen_random_uuid() where id = $1`, [idA]), /permission denied/);
  });
});
