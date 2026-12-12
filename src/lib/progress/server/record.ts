import "server-only";
import { createServerSupabase, type ServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "@/lib/auth/parent";
import { CHILD_ID_RE } from "@/lib/learner/child";
import { GAME_KINDS, type GameKind } from "@/lib/game/spec";

/**
 * Lesson progress saved to the family's account (founder, 12 Dec 2026). Written AS the signed-in parent, so row-level
 * security and the foreign keys decide what is allowed; there is no secret key here. Only ids, counts and times are
 * saved: never what the child typed and never the tutor's words.
 *
 * Best effort: a lesson must never fail or slow down because a progress row could not be written. Every function
 * resolves to true (saved) or false (not saved) and never throws.
 */
/** `tz` is the browser's time zone name (IANA), used only to tell "another day" from "later the same day". */
export interface TurnMark { sessionId: string; childId: string; teacher: "leo" | "mia"; world: string; tz?: string }
export interface AnswerMark { skill: string; questionId: string; answerId: string; correct: boolean; hintsUsed: number }
export interface GameMark { kind: GameKind; score: number; total: number }

const WORLD_RE = /^[a-z_]{1,24}$/;
const SNAKE = /^[a-z0-9_]{1,64}$/;
const SKILL = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,3}$/;
const DEADLINE_MS = 2500;

/** Never wait long for the database: the reply matters more than the record. */
function soon<T>(p: PromiseLike<T>, ms = DEADLINE_MS): Promise<T | null> {
  return Promise.race([Promise.resolve(p), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

export function validTurn(t: TurnMark): boolean {
  return CHILD_ID_RE.test(t.sessionId) && CHILD_ID_RE.test(t.childId) && (t.teacher === "leo" || t.teacher === "mia") && WORLD_RE.test(t.world) && (t.tz === undefined || (typeof t.tz === "string" && t.tz.length <= 64));
}

/** The calendar day of an instant in the family's own time zone ("2026-12-12"); UTC when the zone name is unknown. */
export function localDay(at: Date | string, tz?: string): string {
  const d = typeof at === "string" ? new Date(at) : at;
  if (Number.isNaN(d.getTime())) return "";
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(d); }
  catch { return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(d); }
}

export interface Earlier { session_id: string | null; question_id: string; created_at: string }
/**
 * taught: during the lesson · recheck: no-hint, the same day · later_check: no-hint, on a LATER calendar day than an earlier
 * answer (the only proof of remembering; review, 12 Dec 2026: a reload is a new lesson id, so the id alone proves nothing).
 * `skip`: this lesson already has a saved answer for this question (a re-tapped card), so nothing more is saved.
 */
export function attemptContext(hintsUsed: number, earlier: Earlier[], now: { sessionId: string; questionId: string; at: Date; tz?: string }): "taught" | "recheck" | "later_check" | "skip" {
  if (earlier.some((e) => e.session_id === now.sessionId && e.question_id === now.questionId)) return "skip";
  if (hintsUsed > 0 || earlier.length === 0) return "taught";
  const today = localDay(now.at, now.tz);
  return earlier.some((e) => { const day = localDay(e.created_at, now.tz); return day !== "" && day < today; }) ? "later_check" : "recheck";
}

/** The database client acting as the signed-in parent. Tests pass their own. */
export interface ProgressDb { db: Pick<ServerSupabase, "rpc" | "from">; parentId: string }
async function client(): Promise<ProgressDb | null> {
  const db = await createServerSupabase();
  if (!db) return null;
  const who = await currentParent(db);
  return who ? { db, parentId: who.id } : null;
}

/**
 * The lesson row: start it on the first turn, move it on after that (time, place). Called at the start of every turn.
 * With `extra`, also saves an answer to a prepared question or a quick-game score; the handler calls that only once the
 * tutor's reply exists (like the browser does), so a failed turn that the child repeats is not saved twice.
 */
export async function recordProgress(t: TurnMark, extra: { answer?: AnswerMark; game?: GameMark } = {}, deps: { client?: () => Promise<ProgressDb | null>; now?: () => Date } = {}): Promise<boolean> {
  try {
    if (!validTurn(t)) return false;
    const c = await soon((deps.client ?? client)());
    if (!c) return false;
    const turn = await soon(c.db.rpc("record_lesson_turn", { p_session: t.sessionId, p_learner: t.childId, p_teacher: t.teacher, p_world: t.world }));
    if (!turn || turn.error) return false;
    const a = extra.answer;
    if (a && SKILL.test(a.skill) && a.skill.length <= 80 && SNAKE.test(a.questionId) && SNAKE.test(a.answerId) && Number.isInteger(a.hintsUsed) && a.hintsUsed >= 0 && a.hintsUsed <= 20) {
      const before = await soon(c.db.from("attempts").select("session_id,question_id,created_at").eq("learner_id", t.childId).eq("skill", a.skill).order("created_at", { ascending: false }).limit(50));
      if (!before || before.error) return false;
      const context = attemptContext(a.hintsUsed, (before.data ?? []) as Earlier[], { sessionId: t.sessionId, questionId: a.questionId, at: (deps.now ?? (() => new Date()))(), tz: t.tz });
      if (context !== "skip") {
        const ins = await soon(c.db.from("attempts").insert({ learner_id: t.childId, parent_id: c.parentId, session_id: t.sessionId, skill: a.skill, question_id: a.questionId, answer_id: a.answerId, correct: a.correct, hints_used: a.hintsUsed, context }));
        if (!ins || ins.error) return false;
      }
    }
    const g = extra.game;
    if (g && (GAME_KINDS as readonly string[]).includes(g.kind) && Number.isInteger(g.score) && Number.isInteger(g.total) && g.total >= 1 && g.total <= 10 && g.score >= 0 && g.score <= g.total) {
      const ins = await soon(c.db.from("game_results").insert({ learner_id: t.childId, parent_id: c.parentId, session_id: t.sessionId, world: t.world, kind: g.kind, score: g.score, total: g.total }));
      if (!ins || ins.error) return false;
    }
    return true;
  } catch {
    return false;
  }
}
