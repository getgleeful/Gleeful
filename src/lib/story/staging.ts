/**
 * Staging of a story in an era (time-travel scenes, step 1): the ONE validator shared by the landing parser
 * (validate.ts checkStory) and /learn (learn/story.ts parseLearnStory), on the server and again in the browser.
 *
 * Rules, all in code: an unknown era, prop or camera id is dropped (never loaded, never an error); at most 2 props per
 * beat and 5 on stage in all; if the model names no era a keyword fallback picks one from the words (no model call);
 * war, conquest, atrocity and contested topics (warTopic / soberTopic) and `sober` era rows get NO staging at all, so the
 * story plays as cards exactly as before. Staging never makes a story fail: the worst case is today's cards.
 */
import { normalize, soberTopic } from "@/lib/safety/sensitive";
import { MISS_CATEGORIES, MISS_REASONS, eraById, eraFromText, eraNamedIn, GENERIC, isCamId, MAX_PROPS_ON_STAGE, MAX_PROPS_PER_BEAT, missCategory, propOf, type CamId, type Era, type EraMiss } from "./eras";

export interface BeatStaging { props?: string[]; cam?: CamId }
export interface Staging { era?: string; beats: BeatStaging[]; /** Enum-only: why the fallback tier was used, for the server counter (never text). */ miss?: EraMiss }

/**
 * The NARROW staging gate (coordinator, 1 Dec): no 3D scene only for serious history (soberTopic: Holocaust, genocide, slavery, atrocity)
 * or a short list of hard-conflict words. Everyday history words (ruled, took, army, king, empire, fight) still stage. The broad
 * `warTopic` is NOT used here; it stays the flag-stripping rule in validate.ts / learn/story.ts.
 */
const B0 = "(?<![\\p{L}\\p{M}\\p{N}])", B1 = "(?![\\p{L}\\p{M}\\p{N}])";
const HARD_WORDS = [
  // English: wars and fighting, killing in every wording (stems), disasters with victims, torture and punishment
  "battles?", "wars?", "world\\s+war", "massacr\\p{L}*", "slaughter\\p{L}*", "murder\\p{L}*", "kill\\p{L}*", "perish\\p{L}*", "pillag\\p{L}*", "slain", "assassin\\p{L}*", "bloodshed", "hanged", "lynch\\p{L}*", "sack\\s+of",
  "poison\\p{L}*", "drown\\p{L}*", "invasions?", "invad\\p{L}*", "conquer\\p{L}*", "conquests?", "crusad\\p{L}*", "coloni[sz]\\p{L}*", "raid\\p{L}*", "attack\\p{L}*", "victims?", "genghis", "pompeii", "trojan",
  "bombings?", "bombed", "bombs?", "executions?", "executed", "beheaded", "torture[ds]?", "deaths?", "died", "dead", "sacrific\\p{L}*", "burned", "burnt", "inquisition",
  // Spanish, Tagalog, Hindi (the usual words for war, conquest and death)
  "conquista\\p{L}*", "invasi[o\u00f3]n", "guerra", "murieron", "muerte", "pagpatay", "pinatay", "giyera", "digmaan", "\u092f\u0941\u0926\u094d\u0927", "yuddh", "mare",
];
const HARD_CONFLICT = new RegExp(`${B0}(?:${HARD_WORDS.join("|")})${B1}`, "iu");
/** Serious history, or any of the words above (also when spelled to dodge a filter: spaced letters, k1lled, look-alike letters). Conservative for children: a story about a disaster or a conquest gets cards only. */
export const stagingBlocked = (t: string): boolean => soberTopic(t) || HARD_CONFLICT.test(t) || HARD_CONFLICT.test(normalize(t));

/** Tiny in-memory tally of era fallbacks, per process (counts only, enum keys, for the dev panel). Resets on cold start. */
const MISSES = new Map<string, number>();
export function recordEraMiss(m: EraMiss): void {
  if (!(MISS_REASONS as readonly string[]).includes(m.reason) || !(MISS_CATEGORIES as readonly string[]).includes(m.category)) return;
  const k = `${m.reason}:${m.category}`;
  MISSES.set(k, (MISSES.get(k) ?? 0) + 1);
}
export const eraMissCounts = (): Record<string, number> => Object.fromEntries(MISSES);
export const resetEraMisses = (): void => MISSES.clear();

/** Read at most this many array entries from the model (hostile JSON may be huge). */
const SCAN = 16;

/**
 * `era`: what the model named (anything). `beats`: the raw beats (only `props` and `cam` are read). `text`: every string of
 * the story, for the topic checks and the keyword fallback. `question`: what the visitor asked, if known.
 */
export function stageStory(o: { era?: unknown; beats: readonly unknown[]; text: string; question?: string; /** Browser re-parse of what the server sent: may only NARROW (keep or drop), never add. No era named = no scene, no keyword guess, no generic fallback. */ narrow?: boolean }): Staging {
  const none: Staging = { beats: o.beats.map(() => ({})) };
  const all = `${o.question ?? ""}\n${o.text}`;
  if (stagingBlocked(all)) return none;
  const named = eraById(o.era);
  if (o.narrow && !named) return none; // the server granted no scene (or a blocked story): the browser must not invent one
  // The model's era is authoritative. With none, a keyword in the QUESTION alone (never the story text) only decides that a scene is fine;
  // it is NOT trusted for a dated label: keyword guesses mislabelled ("camels" -> Silk Road), so the picture is the neutral generic place.
  const kw = named ? undefined : o.question ? eraFromText(o.question) : undefined;
  // Allow-list: a scene of a named era only when the QUESTION itself names that era (or one of its strong words). Otherwise the neutral generic place.
  const justified = !named || o.question === undefined || o.question === "" || named.id === "generic" || eraNamedIn(named, o.question);
  const era: Era = named && justified ? named : GENERIC;
  if (era.sober) return none;
  let miss: EraMiss | undefined;
  if (!named || !justified) miss = { reason: !!named || (kw === undefined && (o.era === undefined || o.era === null || o.era === "")) ? "no_era_keyword" : "unknown_era_id", category: missCategory(all) };
  let onStage = 0;
  const seen = new Set<string>();
  const beats = o.beats.map((b): BeatStaging => {
    const raw = b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
    const out: BeatStaging = {};
    if (isCamId(raw.cam)) out.cam = raw.cam;
    if (Array.isArray(raw.props)) {
      const props: string[] = [];
      for (const id of raw.props.slice(0, SCAN)) {
        if (props.length >= MAX_PROPS_PER_BEAT || onStage >= MAX_PROPS_ON_STAGE) break;
        if (typeof id !== "string" || !propOf(era, id) || seen.has(id)) { if (!miss && typeof id === "string" && !seen.has(id)) miss = { reason: "unknown_prop_id", category: missCategory(all) }; continue; } // unknown or repeated: dropped
        seen.add(id); props.push(id); onStage++;
      }
      if (props.length) out.props = props;
    }
    return out;
  });
  return { era: era.id, beats, ...(miss ? { miss } : {}) };
}
