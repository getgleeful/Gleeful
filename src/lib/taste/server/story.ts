import "server-only";
/**
 * Story lines from the model: `BEAT: <visual id> | <card or -> | <text>` (2 or 3) and `PAUSE: <question> | <topic>`.
 * Same stance as every other model line on this path: the line must pass the lesson sanitizer UNCHANGED (a changed line
 * means it carried a link, markup or a contact detail) and the moderation filter, then the shared validator
 * (src/lib/story/validate.ts) decides. Anything wrong = no story at all, and the visitor just gets the plain answer.
 * Nothing the model wrote is ever logged here.
 */
import { looksLikeNarration, sanitizeSay, unsafeOutput } from "@/lib/brain/server/sanitize";
import { checkStory, STORY_LIMITS, type Story } from "@/lib/story/validate";
import { TOPIC_MAX } from "../protocol";
import { sensitiveTopic } from "@/lib/safety/sensitive";
import { spokenSensitive } from "@/lib/safety/storyTopic";

const BEAT_RE = /^BEAT:[ \t]*([A-Za-z0-9_]{1,40})[ \t]*\|[ \t]*([^|\n]{1,60})\|[ \t]*([^|\n]{1,400})$/gm;
const PAUSE_RE = /^PAUSE:[ \t]*([^|\n]{1,300})\|[ \t]*([^|\n]{1,80})$/m;

/**
 * Story mode never covers current politics, living leaders, present-day land or sea disputes or religion doctrine (reviewer, 30 Nov;
 * split 1 Dec 2026): a flag next to a claim says more than either alone. The list is shared with /learn (src/lib/safety/sensitive.ts):
 * HARD topics = no story at all; past wars, conquest and colonization MAY be a story, with every flag turned into a title card
 * (parseStory) and no "who was right" picture. Prompt rule plus this code check over the WHOLE reply (answer, beats, cards, pause).
 */
export const contestedTopic = (t: string): boolean => sensitiveTopic(t);

/** A model phrase passes only if the sanitizer leaves it unchanged and it is safe and not narration or a contact detail. */
const clean = (m: string, max: number, unsafe: (t: string) => boolean): string | null => {
  const t = m.trim();
  const c = sanitizeSay(t, max);
  return c && c === t && Array.from(t).length <= max && !unsafeOutput(c) && !unsafe(c) && !looksLikeNarration(c) && !/@|\d{5,}|\d[\d\s-]{6,}\d/.test(c) ? c : null;
};

/** Did the model write any BEAT line at all (even a broken or cut-off one)? */
export function sawBeatLines(blocks: unknown): boolean {
  return Array.isArray(blocks) && blocks.some((b) => b && typeof b === "object" && typeof (b as { text?: unknown }).text === "string" && /^[ \t]*BEAT[ \t]*[:\uFF1A]/m.test((b as { text: string }).text));
}

/** Why a reply with BEAT lines made no story: an enum for the counts in the logs, never text. */
export type DropWhy = "contested" | "too_many_beats" | "beat_line_text" | "beat_count" | "beat_text" | "no_real_visual" | "sensitive";
export type Extracted = { story?: Story; why?: DropWhy; sawBeats: boolean };

/** `unsafe`: the landing moderation (handler.ts `unsafeForLanding`), passed in so this file does not import the handler. */
export function extractStoryDetailed(blocks: unknown, o: { allowPause: boolean; unsafe: (t: string) => boolean; question?: string; gate?: string }): Extracted {
  if (!Array.isArray(blocks)) return { sawBeats: false };
  const all = blocks.map((b) => (b && typeof b === "object" && typeof (b as { text?: unknown }).text === "string" ? (b as { text: string }).text : "")).join("\n");
  const sawBeats = /^[ \t]*BEAT[ \t]*[:\uFF1A]/m.test(all);
  // STRICT list on what the visitor typed and on the spoken answer (the lines that are not BEAT/PAUSE); the beats get the NARROW list in checkStory,
  // so an ordinary beat ("a Jewish girl", "Christian knights") does not sink the story. Current politics, disputes, doctrine: plain answer only.
  if (o.question !== undefined && contestedTopic(o.question)) return { why: "contested", sawBeats };
  if (o.gate !== undefined && contestedTopic(o.gate)) return { why: "contested", sawBeats }; // strict check on the question even for a tapped Yes (more:true), so a client cannot send more:true with any text
  const spoken = all.split("\n").filter((l) => !/^[ \t]*(BEAT|PAUSE)[ \t]*[:\uFF1A]/.test(l)).join("\n");
  if (spokenSensitive(spoken, o.question)) return { why: "contested", sawBeats };
  const beats: { text: string; visual: string; card?: string }[] = [];
  let pause: { question: string; topic: string } | undefined;
  for (const b of blocks.slice(0, 8)) {
    if (!b || typeof b !== "object" || (b as { type?: unknown }).type !== "text") continue;
    const t = (b as { text?: unknown }).text;
    if (typeof t !== "string" || t.length >= 3000) continue;
    for (const m of t.matchAll(BEAT_RE)) {
      if (beats.length > STORY_LIMITS.maxBeats) return { why: "too_many_beats", sawBeats }; // too many: refuse, never trim to fit
      const text = clean(m[3], STORY_LIMITS.textMax, o.unsafe);
      if (!text) return { why: "beat_line_text", sawBeats }; // one bad beat spoils the story, not the answer
      const cardRaw = m[2].trim();
      const card = cardRaw === "-" || cardRaw === "" ? undefined : (clean(cardRaw, STORY_LIMITS.cardMax, o.unsafe) ?? undefined);
      beats.push({ visual: m[1], text, ...(card ? { card } : {}) });
    }
    if (!pause && o.allowPause) {
      const p = PAUSE_RE.exec(t);
      if (p) {
        const question = clean(p[1], STORY_LIMITS.questionMax, o.unsafe), topic = clean(p[2], TOPIC_MAX, o.unsafe);
        if (question && topic) pause = { question, topic };
      }
    }
  }
  const c = checkStory(beats, pause, { allowPause: o.allowPause, ...(o.question !== undefined ? { question: o.question } : {}) });
  return c.story ? { story: c.story, sawBeats } : { why: c.why, sawBeats };
}

export function extractStory(blocks: unknown, o: { allowPause: boolean; unsafe: (t: string) => boolean; question?: string; gate?: string }): Story | undefined {
  return extractStoryDetailed(blocks, o).story;
}
