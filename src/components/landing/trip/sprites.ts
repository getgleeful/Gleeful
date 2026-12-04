/** Field-trip sprites (ASSET_LICENSES.md "Field-trip sprites"): renders of our own GLBs by scripts/teacher-cutouts/encode-trip.mjs. Generated file. */
export const SPRITES = {
  "palm": {
    "base": "/assets/landing/trip/palm",
    "widths": [
      260,
      520
    ],
    "ratio": 1.0359
  },
  "sphinx": {
    "base": "/assets/landing/trip/sphinx",
    "widths": [
      240,
      480
    ],
    "ratio": 0.7266
  },
  "basket": {
    "base": "/assets/landing/trip/basket",
    "widths": [
      160,
      320
    ],
    "ratio": 1.1194
  },
  "mia": {
    "base": "/assets/landing/trip/mia",
    "widths": [
      260,
      520
    ],
    "ratio": 2.3405
  }
} as const;
export type SpriteId = keyof typeof SPRITES;
