/**
 * Fixed words for the landing story (never model text). Honesty: nothing here says the facts are checked; the card's own
 * fine print says "It's an AI and can be wrong". Errors never blame the visitor and always give the next step.
 */
export const MORE_ASK = "Yes, please tell me more.";
export const STORY_CLOSER = "No problem! Ask me something else, or tap an idea.";

export type MoreFail = "offline" | "trouble" | "busy" | "rate";
export function moreFailCopy(kind: MoreFail, name: string): string {
  switch (kind) {
    case "offline": return "The internet seems to be off. Check it, then tap Yes again.";
    case "busy": return "Lots of people are asking right now. Please try again in a little while.";
    case "rate": return "That was quick! Wait a few seconds, then tap Yes again.";
    default: return `${name} couldn't carry on just now. That's on us, not you. Tap Yes to try again, or Not now.`;
  }
}
export const tryNote = (left: number) => `Yes uses one try. You have ${left} left.`;
export const SOUND_NOTE = "No sound this time, so you can read along.";
