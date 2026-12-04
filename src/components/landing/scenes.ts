/**
 * The six landing scenes (docs/LANDING_DIRECTION.md section 2), as data. Step 1 renders them as a server-rendered shell:
 * one section per scene, a still poster of our own, the copy line. The scroll timeline (step 2) will drive the shared 3D
 * stage from this same list. Scene 1 is the live classroom hero (it carries the page's h1); scenes 2-6 each have an h2.
 *
 * Copy rules: warm and plain, no "anything" (overclaims the tutor's scope), no learning-outcome or speed claims, never
 * "real Egypt" (say "pretend"). Era names come from ERAS (src/lib/story/eras.ts). The kids line never mentions money.
 */
import { eraById } from "@/lib/story/eras";
import { PLANS, TRIAL_DAYS } from "@/lib/billing/plans";

export type Audience = "grownups" | "kids";
export type SceneId = "classroom" | "egypt" | "rome" | "pacific" | "space" | "evening";

/** `?for=kids` shows the kids' words; anything else (missing, hostile, repeated) is the grown-ups' default. */
export function audienceOf(v: unknown): Audience {
  return v === "kids" ? "kids" : "grownups";
}

const label = (id: string, fallback: string) => eraById(id)?.label ?? fallback;

export type Scene = {
  id: SceneId;
  /** Shown over the poster: what the picture is, in our words. */
  place: string;
  /** Preview: no 3D files for this scene yet (the page says so). */
  preview: boolean;
  /** Science scenes say "simulation" instead of "pretend picture". */
  sim?: boolean;
  h2: Record<Audience, string>;
  line: Record<Audience, string>;
  /** Shown instead of `line` when the live tutor is switched off (the hero sets data-taste="unavailable" on .lp). */
  offLine?: Record<Audience, string>;
  /** Alt text for the poster (it is a real picture of the scene, so not decorative). */
  alt: string;
};

export const SCENES: readonly Scene[] = [
  {
    id: "egypt", place: label("egypt", "Ancient Egypt"), preview: false,
    h2: { grownups: "Ask how the pyramids were built.", kids: "Ask how the pyramids were built." },
    line: {
      grownups: "The tutor answers in a sentence or two, and can take your child into a pretend picture of the place, one short step at a time.",
      kids: "Leo takes you there. Sand, sunshine and a very big pyramid.",
    },
    alt: "A drawing of Leo and Mia in a pretend desert with pyramids, a palm tree and the sun.",
  },
  {
    id: "rome", place: label("rome", "Ancient Rome"), preview: true,
    h2: { grownups: "Ask who sat in the Colosseum.", kids: "Ask who sat in the Colosseum." },
    line: {
      grownups: "History, science, maths, reading and the world. Most answers end with a question back to your child.",
      kids: "Walk past the big stone arches and look around with Leo.",
    },
    alt: "A drawing of Leo and Mia in front of a pretend round stone arena with arches, in warm evening light.",
  },
  {
    id: "pacific", place: label("pacific", "The Pacific Ocean"), preview: true,
    h2: { grownups: "Ask how sailors crossed the Pacific.", kids: "Ask how sailors crossed the Pacific." },
    line: {
      grownups: "Stories from all over the world, told kindly and simply, from voyaging canoes to the Nile.",
      kids: "Ride the waves at sunset, with the stars as your map.",
    },
    alt: "A drawing of a voyaging canoe with a sail on a calm sea at dusk, with the first stars out.",
  },
  {
    id: "space", place: "Mars, a simulation", preview: false, sim: true,
    h2: { grownups: "Ask why Mars is red.", kids: "Ask why Mars is red." },
    line: {
      grownups: "Science trips are simulations: a way to imagine the place, not the real thing.",
      kids: "Helmets on. Look at the red dust from up close.",
    },
    alt: "A drawing of Leo and Mia in space helmets, with a red planet and stars behind them.",
  },
  {
    id: "evening", place: "Back in the classroom", preview: false,
    h2: { grownups: "Your turn. Ask Leo or Mia something.", kids: "Your turn. Ask Leo or Mia something." },
    line: {
      grownups: "3 free tries when the live tutor is on, no card needed.",
      kids: "You get 3 free tries when Leo and Mia are awake.",
    },
    offLine: {
      grownups: "The live tutor is resting right now. The scripted demo lesson still works.",
      kids: "Leo and Mia are resting right now. The demo lesson still works.",
    },
    alt: "A drawing of Leo and Mia in the classroom in the evening, a lamp on and a question on the board.",
  },
];

/** The trial line next to the trial button. Price and days come from the billing rules (src/lib/billing/plans.ts),
 *  which tests/landingShell.test.ts keeps equal to config/pricing.json. "from": the Family plan costs more. */
export const TRIAL_LINE = `${TRIAL_DAYS} days free, then from US$${PLANS.solo.priceUsd} a month. Card required, cancel anytime.`;
/** HONEST STATUS until billing is live. Remove at billing go-live (docs/BILLING_GO_LIVE.md lists it). */
export const PAYMENTS_OFF_LINE = "Payments are not switched on yet, so nothing is charged today.";

export const HERO_SUB: Record<Audience, string> = {
  grownups: "An AI tutor for kids, in a friendly 3D classroom.",
  kids: "Leo and Mia love a good question.",
};
