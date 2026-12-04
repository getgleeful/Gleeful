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
      220,
      440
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
  },
  "leoPoint": {
    "base": "/assets/landing/trip/leoPoint",
    "widths": [
      300,
      600
    ],
    "ratio": 1.5451
  },
  "leoSpace": {
    "base": "/assets/landing/trip/leoSpace",
    "widths": [
      220,
      440
    ],
    "ratio": 1.8421
  },
  "miaPoint": {
    "base": "/assets/landing/trip/miaPoint",
    "widths": [
      300,
      600
    ],
    "ratio": 1.5418
  },
  "miaTalk": {
    "base": "/assets/landing/trip/miaTalk",
    "widths": [
      320,
      640
    ],
    "ratio": 1.4751
  }
} as const;
export type SpriteId = keyof typeof SPRITES;
