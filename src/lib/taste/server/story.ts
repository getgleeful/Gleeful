import "server-only";
/**
 * Story lines from the model: `BEAT: <visual id> | <card or -> | <text>` (2 or 3) and `PAUSE: <question> | <topic>`.
 * Same stance as every other model line on this path: the line must pass the lesson sanitizer UNCHANGED (a changed line
 * means it carried a link, markup or a contact detail) and the moderation filter, then the shared validator
 * (src/lib/story/validate.ts) decides. Anything wrong = no story at all, and the visitor just gets the plain answer.
 * Nothing the model wrote is ever logged here.
 */
import { looksLikeNarration, sanitizeSay, unsafeOutput } from "@/lib/brain/server/sanitize";
import { parseStory, STORY_LIMITS, type Story } from "@/lib/story/validate";
import { TOPIC_MAX } from "../protocol";

const BEAT_RE = /^BEAT:[ \t]*([A-Za-z0-9_]{1,40})[ \t]*\|[ \t]*([^|\n]{1,60})\|[ \t]*([^|\n]{1,400})$/gm;
const PAUSE_RE = /^PAUSE:[ \t]*([^|\n]{1,300})\|[ \t]*([^|\n]{1,80})$/m;

/** A model phrase passes only if the sanitizer leaves it unchanged and it is safe and not narration or a contact detail. */
const clean = (m: string, max: number, unsafe: (t: string) => boolean): string | null => {
  const t = m.trim();
  const c = sanitizeSay(t, max);
  return c && c === t && Array.from(t).length <= max && !unsafeOutput(c) && !unsafe(c) && !looksLikeNarration(c) && !/@|\d{5,}|\d[\d\s-]{6,}\d/.test(c) ? c : null;
};

/** `unsafe`: the landing moderation (handler.ts `unsafeForLanding`), passed in so this file does not import the handler. */
export function extractStory(blocks: unknown, o: { allowPause: boolean; unsafe: (t: string) => boolean }): Story | undefined {
  if (!Array.isArray(blocks)) return undefined;
  const beats: { text: string; visual: string; card?: string }[] = [];
  let pause: { question: string; topic: string } | undefined;
  for (const b of blocks.slice(0, 8)) {
    if (!b || typeof b !== "object" || (b as { type?: unknown }).type !== "text") continue;
    const t = (b as { text?: unknown }).text;
    if (typeof t !== "string" || t.length >= 3000) continue;
    for (const m of t.matchAll(BEAT_RE)) {
      if (beats.length > STORY_LIMITS.maxBeats) return undefined; // too many: refuse, never trim to fit
      const text = clean(m[3], STORY_LIMITS.textMax, o.unsafe);
      if (!text) return undefined; // one bad beat spoils the story, not the answer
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
  return parseStory(beats, pause, { allowPause: o.allowPause }) ?? undefined;
}
