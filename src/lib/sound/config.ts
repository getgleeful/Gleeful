/**
 * The landing's sound table: ONE place that says which file plays for every sound id, and how loud each beat is.
 * Kiko's A/B pick is a one-line swap: change the file stem in SOUNDS (for example "sfx-chime-a" to "sfx-chime-b"). Both variants of every
 * sound are in public/assets/audio/landing/ (.ogg and .mp3); tests/soundConfig.test.ts checks every id and file exists on disk and has a licence row.
 * Nothing here is fetched until the engine is running (first click, tap or Enter/Space press), and beds are fetched per beat.
 * Honesty: this is music and effects, never the tutor's voice.
 */
export const AUDIO_BASE = "/assets/audio/landing/";

export type SoundId =
  | "music-classroom" | "music-egypt" | "music-night"
  | "amb-desert-wind" | "amb-nile-night"
  | "sfx-whoosh" | "sfx-chime" | "sfx-pop" | "sfx-sparkle" | "sfx-tap";

/** id -> file stem (no extension). A/B: the default is variant A of each sound. */
export const SOUNDS: Readonly<Record<SoundId, string>> = {
  "music-classroom": "music-classroom",
  "music-egypt": "music-egypt",
  "music-night": "music-night",
  "amb-desert-wind": "amb-desert-wind-a",
  "amb-nile-night": "amb-nile-night-a",
  "sfx-whoosh": "sfx-whoosh-a",
  "sfx-chime": "sfx-chime-a",
  "sfx-pop": "sfx-pop-a",
  "sfx-sparkle": "sfx-sparkle-a",
  "sfx-tap": "sfx-tap-a",
};
/** Every file stem on disk (both variants), for the tests. */
export const ALL_STEMS: readonly string[] = [
  "music-classroom", "music-egypt", "music-night",
  "amb-desert-wind-a", "amb-desert-wind-b", "amb-nile-night-a", "amb-nile-night-b",
  "sfx-whoosh-a", "sfx-whoosh-b", "sfx-chime-a", "sfx-chime-b", "sfx-pop-a", "sfx-pop-b",
  "sfx-sparkle-a", "sfx-sparkle-b", "sfx-tap-a", "sfx-tap-b",
];

export const LOOP_IDS: readonly SoundId[] = ["music-classroom", "music-egypt", "music-night", "amb-desert-wind", "amb-nile-night"];
export const SFX_IDS: readonly SoundId[] = ["sfx-whoosh", "sfx-chime", "sfx-pop", "sfx-sparkle", "sfx-tap"];

/** Master levels (low on purpose; the files are mastered about -23 LUFS beds, -16 LUFS effects). */
export const MUSIC_VOLUME = 0.25;
export const SFX_VOLUME = 0.35;
/** The master drops to this share while the tutor speaks. */
export const DUCK_LEVEL = 0.2;
/** Fade times in seconds. */
export const FADE_IN_S = 1.5;
export const CROSSFADE_S = 1.2;
export const DUCK_S = 0.18;

/**
 * What plays on each beat: a share (0 to 1) of the music volume per bed. Beat numbers follow BEATS in components/landing/scenes.ts.
 *  1 Hello    classroom music
 *  2 The past Egypt music over desert wind
 *  3 Math     classroom music, lower
 *  4 Safe     night music, quietly
 *  5 Plans    the sound dies down: only the Nile at night, very quiet, so Leo and Mia stand in near silence
 */
export const BEAT_MIX: Readonly<Record<number, Readonly<Partial<Record<SoundId, number>>>>> = {
  1: { "music-classroom": 1 },
  2: { "music-egypt": 1, "amb-desert-wind": 0.8 },
  3: { "music-classroom": 0.55 },
  4: { "music-night": 0.5 },
  5: { "amb-nile-night": 0.16 },
};
/** The last beat's quiet target (absolute gain on the bed), checked by the tests: it must stay below this. */
export const FINAL_BEAT_MAX_GAIN = 0.06;
export const FINAL_BEAT = 5;

/** Minimum gap between two plays of the same effect, ms (the engine's rate limit). */
export const SFX_GAP_MS: Readonly<Record<SoundId, number>> = {
  "music-classroom": 0, "music-egypt": 0, "music-night": 0, "amb-desert-wind": 0, "amb-nile-night": 0,
  "sfx-whoosh": 900, "sfx-chime": 900, "sfx-pop": 140, "sfx-sparkle": 350, "sfx-tap": 90,
};
/** Effects that stay silent when the visitor asked for reduced motion (sound itself stays on). */
export const RM_SILENT: readonly SoundId[] = ["sfx-whoosh", "sfx-sparkle"];

export const STORAGE_KEY = "gleeful.sound";
