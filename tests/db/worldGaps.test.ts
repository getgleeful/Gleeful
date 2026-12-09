/**
 * "Worlds to build next" (20261209092805_world_gaps.sql) on real Postgres (PGlite). `npm run mutate` runs this file
 * against deliberately weakened copies of the migration and of the INSERT; every weakening must turn it red.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { GAP_MAX_LABELS, WORLD_GAP_TOP_SQL as GAP_TOP_SQL, WORLD_GAP_UPSERT_SQL as GAP_UPSERT_SQL } from "@/lib/kit/gapsSql";

const ROOT = path.resolve(import.meta.dirname, "../..");
const MIGRATIONS = process.env.MIGRATIONS_DIR || path.join(ROOT, "supabase/migrations");
let db: PGlite;
type Who = "anon" | "authenticated" | "billing_writer";
async function as<T = Record<string, unknown>>(role: Who, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => { await tx.query(`set local role ${role}`); return (await tx.query<T>(sql, params)).rows; });
}
async function refused(p: Promise<unknown>, re?: RegExp) {
  let err: unknown = null;
  try { await p; } catch (e) { err = e; }
  expect(err, "expected the database to refuse").not.toBeNull();
  if (re) expect(String((err as Error).message)).toMatch(re);
}
const note = (label: string) => as("billing_writer", GAP_UPSERT_SQL, [label]);
const rows = () => db.query<{ label: string; asks: number }>(`select label, asks from public.world_gaps order by label`).then((r) => r.rows);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(fs.readFileSync(path.join(ROOT, "tests/db/supabase-stub.sql"), "utf8"));
  for (const f of fs.readdirSync(MIGRATIONS).filter((x) => x.endsWith(".sql")).sort()) await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), "utf8"));
}, 60_000);
beforeEach(() => db.exec(`truncate public.world_gaps`));

describe("world_gaps: the browser roles get nothing", () => {
  for (const role of ["anon", "authenticated"] as const) {
    it(`${role} cannot read, add, change or delete`, async () => {
      await note("dog");
      await refused(as(role, `select * from public.world_gaps`), /permission denied/);
      await refused(as(role, `insert into public.world_gaps (label) values ('cat')`), /permission denied/);
      await refused(as(role, `update public.world_gaps set asks = 99`), /permission denied/);
      await refused(as(role, `delete from public.world_gaps`), /permission denied/);
    });
  }
  it("row-level security is on", async () => {
    const r = await db.query<{ relrowsecurity: boolean }>(`select relrowsecurity from pg_class where relname = 'world_gaps' and relkind = 'r'`);
    expect(r.rows[0].relrowsecurity).toBe(true);
  });
});

describe("world_gaps: the server role counts, and nothing more", () => {
  it("a new thing is added once, and asked again it is counted", async () => {
    await note("dog"); await note("dog"); await note("toy car");
    expect(await rows()).toEqual([{ label: "dog", asks: 2 }, { label: "toy car", asks: 1 }]);
    const top = await as<{ label: string; asks: number }>("billing_writer", GAP_TOP_SQL, [10]);
    expect(top.map((r) => r.label)).toEqual(["dog", "toy car"]);
  });
  it("the server role cannot delete, rename a thing or rewrite when it was first asked", async () => {
    await note("dog");
    await refused(as("billing_writer", `delete from public.world_gaps`), /permission denied/);
    await refused(as("billing_writer", `update public.world_gaps set label = 'cat'`), /permission denied/);
    await refused(as("billing_writer", `update public.world_gaps set first_at = now() - interval '1 year'`), /permission denied/);
    await refused(as("billing_writer", `truncate public.world_gaps`), /permission denied|must be owner/);
  });
});

describe("world_gaps: privacy by shape", () => {
  it("has no column that could say who asked", async () => {
    const cols = (await db.query<{ column_name: string }>(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'world_gaps' order by 1`)).rows.map((r) => r.column_name);
    expect(cols).toEqual(["asks", "first_at", "label", "last_at"]);
  });
  it("only a short lower-case object name fits: no sentence, digits, symbols, e-mail, capitals or long text", async () => {
    for (const bad of ["", "a", "Dog", "dog 2", "my name is gaddi santos", "a@b.co", "dog's", "dog\nrock", "x".repeat(21), "one two three four", " dog", "dog ", "dog  rock", "niño", "<b>dog</b>", "09171234567"])
      await refused(note(bad), /violates check constraint|null value/);
    expect(await rows()).toEqual([]);
  });
  it("a count below one is refused", async () => {
    await refused(db.query(`insert into public.world_gaps (label, asks) values ('dog', 0)`), /violates check constraint/);
  });
});

describe("world_gaps: the list cannot grow without limit", () => {
  it(`stops taking new things at ${GAP_MAX_LABELS}, but keeps counting the known ones`, async () => {
    // Fill the list to the cap with generated labels (letters only), straight as the owner.
    await db.exec(`insert into public.world_gaps (label) select 'x' || translate(lpad(i::text, 6, '0'), '0123456789', 'abcdefghij') from generate_series(1, ${GAP_MAX_LABELS}) i`);
    await note("dog");
    expect(Number((await db.query<{ n: number }>(`select count(*)::int as n from public.world_gaps`)).rows[0].n)).toBe(GAP_MAX_LABELS);
    expect((await db.query(`select 1 from public.world_gaps where label = 'dog'`)).rows.length).toBe(0);
    await note("xaaaaab");
    expect((await db.query<{ asks: number }>(`select asks from public.world_gaps where label = 'xaaaaab'`)).rows[0].asks).toBe(2);
  }, 60_000);
});
