/**
 * Fixed words for the landing story (never model text). Honesty: nothing here says the facts are checked; the card's own
 * fine print says "It's an AI and can be wrong". Errors never blame the visitor and always give the next step.
 */
export const MORE_ASK = "Yes, please tell me more.";
export const STORY_CLOSER = "No problem! Ask me something else, or tap an idea.";

export type MoreFail = "offline" | "trouble" | "busy" | "rate" | "slow";
export function moreFailCopy(kind: MoreFail, name: string): string {
  switch (kind) {
    case "offline": return "The internet seems to be off. Check it, then tap Yes again.";
    case "busy": return "Lots of people are asking right now. Please try again in a little while.";
    case "rate": return "That was quick! Wait a few seconds, then tap Yes again.";
    case "slow": return `${name} is taking too long. That's on us, not you. Tap Yes to try again, or Not now.`;
    default: return `${name} couldn't carry on just now. That's on us, not you. Tap Yes to try again, or Not now.`;
  }
}
export const tryNote = (left: number) => `Yes uses one try. You have ${left} left.`;
/** Shown while the next part is on its way, beside a Not now button (so Escape is never the only way out). */
export const WAITING_NOTE = "Getting the next part…";
export const SOUND_NOTE = "No sound this time, so you can read along.";

/** The chooser after a history answer (1 Dec 2026): no extra try is used, nothing starts by itself, Esc = quick. */
export const CHOOSE_ASK = "How much would you like to hear?";
export const CHOOSE_ASK_SOBER = "This is a serious part of history. How much would you like to hear?";
export const CHOOSE_NOTE = "This does not use a try. Esc picks the quick version.";
