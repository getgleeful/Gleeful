import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { AVATARS, avatarSrc, isAvatarId } from "@/lib/learner/avatars";

describe("profile pictures", () => {
  it("the list matches the database check exactly", () => {
    const sql = fs.readFileSync("supabase/migrations/20261211014936_learner_avatar.sql", "utf8");
    const inList = sql.match(/avatar in \(([\s\S]*?)\)\n\);/)![1].match(/'([a-z_]+)'/g)!.map((x) => x.slice(1, -1));
    expect(inList).toEqual(AVATARS.map((a) => a.id));
  });
  it("every picture is one of our shipped, licensed cut-outs and is small", () => {
    const licences = fs.readFileSync("ASSET_LICENSES.md", "utf8");
    const row = licences.split("\n").find((l) => l.includes("Profile pictures (11 Dec 2026)")) ?? "";
    for (const a of AVATARS) {
      expect(row, `licence row names ${a.id}`).toContain(`public/assets/kit/${a.id}.webp`); // the full path, never a bare word
      const f = `public${avatarSrc(a.id)}`;
      expect(fs.existsSync(f), f).toBe(true);
      expect(fs.statSync(f).size, f).toBeLessThanOrEqual(40 * 1024);
    }
    expect(new Set(AVATARS.map((a) => a.id)).size).toBe(AVATARS.length);
  });
  it("only ids on the list are pictures: never a path, a link or other text", () => {
    expect(isAvatarId("lion")).toBe(true);
    for (const bad of ["Lion", "dragon", "../lion", "https://x/y.png", "", null, 3, "lion.webp"]) expect(isAvatarId(bad), String(bad)).toBe(false);
  });
  it("saving a picture re-checks the parent, their permission, the child id and the list on the server", () => {
    const src = fs.readFileSync("src/app/learn/avatarAction.ts", "utf8");
    expect(src.startsWith('"use server";')).toBe(true);
    for (const must of ["CHILD_ID_RE.test(childId)", "isAvatarId(avatar)", "currentParentId(supabase)", "hasCurrentConsent(supabase, parentId)", '.eq("parent_id", parentId)']) expect(src, must).toContain(must);
    expect(src).not.toMatch(/console\./);
  });
});
