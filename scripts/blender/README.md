# scripts/blender: cleanup passes for the Tripo characters

Python scripts that run **Blender's `bpy` module headless** (bpy 5.3.0 from PyPI, Python 3.13) plus pure-Python GLB tools. Blender is used as a tool;
nothing of it ships or is linked. Output is the two GLB files in `public/assets/characters/`.
(Blender is GPL software: whether that says anything about its output is on the lawyer list in ASSET_LICENSES.md, not asserted here.)

## What is here
| file | job |
|---|---|
| `texfix.py` | bpy: recolours the hands and bare forearms to the face skin tone (albedo only). Leo's hands were pale, Mia's palm dark. Writes a PNG. |
| `glbtool.py` | pure Python: read/write GLB, swap the texture (`glbtool.py in.glb tex.png out.glb [jpeg quality]`). |
| `glbmesh.py` | pure Python: reads the quantized skinned mesh (positions, UVs, indices) into numpy. |
| `tsregions.py` | bpy: finds the eye and mouth triangles on the skin shell (per-character landmarks inside). Writes an `.npz`. |
| `facetex.py` | pure Python: repacks those islands into a strip under the atlas, paints the extra states (half and closed eyes, small and wide mouth), writes the `gleefulFace` mesh extras. `facetex.py in.glb regions.npz out.glb [eyeState mouthState]` (states 0..2 are only for renders). |
| `bw.py`, `regions.py` | bpy helpers (load, render setup, bone positions, head/hand/forearm triangle labels). |
| `rebuild.sh` | the whole chain for one character. |

## Rebuild Leo or Mia
```
python3.13 -m venv ~/blender-work/venv && ~/blender-work/venv/bin/pip install bpy==5.3.0 numpy pillow   # outside the repo; the wheel is ~400 MB
PY=~/blender-work/venv/bin/python scripts/blender/rebuild.sh leo  <leo.glb from before this pass>  /tmp/leo-out
PY=~/blender-work/venv/bin/python scripts/blender/rebuild.sh mia  <mia.glb from before this pass>  /tmp/mia-out
```
The input is the file `scripts/build-characters.mjs` makes from the Tripo export (the pre-face files are in git history). Copy the results over `public/assets/characters/` only after
`npm test` (tests/characters.test.ts, tests/glbFace.test.ts) and `npm run smoke:glb` pass. JPEG quality 61 is what fits the 900 KB cap (`CAPS.character`) with the 1024 x ~1300 atlas; q64 did not fit.

## Limits to know
- The skin-fix strength (`K`, `PCT` in texfix.py) used for the shipped files was not recorded; the shipped GLBs are the reference. Re-running with the defaults gives a close but not identical skin.
- `tsregions.py` landmarks are hand-measured for these two heads. A new character needs its own numbers (and a look at the renders) before this is trusted.
- Paths: scripts import their neighbours from their own folder; run them from anywhere. No big binaries live in this folder.
- Not wired into `package.json` (no `npm run blender:clean` yet): it needs a local bpy install that CI does not have.
