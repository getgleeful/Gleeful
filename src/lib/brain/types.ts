/**
 * The "brain" decides what the teacher says and does next. It only ever
 * returns words + validated semantic actions. Today: ScriptedBrain (a
 * deterministic lesson, NOT AI). Next: a Claude-API brain behind the same
 * interface, called from a server route so the key never reaches the browser.
 */
import type { WorldId } from "@/lib/worlds/registry";
import type { LearnerProfile } from "@/lib/learner/profile";
import type { TeacherId } from "@/lib/teacher/rig";
import type { LearnStory } from "@/lib/learn/story";

export type BrainInput =
  | { kind: "text"; text: string }
  | { kind: "session_start" }
  | { kind: "transit_cruise"; to: WorldId }
  | { kind: "world_ready"; world: WorldId }
  | { kind: "tap"; target: string }
  | { kind: "choice"; id: string; label: string }
  | { kind: "answer"; questionId: string; optionId: string }
  /** The child set a teaching widget (number line / fraction bars). `target` is what the brain asked for, if anything. */
  | { kind: "widget"; widget: "number_line" | "fraction_bars"; value: string; target?: string }
  /**
   * The child finished a move on the show table (src/lib/kit/spec.ts). `value` is what they say (how many they counted, how many
   * each group got); `expect` is the right number, worked out by the app from the tutor's own spec; `tries` counts wrong tries
   * (sort). Words are the labels the tutor chose, re-validated on the server.
   */
  | { kind: "kit"; move: "count" | "share" | "sort"; thing: string; value: number; expect: number; groups?: number; left?: number; tries?: number; bins?: string[] }
  /** The child went quiet (Stop, failed mic) with nothing on screen: give one short nudge. */
  /**
   * The child finished a quick game (src/lib/game/spec.ts). The app ran it and marked it from the tutor's own spec: `score` answers
   * right on the first try out of `total`, `tries` wrong taps in all. `title` is the tutor's own short title, re-validated on the server.
   */
  | { kind: "game"; game: "quiz" | "true_false" | "odd_one_out" | "match"; title: string; score: number; total: number; tries: number }
  | { kind: "resume" }
  /** "Yes, tell me more" at a story pause (a normal turn). */
  | { kind: "more"; topic: string };

export interface Action { name: string; args: Record<string, unknown> }
export interface Segment { say: string; actions?: Action[] }
export interface BrainReply { segments: Segment[]; /** Story mode (validated again in the browser). */ story?: LearnStory }

export interface BrainContext {
  world: WorldId | "transit";
  teacher: TeacherId;
  teacherName: string;
  /** The child's first name from the parent's saved profile (never from the lesson), when a signed-in parent's child is learning. */
  childName?: string;
  profile: LearnerProfile;
  /** The AI tutor is answering this lesson, so the opening topic buttons may offer any starter (lib/brain/starters.ts). */
  aiStarters?: boolean;
  /** Session number (1 = first ever). Lets a brain tell "a few minutes later" from "another day". */
  session: number;
  /** The child's lesson language when it is not English (languages.ts): the prepared English hello is skipped so the tutor greets in that language. */
  language?: string;
  record(attempt: Omit<LearnerProfile["attempts"][number], "at" | "session">): void;
}

export interface Brain {
  readonly kind: "scripted" | "model";
  /** May be async (a model call). Callers must check the reply is still wanted after awaiting. */
  respond(input: BrainInput, ctx: BrainContext): BrainReply | Promise<BrainReply>;
}
