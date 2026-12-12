import { skillLabel, skillStatus, type Attempt } from "@/lib/learner/profile";
import { WORLDS, type WorldId } from "@/lib/worlds/registry";

/**
 * What the parent area shows about one child (founder, 12 Dec 2026: "where a parent can see the child's actual progress").
 * Pure: rows from the family's account in, numbers and plain words out. Days are the viewer's own calendar days
 * (this runs in the parent's browser). Honest by construction: only what was saved is counted, and time is "about".
 */
export interface SessionRow { id: string; started_at: string; active_seconds: number; worlds_visited: string[] }
export interface AttemptRow { skill: string; correct: boolean; hints_used: number; context: "taught" | "recheck" | "later_check"; created_at: string; session_id: string | null }
export interface GameRow { world: string; kind: string; score: number; total: number; created_at: string }
export interface ChildProgress { sessions: SessionRow[]; attempts: AttemptRow[]; games: GameRow[] }

export type TopicStage = 1 | 2 | 3; // 1 still learning · 2 got it in the lesson · 3 remembered on another day
export interface Summary {
  days: { key: string; label: string; minutes: number; today: boolean }[];
  weekMinutes: number; weekLessons: number; daysActive: number;
  allLessons: number; allMinutes: number;
  places: { id: string; title: string; visits: number }[];
  topics: { skill: string; label: string; stage: TopicStage; status: string; detail: string }[];
  answers: { first: number; hint: number; notYet: number; total: number };
  games: { played: number; right: number; asked: number; recent: { what: string; where: string; score: number; total: number; when: string }[] };
  ideas: string[];
  empty: boolean;
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Seconds of activity, safe for odd values. */
const secs = (s: Pick<SessionRow, "active_seconds">) => { const n = Number(s.active_seconds); return Number.isFinite(n) && n > 0 ? Math.min(n, 86400) : 0; };
/** A visit counts as a lesson once it has a minute of activity (a page reload with one message is not a lesson). */
export const isLesson = (s: Pick<SessionRow, "active_seconds">) => secs(s) >= 60;
const mins = (seconds: number) => Math.round(seconds / 60);
const title = (id: unknown) => (typeof id === "string" && Object.hasOwn(WORLDS, id) ? WORLDS[id as WorldId].title : null);

export const GAME_NAMES: Record<string, string> = { quiz: "Quick quiz", true_false: "True or false", odd_one_out: "Odd one out", match: "Matching pairs" };
export const STAGE_LABEL: Record<TopicStage, string> = { 1: "Still learning", 2: "Got it in the lesson", 3: "Remembered on another day" }; // 3 needs a no-hint answer on a later calendar day (record.ts)

/** A friendly first question for a place the child has not visited yet. */
const STARTERS: [WorldId, string][] = [
  ["winter", "Visit the Snowy Town: ask “what is snow like?”"],
  ["market", "Go to the market and share cookies at the bakery"],
  ["ocean", "Dive into the ocean: ask “is a dolphin a fish?”"],
  ["garden", "Hunt for minibeasts in the garden"],
  ["moon", "Fly to the Moon: ask “why do astronauts wear spacesuits?”"],
  ["desert", "See the desert: ask “how do animals keep cool there?”"],
  ["rainforest", "Explore the rainforest, from the floor to the treetops"],
  ["farm", "Visit the farm: ask “what do farm animals give us?”"],
];

export function summarize(p: ChildProgress, now: Date = new Date()): Summary {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today); d.setDate(today.getDate() - (6 - i));
    return { key: dayKey(d), label: DAY[d.getDay()], minutes: 0, today: i === 6 };
  });
  const byKey = new Map(days.map((d) => [d.key, d]));
  let weekLessons = 0, allSeconds = 0, allLessons = 0;
  const daySecs = new Map<string, number>();
  const visits = new Map<string, number>();
  for (const s of p.sessions) {
    const n = secs(s);
    allSeconds += n;
    if (isLesson(s)) allLessons++;
    const when = new Date(s.started_at);
    const k = Number.isNaN(when.getTime()) ? "" : dayKey(when);
    if (byKey.has(k)) { daySecs.set(k, (daySecs.get(k) ?? 0) + n); if (isLesson(s)) weekLessons++; }
    for (const w of new Set(Array.isArray(s.worlds_visited) ? s.worlds_visited : [])) if (w !== "classroom" && title(w)) visits.set(w, (visits.get(w) ?? 0) + 1);
  }
  for (const d of days) d.minutes = mins(daySecs.get(d.key) ?? 0);
  const places = [...visits].map(([id, n]) => ({ id, title: title(id)!, visits: n })).sort((a, b) => b.visits - a.visits || a.title.localeCompare(b.title)).slice(0, 8);

  // Topics: the same honest rules the lesson uses (lib/learner/profile.ts), oldest answer first.
  const ordered = p.attempts.filter((a) => a && typeof a.skill === "string" && typeof a.created_at === "string").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const sessionNo = new Map<string, number>();
  const asAttempts: Attempt[] = ordered.map((a) => {
    const key = a.session_id ?? `none:${a.created_at}`;
    if (!sessionNo.has(key)) sessionNo.set(key, sessionNo.size + 1);
    return { skill: a.skill, questionId: "q", answerId: "a", correct: a.correct, hintsUsed: a.hints_used, context: a.context === "recheck" || a.context === "later_check" ? a.context : "taught", at: a.created_at, session: sessionNo.get(key)! };
  });
  const topics = [...new Set(ordered.map((a) => a.skill))].filter((s) => s !== "story.recall").map((skill) => {
    const st = skillStatus(asAttempts, skill);
    const stage: TopicStage = st.kind === "independent" ? 3 : st.kind === "needs_check" ? 2 : 1;
    return { skill, label: skillLabel(skill), stage, status: STAGE_LABEL[stage], detail: st.kind === "not_seen" ? "" : st.detail.replace("in a later session", "on a later day").replace("a few minutes later", "later the same day") };
  }).sort((a, b) => a.stage - b.stage || a.label.localeCompare(b.label));

  const answers = { first: 0, hint: 0, notYet: 0, total: ordered.length };
  for (const a of ordered) { if (!a.correct) answers.notYet++; else if (a.hints_used > 0) answers.hint++; else answers.first++; }

  const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
  const gamesSorted = p.games.filter((g) => g && typeof g.created_at === "string").map((g) => ({ ...g, score: num(g.score), total: num(g.total) })).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const games = {
    played: gamesSorted.length,
    right: gamesSorted.reduce((n, g) => n + g.score, 0),
    asked: gamesSorted.reduce((n, g) => n + g.total, 0),
    recent: gamesSorted.slice(0, 4).map((g) => ({ what: GAME_NAMES[g.kind] ?? "Quick game", where: title(g.world) ?? "the classroom", score: g.score, total: g.total, when: g.created_at })),
  };

  const ideas: string[] = [];
  for (const t of topics) if (t.stage === 1 && ideas.length < 1) ideas.push(`Come back to “${t.label}”: ask the tutor to explain it again`);
  for (const t of topics) if (t.stage === 2 && ideas.length < 2) ideas.push(`See if “${t.label}” stuck: ask about it again on another day`);
  for (const [w, line] of STARTERS) if (ideas.length < 3 && !visits.has(w)) ideas.push(line);

  return {
    days, weekMinutes: days.reduce((n, d) => n + d.minutes, 0), weekLessons, daysActive: days.filter((d) => d.minutes > 0).length,
    allLessons, allMinutes: mins(allSeconds), places, topics, answers, games, ideas,
    empty: p.sessions.length === 0 && p.attempts.length === 0 && p.games.length === 0,
  };
}

/** "45 min" or "1 h 20 min". */
export function minutesText(m: number): string {
  if (!Number.isFinite(m) || m < 0) return "0 min";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
