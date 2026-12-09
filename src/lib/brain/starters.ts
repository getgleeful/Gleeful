import { skillStatus, type LearnerProfile } from "@/lib/learner/profile";
import type { Choice } from "@/lib/scene/commands";

/**
 * The three topic buttons under the opening hello (founder, 10 Dec 2026: "randomize every time a child starts or resumes a
 * session, and make the brain grab patterns from the child's previous lessons").
 *
 * With the AI tutor, any starter works: the button's label goes to the tutor as what the child chose. Without the AI (a
 * visitor's sample, or the AI out of reach) only the prepared lessons can answer, so only those are offered.
 *
 * Patterns use only the stored lesson record (skills tried, right or wrong); nothing is guessed about the child.
 *  1. A skill the child missed and has not yet got right later comes back first ("Again: ...").
 *  2. A new topic from the subject the child has spent the most time on.
 *  3. Something from a different subject, so the three are never all the same kind.
 * The rest is random, and the order is shuffled.
 */
export type Subject = "science" | "math" | "geography" | "history" | "english";
export interface Starter { id: string; label: string; subject: Subject; /** The lesson skill this starter teaches, if there is one. */ skill?: string }

/** Answered by the prepared lesson too (scriptedBrain handles these choice ids). */
export const SCRIPTED_STARTERS: Starter[] = [
  { id: "mars", label: "Mars (science)", subject: "science", skill: "science.mars.red_color" },
  { id: "market", label: "Sharing equally (math)", subject: "math", skill: "math.division.equal_share" },
  { id: "fractions", label: "Fraction bars", subject: "math" },
  { id: "numberline", label: "Number line", subject: "math" },
];

/** AI tutor only. Labels are short questions a child would ask; each is safe to send to the tutor as the child's choice. */
export const AI_STARTERS: Starter[] = [
  { id: "s_mars", label: "Why is Mars red?", subject: "science", skill: "science.mars.red_color" },
  { id: "s_dolphin", label: "Is a dolphin a fish?", subject: "science", skill: "science.animals.ocean_mammals" },
  { id: "s_sloth", label: "Why are sloths so slow?", subject: "science", skill: "science.habitats.amazon" },
  { id: "s_butterfly", label: "How do caterpillars become butterflies?", subject: "science", skill: "science.lifecycles.butterfly" },
  { id: "s_cows", label: "What do cows give us?", subject: "science", skill: "science.animals.farm_products" },
  { id: "s_moon", label: "Why do footprints stay on the Moon?", subject: "science", skill: "science.space.moon" },
  { id: "s_rainforest", label: "Explore a rainforest", subject: "science", skill: "science.habitats.rainforest_layers" },
  { id: "s_bulb", label: "How does a light bulb light up?", subject: "science" },
  { id: "s_daynight", label: "Why do we have day and night?", subject: "science" },
  { id: "s_volcano", label: "What's inside a volcano?", subject: "science" },
  { id: "s_plants", label: "How do plants drink water?", subject: "science" },
  { id: "s_share", label: "Share cookies equally", subject: "math", skill: "math.division.equal_share" },
  { id: "s_fractions", label: "Fraction bars", subject: "math" },
  { id: "s_numberline", label: "Number line jumps", subject: "math" },
  { id: "s_count", label: "Count the farm animals", subject: "math" },
  { id: "s_times", label: "Times tables, the fun way", subject: "math" },
  { id: "s_half", label: "What is half of something?", subject: "math" },
  { id: "s_desert", label: "What makes a desert?", subject: "geography", skill: "geography.biomes.desert" },
  { id: "s_island", label: "What is an island?", subject: "geography", skill: "geography.landforms.island" },
  { id: "s_city", label: "City or countryside?", subject: "geography", skill: "geography.communities.urban_rural" },
  { id: "s_pyramids", label: "How were the pyramids built?", subject: "history" },
  { id: "s_vikings", label: "Who were the Vikings?", subject: "history" },
  { id: "s_dinosaurs", label: "What did dinosaurs eat?", subject: "science" },
  { id: "s_story", label: "Make up a story with me", subject: "english" },
  { id: "s_rhymes", label: "A rhyming words game", subject: "english" },
];

const subjectOfSkill = (skill: string): Subject | undefined => {
  const head = skill.split(".")[0];
  return (["science", "math", "geography", "history", "english"] as const).find((s) => s === head);
};

function shuffle<T>(xs: T[], rnd: () => number): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Three starters for the opening hello. `ai`: the AI tutor is answering this lesson. */
export function pickStarters(profile: LearnerProfile, ai: boolean, rnd: () => number = Math.random): Choice[] {
  // Without the AI: the two full prepared lessons (Mars, the market) always, plus one of the board tools, in a random order.
  if (!ai) return shuffle([SCRIPTED_STARTERS[0], SCRIPTED_STARTERS[1], shuffle(SCRIPTED_STARTERS.slice(2), rnd)[0]], rnd).map(({ id, label }) => ({ id, label }));
  const pool = shuffle(AI_STARTERS, rnd);
  const picked: Starter[] = [];
  const out: Choice[] = [];
  const take = (s: Starter | undefined, label = s?.label) => {
    if (!s || picked.some((p) => p.id === s.id || (p.skill && p.skill === s.skill)) || out.length >= 3) return;
    picked.push(s); out.push({ id: s.id, label: label! });
  };
  const skills = [...new Set(profile.attempts.map((a) => a.skill))];
  // 1. Missed and not yet got right later: offer it again (one only).
  const missed = shuffle(skills.filter((k) => skillStatus(profile.attempts, k).kind === "learning"), rnd);
  for (const k of missed) { const s = pool.find((x) => x.skill === k); if (s) { take(s, `Again: ${s.label}`); break; } }
  // 2. Something new in the subject they have practised most.
  const counts = new Map<Subject, number>();
  for (const a of profile.attempts) { const sub = subjectOfSkill(a.skill); if (sub) counts.set(sub, (counts.get(sub) ?? 0) + 1); }
  const fav = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (fav) take(pool.find((s) => s.subject === fav && !(s.skill && skills.includes(s.skill)) && !picked.includes(s)));
  // 3. A different subject from everything picked so far, then anything, preferring a subject not yet on screen.
  while (out.length < 3) {
    const fresh = pool.find((s) => !picked.includes(s) && !picked.some((p) => p.subject === s.subject) && !(s.skill && picked.some((p) => p.skill === s.skill)));
    const any = pool.find((s) => !picked.includes(s) && !(s.skill && picked.some((p) => p.skill === s.skill)));
    const next = fresh ?? any;
    if (!next) break;
    take(next);
  }
  return shuffle(out, rnd);
}
