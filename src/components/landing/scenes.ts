/**
 * Landing copy (founder, 4 Dec 2026): the page answers a parent's six questions, in order, and nothing else.
 *   1 What is this?          the hero headline + one line (ClassroomHero)
 *   2 Can I try it now?      the Leo / Mia box in the hero (3 free tries, no card)
 *   3 What does it do?       SHOWCASE: a history question can become a short story with pretend pictures
 *   4 Is it safe?            SAFETY: three plain points, each one true today
 *   5 What does it cost?     COST: Solo and Family from src/lib/billing/plans.ts, the card-required trial line
 *   6 Questions?             FAQ (content.ts), then the footer
 * One audience: grown-ups (the kids' copy mode is gone). Every line must be true today; the reviewer checks each one.
 * Copy rules: no "anything" (the tutor's scope is science, maths, reading, history and the world), never "real Egypt"
 * (say "pretend"), no learning-outcome or speed claims, no live-voice or lip-sync claims.
 */
import { eraById } from "@/lib/story/eras";
import { PLANS, TRIAL_DAYS, TRIAL_MINUTES } from "@/lib/billing/plans";
import { TASTE_MAX_TURNS } from "@/lib/taste/protocol";

export type SceneId = "classroom" | "egypt" | "rome" | "pacific" | "space" | "evening";

const label = (id: string, fallback: string) => eraById(id)?.label ?? fallback;

/** 1. What is this? The hero's one line under the headline. */
// Founder, 7 Dec 2026: no "AI" in the headline; it should feel like hiring a tutor. Honesty stays where a child starts talking:
// the picker card and every Ask button say "Live AI tutor".
export const HERO_H1 = "A personal tutor for curious kids.";
export const HERO_LINE = "Your child asks Leo or Mia a question. A history question can turn into a short story with simple cards for the place, date or flag.";
/** 2. Can I try it now? The choose card's one paragraph: what it is (it replaces HERO_LINE while the card is up) and the tutor's scope. */
export const CHOOSE_LINE = "Pick a tutor. Your child can ask about science, math, reading, history, or anything they wonder about.";

/** 3. What does it do? One example that works today (Egypt). Launch copy: nothing on the page is marked "coming soon" (founder, 4 Dec 2026). */
export type Showcase = { id: SceneId; place: string; ask: string; alt: string };
export const SHOWCASE: Showcase = {
  id: "egypt", place: label("egypt", "Ancient Egypt"), ask: "How were the pyramids built?",
  alt: "A drawing of Leo and Mia in a pretend desert with pyramids, a palm tree and the sun.",
};
export const SHOWCASE_H2 = "Ask about the past, then look around.";
export const SHOWCASE_LINE = "Leo or Mia answers in a sentence or two. Ask about history and the answer can become a short story, told in two or three steps, with a simple card for the place, date or flag.";
/** The scene above is drawn art, not something the app generates: say so. */
export const SHOWCASE_CAPTION = "An illustration of the idea.";
export const PRETEND_LABEL = "Pretend picture, not the real place.";

/**
 * 3b. Math (stage E, 4 Dec 2026): the Fair Share Market practice scene from the `market` world (src/lib/worlds/registry.ts): a crate of 12 oranges,
 * 3 baskets, "How many in each basket?" (4). It teaches equal sharing / division, written for about grades 2 to 4. We claim only that: no results,
 * no "mastery". The demo lesson follows a script (it is not the live AI) and the scene says it is pretend.
 */
export const MATH = {
  total: 12, baskets: 3, each: 4,
  kicker: "Math practice",
  h2: "Share fairly, one by one.",
  line: "12 oranges and 3 baskets. Share them out one at a time, so every basket gets the same. Then comes the question.",
  hint: "Scroll down to watch the oranges hop across.",
  question: "How many in each basket?",
  answer: "12 shared equally into 3 baskets is 4 in each.",
  note: "A practice scene from the demo lesson on equal sharing, written for about grades 2 to 4. The demo lesson follows a script; it is not the live AI.",
  label: "Pretend market · a practice scene",
  cta: "Try the demo lesson",
  alt: "Twelve oranges shared equally into three baskets, four in each basket.",
} as const;

/** 4. Is it safe? Each point is backed by the privacy notice, the tutor's rules or the parent area as they are today. */
export const SAFETY_H2 = "Is it safe for my child?";
export const SAFETY: readonly { title: string; body: string }[] = [
  { title: "No recordings", body: "We don't record or keep audio of your child. A question is sent as text to Anthropic (Claude) to write the reply, and Gleeful doesn't save it. If the mic is on, your browser's own speech service (Google, Microsoft or Apple) turns speech into text. Typing works instead." },
  { title: "Learning topics only", body: "The tutor is set up for science, maths, reading, history and the world. It is told never to ask for a name, school or address and to say no to mature or unsafe requests, and links are stripped out. It is an AI, so it can be wrong." },
  { title: "Parents own the profiles", body: "There are no child accounts. In the parent area you add each child; we ask only for a nickname and grade, not a surname, school or birthday. You can withdraw permission any time." },
];

/** 5. What does it cost? Numbers come from the billing rules (tests/landingShell.test.ts keeps them equal to config/pricing.json). */
export const COST_H2 = "Find your Gleeful plan.";
/* The plan cards, switch, top-ups and trial box are in PlanPicker.tsx, from the same billing rules. */
/** What the trial includes besides the days: the cap on tutoring time, from the same constant the server enforces (plans.ts TRIAL_MINUTES). */
export const TRIAL_CAP = `up to ${TRIAL_MINUTES % 60 === 0 ? `${TRIAL_MINUTES / 60} hours` : `${TRIAL_MINUTES} minutes`} of tutoring`;
/** The trial line (paywall, FAQ-style places): days, the cap, then the money. "from": the Family plan costs more. */
export const TRIAL_LEAD = `${TRIAL_DAYS} days free, with ${TRIAL_CAP}.`;
/** The money half, shown under the trial box heading (which already states the days and the cap). */
export const TRIAL_MONEY = `Then from US$${PLANS.solo.priceUsd} a month. Card required, cancel anytime.`;
export const TRIAL_MONEY_YEAR = `Then from US$${PLANS.solo.annualUsd} a year. Card required, cancel anytime.`;
export const TRIAL_LINE = `${TRIAL_LEAD} ${TRIAL_MONEY}`;
/** The same line when Annual is selected. */
export const TRIAL_LINE_YEAR = `${TRIAL_LEAD} ${TRIAL_MONEY_YEAR}`;
/** The free tries line follows the live tutor's state (data-taste on .lp, set by the hero). Without JS the qualified line shows. */
export const TRIES_LIVE = `Try it first: ask Leo or Mia ${TASTE_MAX_TURNS} questions free, right here. No card.`;
export const TRIES_OFF = "Leo and Mia are on a short break. Come back soon to try them free, no card.";

/**
 * The one stage (docs/LANDING_DIRECTION.md "Step 2: one stage"): five beats on one pinned stage, in page order (stage E added the math beat between the past and safety).
 * `pill` is the dot's label (shown on hover and focus); `name` is the beat's full name.
 */
export const BEATS = [
  { n: 1, id: "beat-hello", pill: "Hello", name: "Hello" },
  { n: 2, id: "beat-past", pill: "The past", name: "Ask about the past" },
  { n: 3, id: "beat-math", pill: "Math", name: "Fair Share Market" },
  { n: 4, id: "beat-safe", pill: "Safe", name: "Is it safe" },
  { n: 5, id: "beat-cost", pill: "Plans", name: "What it costs" },
] as const;
export type BeatN = (typeof BEATS)[number]["n"];
