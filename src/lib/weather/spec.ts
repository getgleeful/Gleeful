/**
 * Pretend weather for the lesson scene (stage 1, 10 Dec 2026): rain, snow, heat, wind, fog and a thunderstorm.
 * The tutor can only pick ONE of these ids (the `setWeather` scene command); the picture, the sound and the limits all live in
 * code. Nothing here is model-written. A lesson about weather or seasons sets it; it is also switched off by the child, by travelling,
 * and by itself after a while, so it never stays on by accident.
 * Honesty: it is a pretend picture of the idea (the screen says "Pretend rain"), not a live weather report and not the place's real weather.
 */
import type { WorldId } from "@/lib/worlds/registry";

export const WEATHER_KINDS = ["rain", "snow", "heat", "wind", "fog", "storm"] as const;
export type WeatherKind = (typeof WEATHER_KINDS)[number];
export const isWeatherKind = (v: unknown): v is WeatherKind => typeof v === "string" && (WEATHER_KINDS as readonly string[]).includes(v);

/** The words on the screen (the chip) and for screen readers. */
export const WEATHER_LABEL: Readonly<Record<WeatherKind, string>> = {
  rain: "Pretend rain", snow: "Pretend snow", heat: "Pretend hot sun", wind: "Pretend wind", fog: "Pretend fog", storm: "Pretend thunderstorm",
};

/** It switches itself off after this long unless the tutor sets it again. */
export const WEATHER_AUTO_CLEAR_MS = 90_000;

/**
 * Which weather a world can show without teaching something false. The Moon and the sea floor have none; Mars has only wind (dust),
 * not rain or snow clouds in a picture book sense. Every other place can show all six.
 */
export function weatherAllowed(world: WorldId | "transit"): readonly WeatherKind[] {
  if (world === "transit" || world === "moon" || world === "ocean") return [];
  if (world === "mars") return ["wind"];
  return WEATHER_KINDS;
}

/** How many particles each kind draws at full quality. Hard caps: a phone must stay smooth (the scene scales these down on small screens and in reduced motion). */
export const WEATHER_PARTICLES: Readonly<Record<WeatherKind, { lines: number; points: number }>> = {
  rain: { lines: 560, points: 0 },
  storm: { lines: 700, points: 0 },
  snow: { lines: 0, points: 380 },
  wind: { lines: 44, points: 84 },
  heat: { lines: 0, points: 80 },
  fog: { lines: 0, points: 0 },
};
export const MAX_WEATHER_PARTICLES = 700;

/** Share of the particles drawn on a small screen, and (when the visitor asked for reduced motion) a still, sparser picture. */
export function particleShare(width: number, calm: boolean): number {
  return (width < 700 ? 0.75 : 1) * (calm ? 0.5 : 1);
}

/**
 * Which recorded sounds belong to each kind (files in public/assets/audio/weather/, played by src/lib/weather/sound.ts).
 * Snow, hot sun and fog are silent for now (a quiet hush and a summer ambience were generated but are not in the repo yet).
 */
export const WEATHER_SOUNDS: Readonly<Record<WeatherKind, { bed: string | null; thunder: boolean }>> = {
  rain: { bed: "rain", thunder: false },
  snow: { bed: null, thunder: false },
  heat: { bed: null, thunder: false },
  wind: { bed: "wind", thunder: false },
  fog: { bed: null, thunder: false },
  storm: { bed: "rain", thunder: true },
};
/** Every sound file on disk (stem, .mp3), for the tests that check each has a licence row. */
export const WEATHER_SOUND_FILES: readonly string[] = ["rain", "wind", "thunder"];
