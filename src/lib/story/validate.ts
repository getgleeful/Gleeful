/**
 * Validation of a model-made story (beats + a pause). Pure: runs on the server AND again in the browser, which never
 * trusts the server. Everything is data: ids from the fixed visuals table, short plain text, hard caps. No markup,
 * links, handles or long numbers (the same `plainOk` as the chalkboard). Nothing here executes or loads anything.
 *
 * Anything wrong (wrong beat count, over-long or odd text, no usable visual, a bad pause) is NOT an error for the
 * child: the caller falls back to the plain answer. A pause that is bad only drops the pause (the story just ends).
 */
import { plainOk, topicOk } from "@/lib/taste/boardText";
import { safeVisualId, TITLE_CARD, visualById } from "./visuals";
import { sensitiveBeatText, stripFlags } from "@/lib/safety/sensitive";
import { stageStory } from "./staging";
import type { CamId } from "./eras";

export const STORY_LIMITS = {
  minBeats: 2,
  maxBeats: 3,
  /** Two short sentences for a child. */
  textMax: 170,
  maxSentences: 2,
  /** A year, a place, a short title. */
  cardMax: 24,
  questionMax: 120,
} as const;

export interface StoryBeat { text: string; visual: string; card?: string; /** Staging ids from src/lib/story/eras.ts (validated by staging.ts). */ props?: string[]; cam?: CamId }
export interface StoryPause { question: string; topic: string }
export interface Story { beats: StoryBeat[]; pause?: StoryPause; /** An era id from eras.ts (model-named or keyword fallback); absent = cards only. */ era?: string }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Sentences = runs ending in . ! ? (an abbreviation or a decimal point counts, which only makes this stricter). */
export function sentenceCount(t: string): number {
  const m = t.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g);
  return m ? m.filter((s) => /[\p{L}\p{N}]/u.test(s)).length : 0;
}

export const beatTextOk = (v: unknown): v is string =>
  plainOk(v, STORY_LIMITS.textMax) && sentenceCount(v as string) <= STORY_LIMITS.maxSentences && !(v as string).includes("|");
export const cardOk = (v: unknown): v is string => plainOk(v, STORY_LIMITS.cardMax) && !(v as string).includes("|");
export const questionOk = (v: unknown): v is string => plainOk(v, STORY_LIMITS.questionMax) && (v as string).endsWith("?") && !(v as string).includes("|");

/** One beat: text must be fine (else the whole story is refused); an unknown visual id becomes the title card; a bad card text is dropped. */
export function parseBeat(v: unknown): StoryBeat | null {
  if (!isObj(v) || !beatTextOk(v.text)) return null;
  const visual = safeVisualId(v.visual);
  const beat: StoryBeat = { text: v.text, visual };
  if (v.card !== undefined && v.card !== null && v.card !== "") { if (cardOk(v.card)) beat.card = v.card; }
  return beat;
}

export type StoryWhy = "beat_count" | "beat_text" | "no_real_visual" | "sensitive";
export type StoryCheck = { story: Story; why?: undefined } | { story?: undefined; why: StoryWhy };

/** Same as parseStory but says WHY a story was refused (an enum, never text), for the counts in the logs. */
export function checkStory(beatsRaw: unknown, pauseRaw: unknown, o: { allowPause?: boolean; question?: string; era?: unknown; narrow?: boolean } = {}): StoryCheck {
  if (!Array.isArray(beatsRaw) || beatsRaw.length < STORY_LIMITS.minBeats || beatsRaw.length > STORY_LIMITS.maxBeats) return { why: "beat_count" };
  const beats: StoryBeat[] = [];
  for (const b of beatsRaw) { const p = parseBeat(b); if (!p) return { why: "beat_text" }; beats.push(p); }
  if (!beatsRaw.some((b) => isObj(b) && visualById(b.visual))) return { why: "no_real_visual" };
  const all = beats.map((b) => `${b.text} ${b.card ?? ""}`).join("\n") + (isObj(pauseRaw) && typeof pauseRaw.question === "string" ? `\n${pauseRaw.question}` : "") + (isObj(pauseRaw) && typeof pauseRaw.topic === "string" ? `\n${pauseRaw.topic}` : "");
  if (sensitiveBeatText(all)) return { why: "sensitive" }; // the browser refuses what the server should have refused (current politics, disputes, doctrine)
  // War, conquest, colonization and serious history are fine as a story, but no national symbol sits beside them ("who was right").
  if (stripFlags(o.question, all)) for (const b of beats) if (visualById(b.visual)?.kind === "flag") b.visual = TITLE_CARD;
  const story: Story = { beats };
  const st = stageStory({ era: o.era, beats: beatsRaw, text: all, narrow: o.narrow === true, ...(o.question !== undefined ? { question: o.question } : {}) });
  if (st.era) { story.era = st.era; st.beats.forEach((x, i) => { if (x.props) beats[i].props = x.props; if (x.cam) beats[i].cam = x.cam; }); }
  if (o.allowPause !== false && isObj(pauseRaw) && questionOk(pauseRaw.question) && topicOk(pauseRaw.topic)) story.pause = { question: pauseRaw.question, topic: pauseRaw.topic };
  return { story };
}

/**
 * Returns a valid story or null. `allowPause: false` (last free try, or the second part) drops any pause.
 * At least one beat must name a REAL visual from the table (otherwise the model made nothing we can show): then null.
 */
export function parseStory(beatsRaw: unknown, pauseRaw: unknown, o: { allowPause?: boolean; question?: string; era?: unknown; narrow?: boolean } = {}): Story | null {
  return checkStory(beatsRaw, pauseRaw, o).story ?? null;
}

/** The Quick version: beat 1 only, no pause. Keeps the era (and beat 1's props and camera) so the scene does not vanish. */
export function quickOf(story: Story): Story {
  const q: Story = { beats: story.beats.slice(0, 1) };
  if (story.era) q.era = story.era;
  return q;
}

/** The text a card shows: its own card text, else the story's topic, else nothing (the card then shows a plain title). */
export function cardCaption(b: StoryBeat, topic?: string | null): string | null {
  if (b.card) return b.card;
  if (b.visual === TITLE_CARD && topic) return topic;
  return null;
}
