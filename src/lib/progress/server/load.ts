import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import type { AttemptRow, ChildProgress, GameRow, SessionRow } from "../summary";

/**
 * A family's saved lesson progress for the parent area, read AS the parent (row-level security filters; the parent_id
 * filter is belt and braces). The last 90 days. Any database error (for example the migration not applied yet) is
 * `null`: the page then says progress is not ready, never a raw database message.
 */
export type ProgressByChild = Record<string, ChildProgress>;
const DAYS = 90;

export async function loadProgress(supabase: ServerSupabase, parentId: string, learnerIds: string[], now: number = Date.now()): Promise<ProgressByChild | null> {
  try {
    const out: ProgressByChild = Object.fromEntries(learnerIds.map((id) => [id, { sessions: [], attempts: [], games: [] }]));
    if (!learnerIds.length) return out;
    const since = new Date(now - DAYS * 86_400_000).toISOString();
    const [sessions, attempts, games] = await Promise.all([
      supabase.from("lesson_sessions").select("id,learner_id,started_at,active_seconds,worlds_visited").eq("parent_id", parentId).gte("started_at", since).order("started_at", { ascending: false }).limit(1000),
      supabase.from("attempts").select("learner_id,skill,correct,hints_used,context,created_at,session_id").eq("parent_id", parentId).gte("created_at", since).order("created_at", { ascending: false }).limit(2000),
      supabase.from("game_results").select("learner_id,world,kind,score,total,created_at").eq("parent_id", parentId).gte("created_at", since).order("created_at", { ascending: false }).limit(1000),
    ]);
    if (sessions.error || attempts.error || games.error) return null;
    const put = <K extends keyof ChildProgress>(rows: unknown[] | null, key: K) => {
      for (const r of (rows ?? []) as (Record<string, unknown> & { learner_id: string })[]) {
        const bucket = Object.hasOwn(out, r.learner_id) ? out[r.learner_id] : undefined;
        if (!bucket) continue;
        const { learner_id: _drop, ...rest } = r;
        void _drop;
        (bucket[key] as unknown[]).push(rest);
      }
    };
    put(sessions.data, "sessions"); put(attempts.data, "attempts"); put(games.data, "games");
    return out;
  } catch {
    return null;
  }
}
export type { SessionRow, AttemptRow, GameRow };
