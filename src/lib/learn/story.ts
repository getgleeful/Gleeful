/**
 * Story mode in /learn (30 Nov 2026): the data shape, the validator and the grader. Pure and isomorphic: it runs on the
 * server (src/lib/brain/server/learnStory.ts) AND again in the browser, which never trusts the server.
 *
 * A story is DATA: 2 or 3 beats (a visual id from the fixed table in src/lib/story/visuals.ts, or the one pretend picture
 * the same reply showed; optional card text; 1 or 2 short sentences), an optional PAUSE ("Would you like to know more
 * about X?", part 1 only) and an optional CHECK (one question, 2 or 3 options, the right one's INDEX). Code grades the
 * check from this validated data; the model never marks an answer. The answer key itself is the model's claim about its
 * own beats: it is shape-checked here, not fact-checked (said plainly in SECURITY.md).
 *
 * Anything wrong with the beats = no story (the child gets the plain answer, never an error). A bad pause or check only
 * drops that piece. Nothing here executes, loads or fetches anything.
 */
import { plainOk, topicOk } from "@/lib/taste/boardText";
import { beatTextOk, cardOk, questionOk, STORY_LIMITS } from "@/lib/story/validate";
import { safeVisualId, visualById } from "@/lib/story/visuals";
import { sensitiveBeatText, soberTopic, stripFlags, warTopic } from "@/lib/safety/sensitive";
import { TITLE_CARD } from "@/lib/story/visuals";
import { stageStory } from "@/lib/story/staging";
import type { CamId } from "@/lib/story/eras";

/** The one non-table visual: the pretend picture (showScene) that the same reply put on screen. */
export const SCENE_VISUAL = "scene";

export const LEARN_STORY = {
  minBeats: STORY_LIMITS.minBeats,
  maxBeats: STORY_LIMITS.maxBeats,
  minOptions: 2,
  maxOptions: 3,
  optionMax: 40,
  hintMax: 140,
  /** The question wording for Yes at the pause (a fixed button label, never model text). */
  yesLabel: "Yes, tell me more",
  fullLabel: "Full story",
  quickLabel: "Quick version",
  notNowLabel: "Not now",
} as const;

export interface LearnBeat { text: string; visual: string; card?: string; props?: string[]; cam?: CamId }
export interface LearnPause { question: string; topic: string }
export interface LearnCheck { question: string; options: string[]; correctIndex: number; hint?: string }
export interface LearnStory {
  beats: LearnBeat[]; pause?: LearnPause; check?: LearnCheck;
  /** Set by CODE from the words (Holocaust, genocide, slavery ...), never by the model: serious tone, no cheer or pulse in the UI. */
  sober?: boolean;
  /** An era id from src/lib/story/eras.ts (model-named or keyword fallback), set only by the shared staging validator. Absent = cards only. */
  era?: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const optionOk = (v: unknown): v is string => plainOk(v, LEARN_STORY.optionMax) && !(v as string).includes("|");
const hintOk = (v: unknown): v is string => plainOk(v, LEARN_STORY.hintMax) && !(v as string).includes("|");

/** One check, or null. Options must be 2 or 3 distinct plain phrases and the index must point at one of them. */
export function parseCheck(v: unknown): LearnCheck | null {
  if (!isObj(v) || !questionOk(v.question) || !Array.isArray(v.options)) return null;
  const n = v.options.length;
  if (n < LEARN_STORY.minOptions || n > LEARN_STORY.maxOptions || !v.options.every(optionOk)) return null;
  const options = v.options as string[];
  if (new Set(options.map((o) => o.toLowerCase())).size !== n) return null;
  if (typeof v.correctIndex !== "number" || !Number.isInteger(v.correctIndex) || v.correctIndex < 0 || v.correctIndex >= n) return null;
  const check: LearnCheck = { question: v.question, options: [...options], correctIndex: v.correctIndex };
  if (v.hint !== undefined && v.hint !== null && v.hint !== "" && hintOk(v.hint)) check.hint = v.hint;
  return check;
}

/**
 * A valid story or null. `hasScene`: the same reply really showed a pretend picture, so a beat may point at it (else
 * that beat becomes a title card). `part` 2 never has a pause (the story ends kindly).
 */
export function parseLearnStory(raw: unknown, o: { part: 1 | 2; hasScene: boolean; question?: string; /** Browser re-parse of a server story: may only narrow what the server granted (no era named = no scene). */ narrow?: boolean }): LearnStory | null {
  if (!isObj(raw) || !Array.isArray(raw.beats)) return null;
  if (raw.beats.length < LEARN_STORY.minBeats || raw.beats.length > LEARN_STORY.maxBeats) return null;
  const beats: LearnBeat[] = [];
  let real = false;
  for (const b of raw.beats) {
    if (!isObj(b) || !beatTextOk(b.text)) return null;
    let visual: string;
    if (b.visual === SCENE_VISUAL && o.hasScene) { visual = SCENE_VISUAL; real = true; }
    else { visual = safeVisualId(b.visual); if (visualById(b.visual)) real = true; }
    const beat: LearnBeat = { text: b.text, visual };
    if (b.card !== undefined && b.card !== null && b.card !== "" && cardOk(b.card)) beat.card = b.card;
    beats.push(beat);
  }
  if (!real) return null; // the model named nothing we can show
  const story: LearnStory = { beats };
  if (o.part === 1 && isObj(raw.pause) && questionOk(raw.pause.question) && topicOk(raw.pause.topic)) story.pause = { question: raw.pause.question, topic: raw.pause.topic };
  const check = parseCheck(raw.check);
  if (check) story.check = check;
  const all = storyText(story);
  if (sensitiveBeatText(all)) return null; // narrow list on beats (current politics, living leaders, present-day disputes, doctrine claims, graphic); the question and the spoken answer got the strict list on the server
  // War, conquest, colonization and serious history are story material, but no national symbol sits beside them ("who was right").
  if (stripFlags(o.question, all)) for (const b of story.beats) if (visualById(b.visual)?.kind === "flag") b.visual = TITLE_CARD;
  if (soberTopic(all)) story.sober = true;
  // Time-travel staging (era, props, camera): one shared validator; war, sober and contested text gets cards only. A scene beat (showScene picture) means no era.
  if (!story.beats.some((b) => b.visual === SCENE_VISUAL)) {
    const st = stageStory({ era: raw.era, beats: raw.beats, text: all, narrow: o.narrow === true, ...(o.question !== undefined ? { question: o.question } : {}) });
    if (st.era) { story.era = st.era; st.beats.forEach((x, i) => { if (x.props) story.beats[i].props = x.props; if (x.cam) story.beats[i].cam = x.cam; }); }
  }
  return story;
}

/** Every string of a story joined (for the topic check and for tests). */
export function storyText(s: LearnStory): string {
  return [
    ...s.beats.flatMap((b) => [b.text, b.card ?? ""]),
    s.pause?.question ?? "", s.pause?.topic ?? "",
    s.check?.question ?? "", ...(s.check?.options ?? []), s.check?.hint ?? "",
  ].join("\n");
}

/** Move the right answer to a position chosen by the question text (models like to put it first). Server side only: the client trusts the index it is given. */
export function shuffleCheck(c: LearnCheck): LearnCheck {
  const n = c.options.length;
  let h = 7;
  for (const ch of c.question) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  const shift = h % n;
  const options = c.options.map((_, i) => c.options[(i + n - shift) % n]);
  return { ...c, options, correctIndex: (c.correctIndex + shift) % n };
}

export interface CheckResult { correct: boolean; picked: number; correctIndex: number; answer: string; say: string; show: string }

const RIGHT = ["Yes! You were listening well.", "That's right! Nice thinking.", "Yes, exactly! Well done."];
/**
 * Code grades the check. `picked` is the child's tap (an index); anything else returns null. The feedback is fixed wording
 * around the validated hint and option: a kind nudge, then the right answer (never a "wrong!").
 */
export function gradeCheck(c: LearnCheck, picked: unknown, o: { sober?: boolean } = {}): CheckResult | null {
  if (typeof picked !== "number" || !Number.isInteger(picked) || picked < 0 || picked >= c.options.length) return null;
  const answer = c.options[c.correctIndex];
  const correct = picked === c.correctIndex;
  const say = correct
    ? o.sober ? "That's right." : RIGHT[(picked + c.question.length) % RIGHT.length]
    : `Not quite. ${c.hint ? c.hint.replace(/[.!?]*$/, ".") : "Think back to the story."} The answer is ${answer}.`;
  return { correct, picked, correctIndex: c.correctIndex, answer, say, show: say };
}

/** Evidence for the parent view: counts and ids only, never the child's words or the story text. */
export const CHECK_SKILL = "story.recall";
export const CHECK_QUESTION_ID = "story_check";
export const checkAnswerId = (i: number) => `opt_${Math.max(0, Math.min(9, Math.floor(i)))}`;

const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** The check is usable after the quick version only if its right answer is actually said in beat 1 (lexical guard; code-held). */
export function checkFitsFirstBeat(s: LearnStory): boolean {
  const c = s.check, b = s.beats[0];
  if (!c || !b) return false;
  const hay = ` ${norm(`${b.text} ${b.card ?? ""}`)} `;
  const has = (o: string) => { const n = norm(o); return n.length >= 4 && hay.includes(` ${n} `); }; // whole words, at least 4 characters
  if (!has(c.options[c.correctIndex] ?? "")) return false;
  // If a WRONG option is also said in beat 1 the beat does not settle the question: do not offer the check after the quick version.
  return !c.options.some((o, i) => i !== c.correctIndex && has(o));
}
/**
 * The quick version: beat 1 only, no pause, plus the check when beat 1 really contains its answer (else just the beat).
 * No second model call: it is the same validated story, trimmed in code, on the server's reply already in hand.
 */
export function quickVersion(s: LearnStory): LearnStory {
  const q: LearnStory = { beats: [s.beats[0]] };
  if (s.era) q.era = s.era;
  if (s.check && checkFitsFirstBeat(s)) q.check = s.check;
  if (s.sober) q.sober = true;
  return q;
}
