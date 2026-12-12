/**
 * Learner evidence: types and the honest status rule. Storage is in store.ts.
 * We record observations (what happened), never fixed labels.
 */
import type { TeacherId } from "@/lib/teacher/rig";

export interface Attempt {
  skill: string;
  questionId: string;
  answerId: string;
  correct: boolean;
  hintsUsed: number;
  /**
   * "taught" = during the lesson, right after an explanation.
   * "recheck" = no-hint check in the SAME session (minutes later). Not retention.
   * "later_check" = no-hint check in a LATER session. The only evidence of independence.
   */
  context: "taught" | "recheck" | "later_check";
  /** Session number when it happened (1 = first ever). */
  session?: number;
  /** Id of the lesson session (uuid), the future lesson_sessions.id. */
  sessionId?: string;
  at: string;
}

export interface LearnerProfile {
  version: 1;
  learnerId: string;
  teacher: TeacherId | null;
  sessions: number;
  attempts: Attempt[];
}

export const emptyProfile = (): LearnerProfile => ({ version: 1, learnerId: "demo-child", teacher: null, sessions: 0, attempts: [] });

export type SkillStatus =
  | { kind: "not_seen" }
  | { kind: "learning"; detail: string }
  | { kind: "needs_check"; detail: string }
  | { kind: "independent"; detail: string };

/** Honest one-line status. One assisted correct answer is NOT mastery. */
export function skillStatus(attempts: Attempt[], skill: string): SkillStatus {
  const a = attempts.filter((x) => x.skill === skill);
  if (!a.length) return { kind: "not_seen" };
  const later = a.filter((x) => x.context === "later_check");
  const lastLater = later[later.length - 1];
  if (lastLater?.correct) return { kind: "independent", detail: "Answered correctly in a later session, with no hints." };
  if (lastLater && !lastLater.correct) return { kind: "learning", detail: "Missed the no-hint check in a later session; worth revisiting." };
  const re = a.filter((x) => x.context === "recheck");
  const lastRe = re[re.length - 1];
  if (lastRe?.correct) return { kind: "needs_check", detail: "Right again a few minutes later with no hints. Not yet checked on another day." };
  if (lastRe && !lastRe.correct) return { kind: "learning", detail: "Missed the no-hint check a few minutes later; worth revisiting." };
  const taught = a.filter((x) => x.context === "taught");
  const last = taught[taught.length - 1];
  if (last.correct)
    return { kind: "needs_check", detail: last.hintsUsed ? `Got it right after ${last.hintsUsed} hint${last.hintsUsed > 1 ? "s" : ""}. Not yet checked without help.` : "Got it right first try during the lesson. Not yet checked later without help." };
  return { kind: "learning", detail: "Did not get it during the lesson; the answer was explained." };
}

export const SKILL_LABELS: ReadonlyMap<string, string> = new Map([
  ["science.mars.red_color", "Why Mars looks red"],
  ["math.division.equal_share", "Sharing equally (division)"],
  ["story.recall", "Remembering a story we heard"],
  ["science.space.moon", "The Moon"],
  ["science.weather.snow", "Snow and snowflakes"],
  ["gmrc.safety.crossing", "Crossing the street safely"],
  ["science.lifecycles.butterfly", "How a butterfly grows"],
  ["science.habitats.amazon", "The Amazon rainforest"],
  ["science.habitats.rainforest_layers", "Layers of the rainforest"],
  ["science.animals.farm_products", "What farm animals give us"],
  ["science.animals.ocean_mammals", "Sea animals that are mammals"],
  ["geography.biomes.desert", "Deserts"],
  ["geography.landforms.island", "Islands"],
  ["geography.communities.urban_rural", "City and countryside"],
]);
/** Safe for any string, including "__proto__" or "constructor". */
/** A parent never sees a code like "science.space.moon": an unknown skill is shown by its last word ("Moon"). */
export const skillLabel = (skill: string): string => {
  const known = SKILL_LABELS.get(skill);
  if (known) return known;
  const last = (skill.split(".").pop() ?? "").replace(/_/g, " ").trim();
  return last ? last.charAt(0).toUpperCase() + last.slice(1) : "A lesson topic";
};
