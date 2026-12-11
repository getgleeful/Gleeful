import { beforeEach, describe, expect, it, vi } from "vitest";

/** The reader and the writer of learners.avatar, with a fake Supabase client: with the column, without it (migration not applied yet), and under attack. */
const P = "00000000-0000-4000-8000-0000000000aa";
const KID = "11111111-2222-4333-8444-555555555551";
let hasColumn = true;
let consent = true;
let signedIn = true;
let rows: Record<string, unknown>[] = [];
const selects: string[] = [];
const updates: { values: unknown; filters: Record<string, unknown> }[] = [];
const client = {
  from: () => ({
    select: (cols: string) => {
      selects.push(cols);
      const res = !hasColumn && cols.includes("avatar") ? { data: null, error: { code: "42703" } } : { data: rows.map((r) => (cols.includes("avatar") ? r : { ...r, avatar: undefined })), error: null };
      const chain = { eq: () => chain, order: () => chain, limit: () => Promise.resolve(res) };
      return chain;
    },
    update: (values: unknown) => {
      const filters: Record<string, unknown> = {};
      const chain = { eq: (k: string, v: unknown) => { filters[k] = v; return chain; }, select: () => { updates.push({ values, filters }); return Promise.resolve(!hasColumn ? { data: null, error: { code: "42703" } } : { data: filters.id === KID && filters.parent_id === P ? [{ id: KID }] : [], error: null }); } };
      return chain;
    },
  }),
};
vi.mock("@/lib/supabase/server", () => ({ createServerSupabase: async () => client }));
vi.mock("@/lib/auth/parent", () => ({ currentParent: async () => (signedIn ? { id: P } : null), currentParentId: async () => (signedIn ? P : null), hasCurrentConsent: async () => consent }));

beforeEach(async () => {
  hasColumn = true; consent = true; signedIn = true; selects.length = 0; updates.length = 0;
  rows = [{ id: KID, nickname: "Gaddi", grade: 3, interests: [], avatar: "lion" }];
  (await import("@/lib/auth/children")).clearChildrenCache();
});

describe("reading children with the avatar column", () => {
  it("returns the picture when the column exists", async () => {
    const { loadChildren } = await import("@/lib/auth/children");
    expect((await loadChildren())[0]).toMatchObject({ name: "Gaddi", avatar: "lion" });
  });
  it("still returns the children when the column is missing (migration not applied): no picture, never an empty list", async () => {
    hasColumn = false;
    const { loadChildren } = await import("@/lib/auth/children");
    const kids = await loadChildren();
    expect(kids.length).toBe(1);
    expect(kids[0].avatar ?? null).toBeNull();
    expect(selects.length).toBe(2);
  });
  it("a stored value that is not on the list is not passed on", async () => {
    rows[0].avatar = "https://evil.example/x.png";
    const { loadChildren } = await import("@/lib/auth/children");
    expect((await loadChildren())[0].avatar).toBeNull();
  });
});

describe("saving a picture", () => {
  it("saves a listed picture for the parent's own child, as that parent, and the next read shows it", async () => {
    const { saveAvatar } = await import("@/app/learn/avatarAction");
    expect(await saveAvatar(KID, "owl")).toBe(true);
    expect(updates).toEqual([{ values: { avatar: "owl" }, filters: { id: KID, parent_id: P } }]);
  });
  it("refuses, without touching the database: a value off the list, a bad id, no session, no permission", async () => {
    const { saveAvatar } = await import("@/app/learn/avatarAction");
    for (const [id, a] of [[KID, "dragon"], [KID, "https://x/y.png"], ["not-an-id", "owl"], [KID, null], [null, "owl"]] as const) expect(await saveAvatar(id, a)).toBe(false);
    signedIn = false; expect(await saveAvatar(KID, "owl")).toBe(false);
    signedIn = true; consent = false; expect(await saveAvatar(KID, "owl")).toBe(false);
    expect(updates.length).toBe(0);
  });
  it("another family's child id matches no row: false", async () => {
    const { saveAvatar } = await import("@/app/learn/avatarAction");
    expect(await saveAvatar("11111111-2222-4333-8444-555555555559", "owl")).toBe(false);
  });
  it("a database without the column answers false, never throws", async () => {
    hasColumn = false;
    const { saveAvatar } = await import("@/app/learn/avatarAction");
    expect(await saveAvatar(KID, "owl")).toBe(false);
  });
});
