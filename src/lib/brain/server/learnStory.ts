import "server-only";
/**
 * Story mode for /api/brain: the `tellStory` tool the model may call (one structured object, no free-form lines to
 * parse), and the extraction that turns it into a validated LearnStory or nothing.
 *
 * Same stance as every model string on this route: each phrase must pass the lesson sanitizer UNCHANGED (a changed
 * phrase carried a link, markup or a contact detail) and the moderation filter; then the shared validator
 * (src/lib/learn/story.ts) decides. One bad beat = no story at all and the child just gets the plain spoken answer.
 * A bad pause or check only drops that piece. Nothing the model wrote is logged.
 */
import { looksLikeNarration, sanitizeSay, unsafeOutput } from "./sanitize";
import { LEARN_STORY, parseLearnStory, SCENE_VISUAL, shuffleCheck, type LearnStory } from "@/lib/learn/story";
import { STORY_LIMITS } from "@/lib/story/validate";
import { VISUAL_IDS } from "@/lib/story/visuals";
import { stageStory } from "@/lib/story/staging";
import { MAX_PROPS_PER_BEAT, type EraMiss } from "@/lib/story/eras";

export const STORY_TOOL_NAME = "tellStory";

export const STORY_TOOL = {
  name: STORY_TOOL_NAME,
  description:
    "Tell a short story with pictures for a question about a person, event, place or animal. This is the DEFAULT, expected path for any history, people, places or events question (for example \"Who was the last pharaoh of Egypt?\": one spoken sentence, then call this with title_card Cleopatra VII, place_card Alexandria, date_card 48 BC, a pause and a check). Call it ONCE, after your one short spoken sentence. 2 or 3 beats, each 1 or 2 short sentences. " +
    "Use it only for history, geography and nature stories in any country (past wars and conquest are fine, told neutrally), never for skills (maths, grammar, graphs) and never for current politics, living leaders, present-day land or sea disputes, religious doctrine or anything graphic.",
  input_schema: {
    type: "object",
    properties: {
      era: { type: "string", maxLength: 24 },
      beats: {
        type: "array", minItems: LEARN_STORY.minBeats, maxItems: LEARN_STORY.maxBeats,
        items: {
          type: "object",
          properties: {
            visual: { type: "string", enum: [...VISUAL_IDS, SCENE_VISUAL], description: "A flag_ id only when that country's flag helps this beat; date_card (card = a year or short range such as 1565 to 1898); place_card (card = the place name); title_card (card = a short title); scene only if you also called showScene with a picture of exactly this." },
            card: { type: "string", maxLength: 24, description: "Text for a card, or empty." },
            text: { type: "string", maxLength: STORY_LIMITS.textMax, description: "What you say for this beat: 1 or 2 short plain sentences for a child." },
            props: { type: "array", maxItems: MAX_PROPS_PER_BEAT, items: { type: "string", maxLength: 24 } },
            cam: { type: "string", maxLength: 8 },
          },
          required: ["visual", "text"],
        },
      },
      pause: {
        type: "object", description: "Part 1 only: stop at an exciting moment in the MIDDLE of the story and ask if they want more.",
        properties: {
          question: { type: "string", maxLength: STORY_LIMITS.questionMax, description: "Ends with ?, e.g. Would you like to know more about <the story>?" },
          topic: { type: "string", maxLength: 80, description: "2 to 4 plain words naming the story." },
        },
        required: ["question", "topic"],
      },
      check: {
        type: "object", description: "ONE question that the FIRST beat alone can answer (the quick version plays only beat 1 and this check).",
        properties: {
          question: { type: "string", maxLength: STORY_LIMITS.questionMax },
          options: { type: "array", minItems: LEARN_STORY.minOptions, maxItems: LEARN_STORY.maxOptions, items: { type: "string", maxLength: LEARN_STORY.optionMax } },
          correctIndex: { type: "integer", minimum: 0, maximum: LEARN_STORY.maxOptions - 1, description: "Position of the right option, 0 for the first." },
          hint: { type: "string", maxLength: LEARN_STORY.hintMax, description: "A kind nudge that does not give the answer away." },
        },
        required: ["question", "options", "correctIndex"],
      },
    },
    required: ["beats"],
  },
} as const;

/** A phrase passes only if the sanitizer leaves it unchanged and it is safe, not narration, and carries no contact detail. */
function clean(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  const c = sanitizeSay(t, max);
  return c && c === t && Array.from(t).length <= max && !unsafeOutput(c) && !looksLikeNarration(c) && !/@|\d{5,}|\d[\d\s-]{6,}\d/.test(c) ? c : null;
}

/** The story the model asked for, validated and cleaned, or undefined. `hasScene`: this reply also kept a pretend picture. */
export function extractLearnStory(blocks: unknown, o: { part: 1 | 2; hasScene: boolean; question?: string }): { story?: LearnStory; refused: boolean; why?: string; called?: boolean; miss?: EraMiss } {
  if (!Array.isArray(blocks)) return { refused: false };
  const call = blocks.slice(0, 24).find((b) => b && typeof b === "object" && (b as { type?: unknown }).type === "tool_use" && (b as { name?: unknown }).name === STORY_TOOL_NAME) as { input?: unknown } | undefined;
  if (!call) return { refused: false, called: false };
  const inp = call.input;
  if (!inp || typeof inp !== "object" || Array.isArray(inp)) return { refused: true, called: true, why: "input_shape" };
  const r = inp as Record<string, unknown>;
  if (!Array.isArray(r.beats) || r.beats.length > LEARN_STORY.maxBeats) return { refused: true, called: true, why: "beat_count" };
  const beats: unknown[] = [];
  for (const b of r.beats) {
    const o2 = b && typeof b === "object" ? (b as Record<string, unknown>) : null;
    const text = o2 ? clean(o2.text, STORY_LIMITS.textMax) : null;
    if (!o2 || !text) return { refused: true, called: true, why: "beat_text" }; // one bad beat spoils the story, not the answer
    const card = o2.card === undefined || o2.card === "" || o2.card === "-" ? undefined : (clean(o2.card, STORY_LIMITS.cardMax) ?? undefined);
    beats.push({ visual: typeof o2.visual === "string" ? o2.visual : "", text, ...(card ? { card } : {}), ...(o2.props !== undefined ? { props: o2.props } : {}), ...(o2.cam !== undefined ? { cam: o2.cam } : {}) }); // staging ids are validated against the era table in parseLearnStory
  }
  const pause = r.pause && typeof r.pause === "object" ? (r.pause as Record<string, unknown>) : null;
  const check = r.check && typeof r.check === "object" && !Array.isArray(r.check) ? (r.check as Record<string, unknown>) : null;
  const raw = {
    ...(r.era !== undefined ? { era: r.era } : {}),
    beats,
    pause: pause ? { question: clean(pause.question, STORY_LIMITS.questionMax), topic: clean(pause.topic, 80) } : undefined,
    check: check
      ? {
          question: clean(check.question, STORY_LIMITS.questionMax),
          options: Array.isArray(check.options) ? check.options.slice(0, LEARN_STORY.maxOptions + 1).map((x) => clean(x, LEARN_STORY.optionMax)) : null,
          correctIndex: check.correctIndex,
          hint: check.hint === undefined ? undefined : (clean(check.hint, LEARN_STORY.hintMax) ?? undefined),
        }
      : undefined,
  };
  const story = parseLearnStory(raw, o);
  if (!story) return { refused: true, called: true, why: "validator" };
  const miss = story.era ? stageStory({ era: r.era, beats, text: beats.map((b) => (b as { text: string }).text).join("\n"), ...(o.question !== undefined ? { question: o.question } : {}) }).miss : undefined;
  if (story.check) story.check = shuffleCheck(story.check);
  return { story, refused: false, called: true, ...(miss ? { miss } : {}) };
}
