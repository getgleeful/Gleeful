/**
 * Does this question look like one that should be taught as a story (a person, event, place or period in history,
 * geography or culture, any country)? A small whole-word heuristic, used ONLY for counts in the logs (did the model
 * skip story mode, or did validation drop it?) and in tests. It never changes what the child gets and never
 * triggers a second model call. Not a classifier: it can miss a phrasing or over-match, which only skews a counter.
 * Sensitive topics (current politics, living leaders, present-day disputes, doctrine) are excluded on purpose.
 */
import { sensitiveBeatText, sensitiveTopic, soberTopic, touchesGroupOrAtrocity, warTopic } from "./sensitive";

const KEYWORDS = [
  "pharaoh", "pharaohs", "pyramid", "pyramids", "mummy", "mummies", "ancient", "medieval", "middle ages", "dynasty", "dynasties",
  "empire", "empires", "emperor", "empress", "king", "queen", "kingdom", "prince", "princess", "knight", "knights", "viking", "vikings",
  "samurai", "pirate", "pirates", "explorer", "explorers", "civilization", "civilisation", "civilizations", "tribe", "tribes",
  "revolution", "independence", "colony", "colonies", "war", "wars", "battle", "battles", "conquer", "conquered", "conquest", "invaded", "invasion",
  "titanic", "napoleon", "cleopatra", "caesar", "alexander the great", "genghis khan", "columbus", "magellan", "gandhi", "lincoln", "washington",
  "rome", "roman", "romans", "greece", "greek", "greeks", "egypt", "egyptian", "egyptians", "maya", "mayan", "aztec", "aztecs", "inca", "incas",
  "mongol", "mongols", "ottoman", "byzantine", "china", "chinese", "india", "indian", "japan", "japanese", "africa", "african",
  "great wall", "silk road", "stone age", "bronze age", "iron age", "renaissance", "history", "historical", "long ago", "in the past",
  "first world war", "second world war", "world war", "wwii", "ww2", "ww1", "cold war", "moon landing", "wright brothers",
  "dinosaur", "dinosaurs", "mammoth", "mammoths",
];
const KW = new RegExp(`\\b(?:${KEYWORDS.map((k) => k.replace(/ /g, "\\s+")).join("|")})\\b`, "i");
/** "Who was / who is the last ...", "tell me about", "what happened", "why did the ... sink / collapse" and a year or BC/AD. */
const SHAPE = /\bwho\s+(?:was|were|is|are)\s+(?:the\s+)?(?:first|last|greatest|famous|[A-Z][a-z]+)|\btell\s+me\s+(?:a\s+story\s+)?about\b|\btell\s+me\s+the\s+story\b|\bwhat\s+happened\s+(?:to|in|at|when|after)\b|\bwhy\s+did\s+(?:the\s+)?[\p{L}' -]{2,40}?\s(?:sink|collapse|surrender|invade|conquer|migrate|fall)\b|\b\d{1,4}\s*(?:BC|BCE|AD|CE)\b|\b(?:1[0-9]{3}|[3-9][0-9]{2})\b/iu;
/** Skills and plain science or number questions are never story questions. */
const SKILL = /^\s*[\d\s+\-*/x×÷=().,%^]+\s*\??\s*$|\b(?:photosynthesis|fraction|fractions|algebra|equation|multiply|divide|add|subtract|solve|spell|grammar|noun|verb|adjective|graph|area|perimeter|gravity|atom|molecule|cell|plants? make)\b/i;

export function storyExpected(text: string): boolean {
  const t = String(text ?? "").trim();
  if (t.length < 4 || t.length > 400) return false;
  if (sensitiveTopic(t)) return false;
  if (SKILL.test(t) && !/\b(?:pharaoh|ancient|empire|history|war|king|queen|rome|roman|egypt)\b/i.test(t)) return false;
  return KW.test(t) || SHAPE.test(t);
}

/**
 * Is a spoken answer too sensitive to play next to a story? When the child's QUESTION was ordinary history (a story question, a war or
 * a serious-history topic that already passed the strict check) the answer gets the NARROW list, so "Anne Frank was a Jewish girl" is fine;
 * otherwise the strict list applies. Without a question (a tapped Yes) the narrow list is used.
 */
export function spokenSensitive(say: string, question?: string): boolean {
  if (question === undefined) return sensitiveBeatText(say);
  const histQ = !sensitiveTopic(question) && (storyExpected(question) || warTopic(question) || soberTopic(question));
  return histQ ? sensitiveBeatText(say) : sensitiveTopic(say);
}

/**
 * The story OFFER (founder, 1 Dec 2026): when a benign history or "how did it happen / how does it work" question got a plain answer (the model made no
 * story, or validation dropped it), the child also gets one tappable "Tell me the story" chip. Tapping it is an ordinary question (same caps, same
 * tapped-Yes cost, 800 cap, same validators); the gates re-run on the ORIGINAL question (joined to the tap) and on the returned beats. HARD topics
 * (hateful, politics, leaders, doctrine claims, contested claims, graphic atrocity) never get the offer.
 */
export const OFFER_LABEL = "Tell me the story";
export const isOffer = (text: string): boolean => text.trim().toLowerCase() === OFFER_LABEL.toLowerCase();
/** The text the safety gates and the story check see: the original question joined to an offer tap. */
export const questionFor = (text: string, previous?: string): string => (isOffer(text) && previous ? `${previous}\n${text}` : text);
const HOWQ = /(?<![\p{L}\p{N}])(?:(?:how|why)\s+(?:did|was|were)|what\s+happened)(?![\p{L}\p{N}])/iu;
export function offerEligible(question: string, plainReply: string): boolean {
  // Stricter option (reviewer): a question that names a group, a religion or an atrocity maker never gets the chip, even a plain history one ("why did the Nazis hate Jewish people"): plain answer only.
  if (isOffer(question) || touchesGroupOrAtrocity(question) || sensitiveTopic(question) || sensitiveTopic(plainReply) || sensitiveBeatText(plainReply)) return false;
  if (storyExpected(question)) return true;
  return HOWQ.test(question) && !SKILL.test(question);
}
