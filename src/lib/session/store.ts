import { create } from "zustand";
import type { Focus } from "@/lib/scene/focus";
import { initialConvState, type ConvState } from "@/lib/teacher/stateMachine";
import type { Choice, SceneCommand } from "@/lib/scene/commands";
import type { TurnResult } from "@/lib/telemetry/latency";
import type { ConnectionStatus, UsageDelta } from "@/lib/voice/provider";
import type { TeacherId } from "@/lib/teacher/rig";
import type { WorldId } from "@/lib/worlds/registry";
import type { WidgetSpec } from "@/lib/widgets/spec";
import type { KitSpec } from "@/lib/kit/spec";
import type { GamePlay, GameSpec } from "@/lib/game/spec";
import type { StoryFrame } from "@/lib/scene/frame";
import type { WeatherKind } from "@/lib/weather/spec";
import type { CheckResult, LearnBeat, LearnCheck, LearnPause, LearnStory } from "@/lib/learn/story";

export interface TranscriptLine { id: number; role: "child" | "teacher"; text: string; turnId: number }
export interface Directive { id: number; turnId: number; command: SceneCommand }

/** A trip between worlds. `t0` is performance.now() when it began. */
export interface Transit { from: WorldId; to: WorldId; t0: number; style: "space_flight" | "space_return" | "fade" }

/**
 * The story on screen in /learn (the beat card, then the "want to know more?" pause, then the check). One object, one phase,
 * cleared by any new turn (a new question, Stop, a trip) so an old card never lingers. Nothing here came from the model
 * unvalidated: every field passed src/lib/learn/story.ts in the browser.
 */
export interface LearnUi {
  key: number;
  phase: "choose" | "beat" | "pause" | "waiting" | "check";
  /** Phase "choose": the whole validated story, played in full or trimmed to the quick version when the child picks. */
  full: LearnStory | null;
  /** Serious history (set by code): sober wording, no pulse, no cheer. */
  sober: boolean;
  part: 1 | 2;
  idx: number;
  count: number;
  beat: LearnBeat | null;
  pause: LearnPause | null;
  /** The check that follows this part: part 1's is shown only if the child says "Not now"; part 2's at the end. */
  check: LearnCheck | null;
  /** The 3D picture for this step (era, props so far, camera preset), from the validated story; null = cards only. Shown only where the stage allows it (opt-in, device, files ready). */
  eraShot: { era: string; props: string[]; cam: string; beat: number } | null;
  /** The era a story at the chooser will use (so its files can load while the child decides). */
  eraNext: string | null;
  /** "Yes" could not be answered (the model was not reached): the pause card says so and offers it again. */
  failed: boolean;
  picked: number | null;
  result: CheckResult | null;
}

export interface SessionStore {
  mode: "live" | "demo" | null;
  status: ConnectionStatus;
  conv: ConvState;
  /** Onboarding choice; null until the child picks. */
  teacher: TeacherId | null;
  /** Teacher shown in the onboarding voice preview. */
  previewing: TeacherId | null;
  world: WorldId;
  transit: Transit | null;
  transcript: TranscriptLine[];
  /** What the teacher is saying right now (one sentence), for the on-screen caption. */
  caption: string;
  banner: { kind: "info" | "error"; text: string } | null;
  micAvailable: boolean;
  /** Tap-to-talk: currently capturing one utterance. */
  listening: boolean;
  interim: string;
  directives: Directive[];
  boardText: string;
  choices: Choice[];
  /** The turn whose words asked for the current choices, so the screen can keep THAT question above the buttons (never a newer, interrupted line). */
  choicesTurn: number | null;
  question: { id: string; world: WorldId } | null;
  /** The teaching widget on screen (number line, fraction bars), if the teacher showed one. `id` changes for each new one. */
  widget: { id: number; spec: WidgetSpec } | null;
  /**
   * The show table (src/lib/kit/spec.ts): what the tutor put on it and how far the child has got. `counted` = things tapped (count),
   * `dealt` = rounds dealt, one thing to each group per round (share), `placed[i]` = the group item i was put in, or -1 (sort),
   * `tries` = wrong tries, `nudge` changes on each wrong try so the picture can shake. `id` changes for each new table.
   */
  kit: { id: number; spec: KitSpec; counted: number; dealt: number; placed: number[]; tries: number; nudge: number; demo?: boolean } | null;
  /** The quick game on screen (src/lib/game/spec.ts): the tutor's validated content and where the child is in it. `told` = the score went to the tutor. */
  game: { id: number; spec: GameSpec; play: GamePlay; told: boolean } | null;
  /** Pretend weather around the tutor (src/lib/weather/spec.ts), set only through the validated setWeather command. `id` changes on each set so a repeat restarts the auto-clear. */
  weather: { id: number; kind: WeatherKind } | null;
  /** The story picture on screen (a validated frame), if the teacher showed one. */
  scene: { id: number; frame: StoryFrame } | null;
  /** The landing story's current visual (a flag or a card from the fixed table), drawn in the classroom. `key` changes with each one. Never anything the model drew. */
  storyVisual: { key: number; visual: string; card: string | null } | null;
  /** The time-travel scene on screen (an era, the props so far, a camera preset), set only through controller.tasteEra which validates every id. null = the classroom / cards. */
  eraStage: { key: number; era: string; props: string[]; cam: string; beat: number; quick: boolean } | null;
  /** The /learn story on screen, if any. */
  learn: LearnUi | null;
  /** Object the teacher has invited the child to tap. */
  invite: string | null;
  /** Object currently picked up for inspection. */
  inspecting: string | null;
  results: TurnResult[];
  usage: UsageDelta & { responses: number };
  sessionStartedAt: number | null;
  /** The thing in the world the lesson is looking at right now (the tutor stands beside it and the camera frames it), or null. */
  focus: Focus | null;
  rejectedCommands: number;
  staleDropped: number;
  model: string | null;
  /** Who answered the last turn. null until a turn has been answered. Drives the on-screen "AI" badge. */
  brainKind: "scripted" | "model" | null;
  /** The latest turn was the opening hello (a fixed line by design), so "prepared" there does not mean the AI failed. */
  brainHello: boolean;
}

export const emptyUsage = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, responses: 0 };

export const initialStore = (): SessionStore => ({
  mode: null,
  status: "disconnected",
  conv: initialConvState,
  teacher: null,
  previewing: null,
  world: "classroom",
  transit: null,
  transcript: [],
  caption: "",
  banner: null,
  micAvailable: false,
  listening: false,
  interim: "",
  directives: [],
  boardText: "Ask me a question!",
  choices: [],
  choicesTurn: null,
  question: null,
  widget: null,
  kit: null,
  game: null,
  weather: null,
  scene: null,
  storyVisual: null,
  eraStage: null,
  learn: null,
  invite: null,
  inspecting: null,
  results: [],
  usage: { ...emptyUsage },
  sessionStartedAt: null,
  focus: null,
  rejectedCommands: 0,
  staleDropped: 0,
  model: null,
  brainKind: null,
  brainHello: false,
});

export const useSession = create<SessionStore>(() => initialStore());
