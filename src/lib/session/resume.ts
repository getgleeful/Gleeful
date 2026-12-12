import { WORLDS, type WorldId } from "@/lib/worlds/registry";
import type { TeacherId } from "@/lib/teacher/rig";

/**
 * A page refresh keeps the lesson (founder, 12 Dec 2026: "I was in the snowy world before, it should stay where it was").
 * Kept in THIS TAB only (sessionStorage): the tutor, the place, when the lesson began and the last few lines of the chat.
 * It is gone when the tab closes, when the lesson is ended, or 30 minutes after the last save. Nothing new is sent anywhere:
 * the lines are the same recent lines every AI turn already carries.
 */
export const RESUME_KEY = "gleeful.lesson.v1";
export const RESUME_TTL_MS = 30 * 60_000;
export const RESUME_LINES = 12;
const LINE_MAX = 300;
const ID_OK = /^[A-Za-z0-9_-]{8,64}$/;

export interface SavedLine { role: "child" | "teacher"; text: string }
export interface BrainMemory { sessionId: string; history: SavedLine[] }
export interface SavedLesson {
  v: 1; at: number; child: string | null; teacher: TeacherId; world: WorldId; startedAt: number; lines: SavedLine[]; brain?: BrainMemory;
}

function store(): Storage | null { try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; } }

function lines(raw: unknown, max: number): SavedLine[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedLine[] = [];
  for (const l of raw) {
    if (!l || typeof l !== "object") continue;
    const { role, text } = l as { role?: unknown; text?: unknown };
    if ((role !== "child" && role !== "teacher") || typeof text !== "string" || !text.trim()) continue;
    out.push({ role, text: text.slice(0, LINE_MAX) });
  }
  return out.slice(-max);
}

/** Anything odd in the saved record means "no saved lesson": it is only a convenience, never trusted. */
export function parseSaved(raw: unknown, now: number): SavedLesson | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || typeof r.at !== "number" || typeof r.startedAt !== "number") return null;
  if (!(now - r.at >= 0 && now - r.at < RESUME_TTL_MS) || !(r.startedAt <= r.at)) return null;
  if (r.teacher !== "leo" && r.teacher !== "mia") return null;
  if (typeof r.world !== "string" || !Object.prototype.hasOwnProperty.call(WORLDS, r.world)) return null;
  if (r.child !== null && (typeof r.child !== "string" || !ID_OK.test(r.child))) return null;
  const b = r.brain as { sessionId?: unknown; history?: unknown } | undefined;
  const brain = b && typeof b.sessionId === "string" && ID_OK.test(b.sessionId) ? { sessionId: b.sessionId, history: lines(b.history, 8) } : undefined;
  return { v: 1, at: r.at, child: r.child as string | null, teacher: r.teacher, world: r.world as WorldId, startedAt: r.startedAt, lines: lines(r.lines, RESUME_LINES), ...(brain ? { brain } : {}) };
}

function read(now: number): SavedLesson | null {
  let raw: string | null | undefined;
  try { raw = store()?.getItem(RESUME_KEY); } catch { return null; }
  if (!raw) return null;
  let s: SavedLesson | null = null;
  try { s = parseSaved(JSON.parse(raw), now); } catch {}
  if (!s) { try { store()?.removeItem(RESUME_KEY); } catch {} } // too old or not ours: deleted, not just ignored
  return s;
}

/** The lesson this tab can carry on. With `child` given (an id, or null for a visitor) it must be that child's. */
export function savedLesson(child?: string | null, now = Date.now()): SavedLesson | null {
  const s = read(now);
  if (!s) return null;
  return child === undefined || s.child === child ? s : null;
}

/** The lesson's facts, written when it starts and when it lands somewhere new. */
export function saveLesson(l: Omit<SavedLesson, "v" | "at" | "brain">, now = Date.now()) {
  try {
    const prev = read(now);
    const keep = prev?.brain && prev.child === l.child && prev.startedAt === l.startedAt ? { brain: prev.brain } : {};
    store()?.setItem(RESUME_KEY, JSON.stringify({ ...l, lines: lines(l.lines, RESUME_LINES), ...keep, v: 1, at: now }));
  } catch {}
}

/** Small updates to a lesson that is already saved; a no-op when none is. */
export function patchLesson(p: Partial<Pick<SavedLesson, "world" | "lines" | "brain">>, now = Date.now()) {
  try {
    const prev = read(now);
    if (!prev) return;
    store()?.setItem(RESUME_KEY, JSON.stringify({ ...prev, ...p, ...(p.lines ? { lines: lines(p.lines, RESUME_LINES) } : {}), at: now }));
  } catch {}
}

export function clearLesson() { try { store()?.removeItem(RESUME_KEY); } catch {} staged = null; }

/** Handing the saved recent lines to the brain that is about to be made (taken once, so a fresh lesson never inherits them). */
let staged: BrainMemory | null = null;
export function stageBrainMemory(m: BrainMemory | null) { staged = m; }
export function takeBrainMemory(): BrainMemory | null { const m = staged; staged = null; return m; }

/** What the mic does, said once per tab the first time the mic is used (the start card no longer carries it; founder, 12 Dec 2026). */
export const MIC_FACT = "Gleeful does not record voice. When the mic is on, your browser sends your speech to its own service (Google, Microsoft or Apple) to turn it into text.";
const MIC_TOLD_KEY = "gleeful.mic.told";
let micTold = false;
/** True the first time only (per tab; per page load when storage is blocked). */
export function firstMicUse(): boolean {
  if (micTold) return false;
  micTold = true;
  try { const st = store(); if (st?.getItem(MIC_TOLD_KEY)) return false; st?.setItem(MIC_TOLD_KEY, "1"); } catch {}
  return true;
}
export function resetMicTold() { micTold = false; }

/** The prepared line the tutor says when a lesson carries on (no AI turn). */
export function welcomeBackLine(world: WorldId, childName?: string): string {
  const hi = childName ? `Welcome back, ${childName}!` : "Welcome back!";
  return world === "classroom" ? `${hi} What would you like to ask next?` : `${hi} Here we are again: ${WORLDS[world].title}. What would you like to ask next?`;
}

/**
 * Only a refresh or the Back button carries a lesson on. Opening the lesson page afresh (a link, a typed address) is a new
 * lesson, as it always was: leaving for the parent page and coming back through a link starts at the tutor picker.
 */
export function cameBack(type: string | undefined = navType()): boolean { return type === "reload" || type === "back_forward"; }
function navType(): string | undefined {
  try { return (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type; } catch { return undefined; }
}
