import "server-only";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "./parent";
import { toChildInfo, type ChildInfo } from "@/lib/learner/child";

/** Short cache so every turn of a lesson does not read the database. Per warm instance: a renamed child is picked up within CACHE_MS. */
const CACHE_MS = 30_000;
const CACHE_MAX = 2000;
const cache = new Map<string, { at: number; children: ChildInfo[] }>();
export function clearChildrenCache() { cache.clear(); }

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
    const { data, error } = await supabase.from("learners").select("id,nickname,grade,interests").eq("parent_id", who.id).order("created_at", { ascending: true }).limit(8);
    if (error || !Array.isArray(data)) return [];
    const children = data.map((r) => toChildInfo(r as Record<string, unknown>)).filter((c): c is ChildInfo => c !== null);
    if (cache.size >= CACHE_MAX) for (const [k, v] of cache) if (now - v.at >= CACHE_MS) cache.delete(k);
    if (cache.size < CACHE_MAX) cache.set(who.id, { at: now, children });
    return children;
  } catch {
    return [];
  }
}
