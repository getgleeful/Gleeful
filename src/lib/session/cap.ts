/**
 * How long one lesson may run before it ends on its own, and when to suggest a break.
 *
 * Founder, 11 Dec 2026: a 15-minute hard stop cut off a good lesson for a family on a plan.
 * Families (signed in, permission given) pay for hours, so their lesson is not cut at 15 minutes:
 * the tutor suggests a stretch break at 45 minutes (the child can keep going) and only a tab left
 * open for two hours ends by itself. The free taste for visitors keeps the short cap: that is the
 * one place a cap protects spend. Spend for families is still capped on the server (hours, voice).
 */
export interface CapPolicy {
  /** Minutes until the lesson ends by itself. */
  capMin: number;
  /** Minutes until a gentle break suggestion, or null for none. */
  breakMin: number | null;
  family: boolean;
}

const num = (v: string | undefined, dflt: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : dflt;
};

export const TASTE_CAP_MIN = num(process.env.NEXT_PUBLIC_MAX_SESSION_MINUTES, 15, 1, 60);
export const FAMILY_CAP_MIN = num(process.env.NEXT_PUBLIC_FAMILY_SESSION_MINUTES, 120, 30, 240);
export const FAMILY_BREAK_MIN = num(process.env.NEXT_PUBLIC_FAMILY_BREAK_MINUTES, 45, 10, 120);

export function capPolicy(p: { signedIn: boolean; consented: boolean }): CapPolicy {
  if (p.signedIn && p.consented) return { capMin: FAMILY_CAP_MIN, breakMin: FAMILY_BREAK_MIN < FAMILY_CAP_MIN ? FAMILY_BREAK_MIN : null, family: true };
  return { capMin: TASTE_CAP_MIN, breakMin: null, family: false };
}

export function capText(p: CapPolicy): string {
  return p.family
    ? `That's ${p.capMin >= 60 && p.capMin % 60 === 0 ? `${p.capMin / 60} hour${p.capMin === 60 ? "" : "s"}` : `${p.capMin} minutes`} of learning. Great work today! Tap Start to carry on.`
    : `That's the ${p.capMin}-minute session limit. Great work today!`;
}

export function breakText(min: number): string {
  return `${min} minutes of learning! A quick stretch or a drink of water might feel good. Close this to keep going.`;
}

/** How long to wait for the tutor to finish the line he is saying before the lesson ends. */
export const CAP_FINISH_LINE_MS = 20_000;
