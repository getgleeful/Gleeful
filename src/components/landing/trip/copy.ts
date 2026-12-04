import { TASTE_MAX_TURNS } from "@/lib/taste/protocol";
/**
 * The field trip's words (founder brief, 5 Dec 2026). Plain, short, written for parents. No em dashes, no dash rules.
 * Founder decision, 5 Dec 2026 (after the reviewer flagged it): the hero keeps "see the answer come to life" with NO extra caption over the
 * drawn scenes (an added line felt redundant). Do not re-add "illustration" / "examples" captions without asking him.
 * Scrolling and tapping a story object only move pictures. The one way a scene reaches the LIVE tutor is its "Ask ... this, live" button,
 * which says it uses a free try (founder, 5 Dec 2026: the free tries are the live AI in action).
 * Facts: the stone note follows the wall painting in the tomb of Djehutihotep (a worker pours water in front of a sledge) and the 2014
 * friction study of wet sand (Fall et al., Physical Review Letters); we say "easier to pull", never a number.
 */
export const HERO_COPY = {
  line: "Ask Leo or Mia a question and see the answer come to life.",
  meet: "Meet your tutor",
  explore: "Scroll to explore",
  board: "How were the pyramids built?",
} as const;

export const EGYPT_COPY = {
  place: "Ancient Egypt",
  question: "How were the pyramids built?",
  line: "One huge stone at a time. Workers pulled each block across the sand on a wooden sledge.",
  hint: "Tap the stone to look closer",
  stoneLabel: "Look closer at the stone",
  noteTitle: "Why pour water on the sand?",
  ask: "Ask Leo",
  who: "leo",
  note: "Damp sand is firmer than dry sand, so the sledge slid over it far more easily. A painting in an ancient Egyptian tomb shows a worker pouring water in front of a sledge.",
} as const;

export const MARKET_COPY = {
  place: "At the market",
  question: "If we share 12 oranges equally, how many go in each basket?",
  line: "Keep scrolling to share them out, one at a time.",
  answer: "12 divided by 3 equals 4. Each basket gets 4 oranges.",
  ask: "Ask Mia",
  who: "mia",
} as const;

/** Under every live button: what it costs the visitor. */
export const ASK_NOTE = `Live AI tutor. Uses 1 of your ${TASTE_MAX_TURNS} free tries.`;

export const SPACE_COPY = {
  place: "Outer space",
  question: "Why does the Moon change shape?",
  line: "The Sun always lights half of the Moon. Keep scrolling to send the Moon around Earth.",
  hint: "Tap the Moon to look closer",
  moonLabel: "Look closer at the Moon",
  noteTitle: "It only looks like it changes",
  note: "Sunlight lights up one half of the Moon. As the Moon moves around Earth, we see different amounts of that bright half. South of the equator the same phases look flipped.",
  fromEarth: "From Earth",
  sunlight: "Sunlight",
  scale: "Not to scale",
  ask: "Ask Leo",
  who: "leo",
} as const;

export const STORY_COPY = {
  place: "Story time",
  title: "The Quiet Fox",
  before: "When the moon rose, the fox ",
  word: "crept",
  after: " past the sleeping dog.",
  wordLabel: "crept: what does it mean?",
  meaning: "Moved slowly and quietly.",
  question: "Why might the fox be moving so quietly?",
  clue: "The dog is asleep. Maybe the fox is trying not to wake it.",
  ask: "Ask Mia",
  who: "mia",
} as const;

export const FINALE_COPY = { h: "What would you ask?", go: "Meet your tutor" } as const;
