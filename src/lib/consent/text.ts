/**
 * The parental-consent wording and its version. ONE source of truth: the page
 * shows exactly this, and the database stores only the version string, so the
 * row can always be matched to the words the parent actually saw.
 *
 * RULE: change any word of the points below => change CONSENT_VERSION. A parent
 * who agreed to an older version is NOT treated as having agreed to the new one
 * (the server only counts consent for the current version).
 *
 * Written by the product team. Kiko removed the public "not reviewed by a lawyer" lines on 12 Dec 2026;
 * whether a card payment counts as verification under COPPA / the Philippine Data Privacy Act is still an
 * open legal question (BACKLOG).
 */
export const CONSENT_VERSION = "2026-12-12.v3"; // v3: the lesson language is used by the tutor and sent to the AI service. v2: 12 Dec 2026 v2: lesson progress is saved to the account (time, places, quick-game scores). v1: 12 Dec 2026: drops the "early-access wording" line (Kiko: launch wording). 11 Dec: adds the profile picture.
/** Must match the check on public.parental_consents.consent_text_version. */
export const CONSENT_VERSION_RE = /^[A-Za-z0-9._-]{1,32}$/;

export const CONSENT_TITLE = "Your permission for your child to use Gleeful";

export const CONSENT_POINTS: readonly string[] = [
  "I am the parent or legal guardian of every child I add to Gleeful, and I can give this permission for them.",
  "Gleeful stores, for each child I add: a nickname I choose, a grade, a language, which teacher they picked, up to 5 interests that I choose from a fixed list, how to say my child's name if I choose to tell it (a respelling I type), which profile picture my child picks from Gleeful's own fixed set of pictures (if they pick one), and what happened in lessons, which I can see in the parent area: when each lesson took place and about how long it lasted, which pretend places my child visited, which of Gleeful's prepared questions were answered and whether a hint was used, and quick-game scores. The tutor uses the nickname, the grade, the interests and the language to greet my child by name, to fit lessons and examples to them and to reply in the language I chose. The name respelling is stored for the voice and is not used yet. It does not store a surname, birth date, school, photo, location, audio or recordings, and a child cannot upload a picture.",
  "When the AI tutor is switched on, what my child types or taps in a lesson, together with my child's nickname, grade, interests and lesson language, is sent to an AI service (Anthropic's Claude) to write the tutor's reply. Whenever the tutor speaks, its words, which can include my child's nickname, are sent as text to a voice service (ElevenLabs) to be spoken. Gleeful does not save those messages in its database. The AI service handles them under its own terms.",
  "Voice is not collected in this version. If Gleeful ever starts to, I will be asked again before it does.",
  "A child never has their own account. I can change a child's details, delete a child (which deletes their lesson history), or withdraw this permission at any time from the parent area. Withdrawing turns the AI tutor off for my family.",
  "If this wording ever changes, I will be asked to agree again.",
];

export const CONSENT_CHECKBOX = "I have read this and I give permission for my child or children to use Gleeful on these terms.";
