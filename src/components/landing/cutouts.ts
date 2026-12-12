/**
 * The plan-card cut-outs (ASSET_LICENSES.md "Landing tutor cut-outs"): Leo and Mia, rendered from OUR GLB rigs by
 * scripts/teacher-cutouts (render.mjs + encode.mjs; generated file, do not edit by hand). Swappable: replace the files and re-run encode.mjs.
 * `hand` = where the leaning hand sits, in % of the image (x, y): the page puts the card's top corner there.
 */
export const CUTOUTS = {
  "leo": {
    "base": "/assets/landing/leo-wave",
    "widths": [
      300,
      600
    ],
    "ratio": 1.603,
    "hand": [
      90,
      46.1
    ]
  },
  "mia": {
    "base": "/assets/landing/mia-wave",
    "widths": [
      300,
      600
    ],
    "ratio": 1.7143,
    "hand": [
      9.2,
      43.9
    ]
  }
} as const;
export type CutoutId = keyof typeof CUTOUTS;
