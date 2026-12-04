/**
 * The backdrop animals (ASSET_LICENSES.md "Backdrop animal cut-outs"): renders of our own Tripo clay GLBs by scripts/teacher-cutouts
 * (render-animals.mjs + encode-animals.mjs; generated file, do not edit by hand). To swap a picture: replace the files in
 * public/assets/landing/animals/ (same names) or re-run the two scripts. Where each animal stands lives in animals.ts.
 */
export const ANIMAL_FILES = {
  "frog": {
    "base": "/assets/landing/animals/frog",
    "widths": [
      220,
      400
    ],
    "ratio": 0.8382
  },
  "croc": {
    "base": "/assets/landing/animals/croc",
    "widths": [
      220,
      400
    ],
    "ratio": 1.0119
  },
  "cat": {
    "base": "/assets/landing/animals/cat",
    "widths": [
      220,
      400
    ],
    "ratio": 1.6555
  },
  "camel": {
    "base": "/assets/landing/animals/camel",
    "widths": [
      220,
      400
    ],
    "ratio": 1.0306
  }
} as const;
export type AnimalId = keyof typeof ANIMAL_FILES;
