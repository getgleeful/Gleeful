/**
 * The language a child learns in (founder, 12 Dec 2026: "make sure in terms of localization it's global"). A parent picks it on the
 * child's profile; the tutor then speaks and writes in it from the first hello and the microphone listens in it. The app's own
 * buttons and screens are still in English. Codes fit the database check on learners.language (two letters), so Filipino is "tl".
 *
 * Honest limits: voice quality in each language is not measured here; the extra code-side safety word lists are strongest in English.
 */
export const LANGUAGES = [
  { id: "en", label: "English", inEnglish: "English", speech: "en-US" },
  { id: "tl", label: "Filipino", inEnglish: "Filipino (Tagalog)", speech: "fil-PH" },
  { id: "es", label: "Español", inEnglish: "Spanish", speech: "es-ES" },
  { id: "fr", label: "Français", inEnglish: "French", speech: "fr-FR" },
  { id: "de", label: "Deutsch", inEnglish: "German", speech: "de-DE" },
  { id: "it", label: "Italiano", inEnglish: "Italian", speech: "it-IT" },
  { id: "pt", label: "Português", inEnglish: "Portuguese", speech: "pt-BR" },
  { id: "id", label: "Bahasa Indonesia", inEnglish: "Indonesian", speech: "id-ID" },
] as const;
export type LanguageId = (typeof LANGUAGES)[number]["id"];
export const DEFAULT_LANGUAGE: LanguageId = "en";
const IDS: readonly string[] = LANGUAGES.map((l) => l.id);
export const isLanguageId = (v: unknown): v is LanguageId => typeof v === "string" && IDS.includes(v);
/** Anything unknown (an older row, a tampered value) is English. */
export const languageOf = (v: unknown): LanguageId => (isLanguageId(v) ? v : DEFAULT_LANGUAGE);
export const languageInfo = (id: LanguageId) => LANGUAGES.find((l) => l.id === id)!;
/** The microphone's language tag for a child. */
export const speechTag = (v: unknown): string => languageInfo(languageOf(v)).speech;
