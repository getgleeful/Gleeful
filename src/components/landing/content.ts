import { PLANS, TOPUP_PACKS, TRIAL_DAYS } from "@/lib/billing/plans";
import { TRIAL_CAP } from "./scenes";

/**
 * Questions parents ask (the landing's FAQ after the stage, and /faq). Founder, 4 Dec 2026: real questions in a parent's voice,
 * short confident answers, no staging words. Every sentence is backed by code or a page, noted per item:
 *   do        src/lib/taste/server/prompt.ts + src/lib/brain/server/prompt.ts (short answer, story for history, "explain it a different way")
 *   homework  src/lib/brain/server/prompt.ts PROBLEM_RULES (lessons: one step at a time, the child does the working)
 *   wrong     both prompts: "Only state facts you are sure of ... say I'm not sure and suggest finding out together with a grown-up"
 *   privacy   SAFETY in scenes.ts and the privacy notice (text to Anthropic, not saved; no audio; parent-owned profiles)
 *   hours     src/lib/billing/plans.ts (PLANS, TOPUP_PACKS, HOURS_ESTIMATE_NOTE), the parent area's usage bar (BillingSection.tsx)
 *   trial     plans.ts TRIAL_DAYS, BillingSection.tsx "Manage billing or cancel", /refunds
 *   ages      grade 0-12 profiles, browser app, still pictures where 3D is off (eraGate.ts, the landing poster)
 * Numbers are never typed here: tests/landingShell.test.ts checks them against plans.ts.
 */
const h = (min: number) => Math.round(min / 60);
const pack = (p: keyof typeof TOPUP_PACKS) => `${h(TOPUP_PACKS[p].minutes)} hours for US$${TOPUP_PACKS[p].priceUsd}`;

export type Faq = { q: string; a: string; link?: { href: string; label: string } };
/** Which hour packs can be bought (the product catalog, src/lib/billing/catalog.ts): the FAQ offers only those. */
export type Packs = { topup5: boolean; topup10: boolean };
const packLine = (p: Packs) => {
  const on = (["topup5", "topup10"] as const).filter((k) => p[k]).map(pack);
  return on.length ? ` Running low? Add ${on.join(" or ")}.` : "";
};
export function faqItems(packs: Packs = { topup5: false, topup10: false }): readonly Faq[] { return [
  { q: "What does my child actually do?",
    a: "Asks Leo or Mia a question about science, maths, reading, history or the world, typed or out loud, and gets a short, friendly answer. History questions can become a short story, told in two or three steps, with simple cards for the place, date or flag. After it explains an idea or a skill, the tutor checks it made sense and, if it didn't, explains it a different way. Gleeful is paid for by families, not advertisers." },
  { q: "Will it just give them the homework answer?",
    a: "No. In lessons, when your child brings a problem, the tutor asks what they already know and gives one step or hint at a time. Your child does the working, and the tutor checks each step. After a second miss, it walks through the problem and asks your child to redo a similar one." },
  { q: "What if the tutor gets something wrong?",
    a: "It can: it's an AI. It is told to say only what it is sure of, and to say “I'm not sure, let's find out together with a grown-up” when it isn't. For anything that matters, check it together." },
  { q: "Who hears my child, and what do you keep?",
    a: "We never record your child's voice. If the mic is on, the browser's own speech service (Google, Microsoft or Apple) turns speech into text; typing works instead. The question goes as text to Anthropic's Claude to write the reply, and Gleeful doesn't save it. Children have no accounts: you add each child with a nickname and a grade, nothing more. We keep your plan and how much lesson time was used.",
    link: { href: "/privacy", label: "Read the privacy notice" } },
  { q: "How much time do we get, and what if we run out?",
    a: `Solo is up to ${h(PLANS.solo.monthlyMinutes)} hours a month for one child. Family is up to ${h(PLANS.family.monthlyMinutes)} hours a month for up to ${PLANS.family.maxChildren} children. Hours reset every month, and the parent area shows how much is left.${packLine(packs)}` },
  { q: "How does the free trial work, and how do I cancel?",
    a: `${TRIAL_DAYS} days free with a card, and the trial includes ${TRIAL_CAP}. You're charged on day ${TRIAL_DAYS + 1} unless you cancel first. Cancel yourself any time from the parent area (Manage billing), and your plan runs to the end of what you've paid for.`,
    link: { href: "/refunds", label: "Cancelling and refunds" } },
  { q: "What ages is it for, and do we install anything?",
    a: "Kindergarten to grade 12: you set your child's grade and the tutor pitches to it. Nothing to install. It runs in the browser on phones, tablets and laptops, and older devices show still pictures instead of 3D." },
]; }
/** The FAQ with no hour packs configured (the safe default). Pages that know the catalog call faqItems(catalog). */
export const FAQ = faqItems();
