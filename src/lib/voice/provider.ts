/**
 * Small provider boundary. The scene/teacher engine only knows this
 * interface, so the brain and voice backends can change without touching it.
 */
import type { BrainInput, Segment } from "@/lib/brain/types";
import type { LearnBeat, LearnStory } from "@/lib/learn/story";
import type { Attempt } from "@/lib/learner/profile";
import type { TeacherId } from "@/lib/teacher/rig";
import type { WorldId } from "@/lib/worlds/registry";

export type ConnectionStatus = "disconnected" | "connecting" | "connected";

/** Token usage reported by a model-backed brain (none for the scripted brain). */
export interface UsageDelta {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
}

/** Where a story is while it is told. `beat` fires as that beat's sentence starts; `end` once the last sentence has been spoken. */
export type StoryStep =
  | { kind: "beat"; idx: number; count: number; beat: LearnBeat; part: 1 | 2; story: LearnStory }
  /** Part 1 only: the answer was spoken; the child picks the full story or the quick version before any beat plays. */
  | { kind: "choose"; story: LearnStory; part: 1 | 2 }
  | { kind: "end"; story: LearnStory; part: 1 | 2 };

export interface VoiceEvents {
  onStatus(status: ConnectionStatus, detail?: string): void;
  onUserSpeechStart(t: number): void;
  /** utteranceEnd = local estimate of when sound actually stopped (may be undefined). */
  onUserSpeechStop(t: number, utteranceEnd?: number): void;
  onUserTranscript(text: string): void;
  onUserInterim?(text: string): void;
  onListenFailed?(reason: string): void;
  onResponseCreated(responseId: string): void;
  /** First audible output for this response. */
  onAudioStart(responseId: string, t: number): void;
  onAudioStop(responseId: string): void;
  onResponseFailed(responseId: string, reason: string): void;
  /** newSegment: the delta starts a new sentence/segment (caption replaces instead of appends). */
  /** `again`: the tutor is repeating a line already in the transcript ("Say it again"): show it as the caption, do not write it down twice. */
  onAssistantTranscript(responseId: string, delta: string, newSegment?: boolean, again?: boolean): void;
  onToolCall(responseId: string, callId: string, name: string, args: string): void;
  /** Story mode (/learn): a beat started, or the story ended. Optional so a provider without stories needs nothing. */
  onStoryStep?(responseId: string, step: StoryStep): void;
  onUsage(u: UsageDelta): void;
  /** Who actually answered the last turn: the model, or the built-in script (a fallback counts as scripted). */
  /** Which brain answered the latest turn. `hello` = that turn was the opening hello (always a fixed line, by design), not an answer. */
  onBrainKind?(kind: "scripted" | "model", hello?: boolean): void;
  /** A teacher-initiated reply arrived after its moment and was discarded unspoken. */
  onReplyDropped?(id: string, reason: "late"): void;
  onError(message: string): void;
}

export interface SessionInfo {
  teacher: TeacherId;
  world(): WorldId | "transit";
}

export interface VoiceProvider {
  readonly mode: "live" | "demo";
  connect(): Promise<void>;
  disconnect(): void;
  sendText(text: string): void;
  /** Non-speech input: taps, choices, answers, world arrival. */
  sendEvent(input: BrainInput): void;
  /** Stop current response + clear unplayed audio. */
  interrupt(): void;
  setMicEnabled(enabled: boolean): void;
  readonly micAvailable: boolean;
  /** Tap-to-talk providers listen for one utterance. */
  listenOnce?(): void;
  /** Finish the current utterance and use what was heard (tap the mic again). Falls back to cancel. */
  stopListening?(): void;
  cancelListening?(): void;
  /** 0..1 loudness of the teacher's voice right now (drives the mouth). */
  getOutputLevel(): number;
  getInputLevel(): number;
  submitToolResult(callId: string, output: string): void;
  /** Ask the teacher to open the conversation. */
  greet(): void;
  /** Play the beats of a story the child chose (no brain call). Part 1 only; part 2 arrives with its beats. */
  playStory?(story: LearnStory, part: 1 | 2): void;
  /** Say fixed lines that need no brain call (the story check's feedback): spoken like any reply, with the usual actions. */
  speakLocal?(segments: Segment[]): void;
  /** "Say it again": the tutor's last reply once more, word for word, with no brain call. False when there is nothing to repeat. */
  repeatLast?(): boolean;
  hasSaid?(): boolean;
  /** Keep one piece of learner evidence (counts and ids only). */
  recordAttempt?(a: Omit<Attempt, "at" | "session" | "sessionId">): void;
}
