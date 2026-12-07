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
| `../repose-to-clips.mjs` | node: re-poses a rigged Tripo export (A-pose, 65 joints, Armature rotated -90 X) onto the T-pose frames of `clips.glb` so the runtime retarget works (`node scripts/repose-to-clips.mjs in.glb out.glb [clips.glb]`; checks bind reproduction, arm frames, weight sums). |
| `rebuild.sh` | the whole chain for one character. |

## Rebuild Leo or Mia
```
python3.13 -m venv ~/blender-work/venv && ~/blender-work/venv/bin/pip install bpy==5.3.0 numpy pillow   # outside the repo; the wheel is ~400 MB
PY=~/blender-work/venv/bin/python scripts/blender/rebuild.sh leo  <leo.glb from before this pass>  /tmp/leo-out
PY=~/blender-work/venv/bin/python scripts/blender/rebuild.sh mia  <mia.glb from before this pass>  /tmp/mia-out
```
The input is the file `scripts/build-characters.mjs` makes from the Tripo export (the pre-face files are in git history). Copy the results over `public/assets/characters/` only after
`npm test` (tests/characters.test.ts, tests/glbFace.test.ts) and `npm run smoke:glb` pass. JPEG quality 61 is what fits the 900 KB cap (`CAPS.character`) with the 1024 x ~1300 atlas; q64 did not fit.

## Chain used for the 5 Dec 2026 models (Tripo low-poly rigged exports)
```
node scripts/repose-to-clips.mjs <tripo-export.glb> /tmp/repose/leo.glb
node scripts/build-characters.mjs --no-clips ...        # weld (lossless) + quantize + one 1024 JPEG; cap 900 KB
~/blender-work/venv/bin/python -I scripts/blender/tsregions.py ...   # landmarks for the new heads (P dicts 'leo'/'mia')
~/blender-work/venv/bin/python -I scripts/blender/facetex.py in_p1.glb regions.npz out.glb   # JQ=80
```
Then `npm test`, `npm run smoke:glb`, and re-render the landing sprites (scripts/teacher-cutouts, `encode-trip.mjs`). `tsregions.py` keeps the `*_v1` landmarks of the 21 Nov heads. Known polish item: Mia's wide-open-mouth lip colour is a little dark.

## Limits to know
- The skin-fix strength (`K`, `PCT` in texfix.py) used for the shipped files was not recorded; the shipped GLBs are the reference. Re-running with the defaults gives a close but not identical skin.
- `tsregions.py` landmarks are hand-measured for these two heads. A new character needs its own numbers (and a look at the renders) before this is trusted.
- Paths: scripts import their neighbours from their own folder; run them from anywhere. No big binaries live in this folder.
- Not wired into `package.json` (no `npm run blender:clean` yet): it needs a local bpy install that CI does not have.

## Chain used for the 7 Dec 2026 full-detail models (Kiko's Tripo rigged exports, ~95k triangles, no shrinking)
```
node scripts/wrap-node0.mjs <mia export with the Armature at the scene root> /tmp/hp/mia_src.glb   # only if the file has no node_0 (adds it, drops animations)
node scripts/repose-to-clips.mjs <export.glb> /tmp/hp/<who>.glb
node scripts/build-characters.mjs /tmp/hp /tmp/hp/out --no-clips          # 16-bit positions, 12-bit normals, 2048 JPEG q88
JQ=88 PY=~/blender-work/venv/bin/python scripts/blender/rebuild.sh <who> /tmp/hp/out/<who>.glb /tmp/hp/face-<who>   # facetex handles 1024 or 2048 atlases and any vertex stride
node scripts/bake-motions.mjs <tripo motions export> /tmp/hp/face-<who>/<who>.glb public/assets/characters/<who>.glb
```
