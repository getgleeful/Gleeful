/**
 * The wire format between the browser (ClaudeBrain) and /api/brain.
 * Types and plain constants only: this file is safe to import from client code.
 * The server re-validates every field; nothing here is trusted on arrival.
 */
import type { WorldId } from "@/lib/worlds/registry";
import type { TeacherId } from "@/lib/teacher/rig";
import type { Segment } from "./types";
import type { LearnStory } from "@/lib/learn/story";

export const BRAIN_ENDPOINT = "/api/brain";
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const SNAKE_RE = /^[a-z][a-z0-9_]{0,31}$/;

export type WireInput =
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
  /**
   * The child finished a quick game (src/lib/game/spec.ts). The app ran it and marked it from the tutor's own spec: `score` answers
   * right on the first try out of `total`, `tries` wrong taps in all. `title` is the tutor's own short title, re-validated on the server.
   */
  | { kind: "game"; game: "quiz" | "true_false" | "odd_one_out" | "match"; title: string; score: number; total: number; tries: number }
  | { kind: "resume" }
  /** The child tapped "Yes, tell me more" at a story pause. `topic` is the pause's own topic (2 to 4 plain words); it counts as one normal turn. */
  | { kind: "more"; topic: string };

export type WireSkillStatus = "not_seen" | "learning" | "needs_check" | "independent";

export interface BrainRequest {
  v: 1;
  learnerId: string;
  sessionId: string;
  /** IANA zone of the family. The server pins the first one it sees for a learner. */
  tz: string;
  world: WorldId | "transit";
  teacher: TeacherId;
  /** 1 = the child's first session ever. */
  session: number;
  input: WireInput;
  /** Wrong answers already given on the open question, before this one. The server decides what to say, never whether it was right. */
  hintsUsed: number;
  history: { role: "child" | "teacher"; text: string }[];
  skills: { skill: string; status: WireSkillStatus }[];
  /** Quick games already played with this child (gameSig), newest last. Plain words only; the tutor must pick a new one. */
  played?: string[];
  /**
   * Which of the signed-in parent's children is learning (a learner row id). Only a pointer: the server looks the child
   * up in the parent's own account and takes the name and grade from there, never from the browser.
   */
  child?: string;
}

export interface BrainResponse {
  segments: Segment[];
  /** Story mode: validated beats, an optional pause and an optional check. Absent = the plain answer. */
  story?: LearnStory;
  /** Which model answered: "default" (Haiku) or "hard" (Sonnet). */
  model: "default" | "hard";
}

export type BrainErrorCode =
  | "brain_disabled" | "brain_unconfigured" | "forbidden_origin" | "unsupported_media"
  | "too_large" | "bad_request" | "rate_limited" | "daily_limit" | "global_limit"
  | "tester_required" | "sign_in_required" | "consent_required" | "subscription_required" | "allowance_used" | "billing_unavailable"
  | "upstream_failed" | "upstream_timeout" | "upstream_busy" | "bad_model_output";
