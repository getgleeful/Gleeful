import { EGYPT_COPY, MARKET_COPY, PHASE_SAY, SPACE_COPY, STORY_COPY } from "@/components/landing/trip/copy";

/**
 * The field trip's tutor voice clips (founder, 5 Dec 2026). Sixteen short, fixed recordings of the lines the tutors say in the speech bubbles,
 * made with ElevenLabs in the same two voices as the live tutor (Leo and Mia). They are the landing's own recordings of its own lines:
 * no microphone, no child data, no model call. The lines are keyed by their EXACT text from copy.ts, so a copy edit that is not re-recorded
 * simply stays silent (and tests/voiceClips.test.ts fails until the clip and the table are updated).
 * Files: public/assets/audio/landing/voice/<stem>.mp3 and .ogg (VOICE_BASE in config.ts).
 */
/** line text -> file stem. Lines with no clip (for example "3 shared out so far. Keep going.") are not listed and play nothing. */
export const VOICE_LINES: Readonly<Record<string, string>> = {
  [EGYPT_COPY.line]: "leo-egypt-line",
  [EGYPT_COPY.say2]: "leo-egypt-say2",
  [EGYPT_COPY.note]: "leo-egypt-note", // the note that opens when the stone is tapped (founder, 6 Dec 2026)
  [SPACE_COPY.line]: "leo-space-line",
  [PHASE_SAY["Full Moon"]]: "leo-phase-full-moon",
  [PHASE_SAY["Waning Gibbous"]]: "leo-phase-waning-gibbous",
  [PHASE_SAY["Last Quarter"]]: "leo-phase-last-quarter",
  [PHASE_SAY["Waning Crescent"]]: "leo-phase-waning-crescent",
  [PHASE_SAY["New Moon"]]: "leo-phase-new-moon",
  [PHASE_SAY["Waxing Crescent"]]: "leo-phase-waxing-crescent",
  [PHASE_SAY["First Quarter"]]: "leo-phase-first-quarter",
  [PHASE_SAY["Waxing Gibbous"]]: "leo-phase-waxing-gibbous",
  [MARKET_COPY.line]: "mia-market-line",
  [MARKET_COPY.sayEnd]: "mia-market-end",
  [STORY_COPY.say]: "mia-story-say",
  [STORY_COPY.clue]: "mia-story-clue",
};
export const VOICE_STEMS: readonly string[] = Object.values(VOICE_LINES);

/** The stem for a line, or null when there is no recording of it. */
export function voiceStemFor(text: string): string | null {
  return Object.hasOwn(VOICE_LINES, text) ? VOICE_LINES[text] : null;
}
