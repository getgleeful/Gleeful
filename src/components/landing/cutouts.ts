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
    "ratio": 1.8162,
    "hand": [
      90.9,
      49.1
    ]
  },
  "mia": {
    "base": "/assets/landing/mia-wave",
    "widths": [
      300,
      600
    ],
    "ratio": 1.6062,
    "hand": [
      18.4,
      47.3
    ]
  }
} as const;
export type CutoutId = keyof typeof CUTOUTS;
