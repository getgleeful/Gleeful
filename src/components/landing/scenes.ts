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
import { PLANS, TRIAL_DAYS } from "@/lib/billing/plans";
import { TASTE_MAX_TURNS } from "@/lib/taste/protocol";

export type SceneId = "classroom" | "egypt" | "rome" | "pacific" | "space" | "evening";

const label = (id: string, fallback: string) => eraById(id)?.label ?? fallback;

/** 1. What is this? The hero's one line under the headline. */
export const HERO_H1 = "An AI tutor for curious kids.";
export const HERO_LINE = "Your child asks Leo or Mia a question. A history question can turn into a short story with pretend pictures.";
/** 2. Can I try it now? The choose card's one paragraph: what it is (it replaces HERO_LINE while the card is up) and the tutor's scope. */
export const CHOOSE_LINE = "Ask Leo or Mia about science, maths, reading, history or the world. A history question can turn into a short story with pretend pictures.";

/** 3. What does it do? Egypt works today; the others are marked "Coming soon" (no 3D files yet). */
export type Showcase = { id: SceneId; place: string; ask: string; soon: boolean; alt: string };
export const SHOWCASE: readonly Showcase[] = [
  { id: "egypt", place: label("egypt", "Ancient Egypt"), ask: "How were the pyramids built?", soon: false, alt: "A drawing of Leo and Mia in a pretend desert with pyramids, a palm tree and the sun." },
  { id: "rome", place: label("rome", "Ancient Rome"), ask: "Who sat in the Colosseum?", soon: true, alt: "A drawing of Leo and Mia in front of a pretend round stone arena with arches, in warm evening light." },
  { id: "pacific", place: label("pacific", "The Pacific Ocean"), ask: "How did sailors cross the Pacific?", soon: true, alt: "A drawing of a voyaging canoe with a sail on a calm sea at dusk, with the first stars out." },
];
export const SHOWCASE_H2 = "Ask about the past, then look around.";
export const SHOWCASE_LINE = "Leo or Mia answers in a sentence or two. For history, the answer can become a short story told one step at a time, with a pretend picture of the place.";
export const PRETEND_LABEL = "A pretend picture to help us imagine, not the real thing.";

/** 4. Is it safe? Each point is backed by the privacy notice, the tutor's rules or the parent area as they are today. */
export const SAFETY_H2 = "Is it safe for my child?";
export const SAFETY: readonly { title: string; body: string }[] = [
  { title: "No recordings", body: "We don't record or keep audio of your child. A question is sent as text to Anthropic (Claude) to write the reply, and Gleeful doesn't save it. If the mic is on, your browser's own speech service (Google, Microsoft or Apple) turns speech into text. Typing works instead." },
  { title: "Learning topics only", body: "The tutor is set up for science, maths, reading, history and the world. It is told never to ask for a name, school or address and to say no to mature or unsafe requests, and links are stripped out. It is an AI, so it can be wrong." },
  { title: "Parents own the profiles", body: "There are no child accounts. In the parent area you add each child; we ask only for a nickname and grade, not a surname, school or birthday. You can withdraw permission any time." },
];

/** 5. What does it cost? Numbers come from the billing rules (tests/landingShell.test.ts keeps them equal to config/pricing.json). */
export const COST_H2 = "What does it cost?";
/* The plan cards, switch, top-ups and trial box are in PlanPicker.tsx, from the same billing rules. */
/** The trial line next to the trial button. "from": the Family plan costs more. */
export const TRIAL_LINE = `${TRIAL_DAYS} days free, then from US$${PLANS.solo.priceUsd} a month. Card required, cancel anytime.`;
/** The same line when Annual is selected. */
export const TRIAL_LINE_YEAR = `${TRIAL_DAYS} days free, then from US$${PLANS.solo.annualUsd} a year. Card required, cancel anytime.`;
/** HONEST STATUS until billing is live. Remove at billing go-live (docs/BILLING_GO_LIVE.md lists it). */
export const PAYMENTS_OFF_LINE = "Payments are not switched on yet, so nothing is charged today.";
/** The free tries line follows the live tutor's state (data-taste on .lp, set by the hero). Without JS the qualified line shows. */
export const TRIES_LIVE = `Try it first: ${TASTE_MAX_TURNS} free questions on this page while the live tutor is on, no card needed.`;
export const TRIES_OFF = "The live tutor is resting right now. The scripted demo lesson still works.";
