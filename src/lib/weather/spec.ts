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

/** Never longer than this, even while the tutor is still talking about it. */
export const WEATHER_MAX_MS = 180_000;

/** Indoor places: weather happens outside (founder, 10 Dec 2026: "Would be nice though if Leo was outside the room if it's weather that's being asked"). */
export const WEATHER_INDOORS: readonly string[] = ["classroom", "market"];
/**
 * Which weather a world can show without teaching something false. None indoors (the tutor steps outside first), none on the Moon or
 * the sea floor; Mars has only wind (dust), not rain or snow clouds in a picture book sense. Every other outdoor place can show all six.
 */
export function weatherAllowed(world: WorldId | "transit"): readonly WeatherKind[] {
  if (world === "transit" || world === "moon" || world === "ocean" || WEATHER_INDOORS.includes(world)) return [];
  if (world === "mars") return ["wind"];
  return WEATHER_KINDS;
}

/** Where the tutor goes to show a kind of weather: the desert for a hot sun, the snowy town for snow (Gaddi, 11 Dec 2026), the garden for everything else. */
export function weatherWorld(kind: WeatherKind): WorldId { return kind === "heat" ? "desert" : kind === "snow" ? "winter" : "garden"; }

const ASKS: readonly [WeatherKind, RegExp][] = [
  // Typhoons, hurricanes and tornadoes are left out on purpose: there is no pretend picture of them, so the tutor explains them in words.
  ["storm", /\b(thunderstorms?|thunder|lightning|storms?)\b/],
  ["snow", /\b(snow|snowing|snowy|snowfall|snowflakes?|blizzards?)\b/],
  ["rain", /\b(rain|rains|raining|rainy|rainfall|raindrops?|drizzle|monsoons?)\b/],
  ["fog", /\b(fog|foggy|mist|misty)\b/],
  ["wind", /\b(wind|winds|windy|breeze|breezy)\b/],
  ["heat", /\b(heat ?waves?|hot sun|scorching|droughts?)\b/],
];
/** The line must be ASKING about the weather, not answering with a word, naming a pet or a character, or using another meaning. */
const ASKING = /\b(what|whats|why|how|where|when|show|see|hear|make|tell me|can we|can you|can i|could we|i want|i wanna|let s|lets|is it|does it|do you|explain|teach)\b/;
const NOT_WEATHER = /\b(snow white|mcqueen|wind ?up|wind instruments?|wind (it|the|a|my)\b|storm ?troopers?|brain ?storm|named|called|my (dog|cat|pet|friend|brother|sister|teacher|toy|game)|movie|song|book|story|character|pokemon|minecraft|roblox|fortnite|dust storms?|sand ?storms?|solar (wind|storms?))\b/;
/**
 * Which pretend weather a child's typed or spoken line is asking to learn about, if any. Deliberately strict (review, 11 Dec 2026: a
 * bare keyword dragged the child outside for "Snow White", "wind up my toy" and a one-word answer "Rain"): it needs a weather word as a
 * whole word, the shape of a question or a request, no number (that is a sum or an answer), and none of the other meanings.
 */
export function weatherAsked(text: string): WeatherKind | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  if (/\d/.test(t) || !ASKING.test(t) || NOT_WEATHER.test(t)) return null;
  for (const [kind, re] of ASKS) if (re.test(t)) return kind;
  return null;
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
