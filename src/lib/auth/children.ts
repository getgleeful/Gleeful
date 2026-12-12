import "server-only";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "./parent";
import { toChildInfo, type ChildInfo } from "@/lib/learner/child";

/** Short cache so every turn of a lesson does not read the database. Per warm instance: a renamed child is picked up within CACHE_MS. */
const CACHE_MS = 30_000;
const CACHE_MAX = 2000;
const cache = new Map<string, { at: number; children: ChildInfo[] }>();
export function clearChildrenCache() { cache.clear(); }
/** After a parent's own change (an avatar pick), so the next read shows it. */
export function forgetChildren(parentId: string) { cache.delete(parentId); }

/**
 * The signed-in parent's children, read AS the parent (row-level security does the filtering; the explicit
 * parent_id filter is belt and braces). Not signed in, no accounts, or any database error = an empty list:
 * the tutor then simply uses no name. Never throws.
 */
export async function loadChildren(now: number = Date.now()): Promise<ChildInfo[]> {
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return [];
    const who = await currentParent(supabase);
    if (!who) return [];
    const hit = cache.get(who.id);
    if (hit && now - hit.at < CACHE_MS) return hit.children;
    const read = (cols: string) => supabase.from("learners").select(cols).eq("parent_id", who.id).order("created_at", { ascending: true }).limit(8);
    let { data, error } = await read("id,nickname,grade,interests,avatar,language");
    // The avatar column is new (11 Dec 2026). If this database does not have it yet, the lesson must still know the children:
    // read again without it (profiles then show the first letter).
    if (error && (error as { code?: unknown }).code === "42703") ({ data, error } = await read("id,nickname,grade,interests")); // 42703 = column missing; any other error stays an error
    if (error || !Array.isArray(data)) return [];
    const children = (data as unknown[]).map((r) => toChildInfo(r as Record<string, unknown>)).filter((c): c is ChildInfo => c !== null);
    if (cache.size >= CACHE_MAX) for (const [k, v] of cache) if (now - v.at >= CACHE_MS) cache.delete(k);
    if (cache.size < CACHE_MAX) cache.set(who.id, { at: now, children });
    return children;
  } catch {
    return [];
  }
}
