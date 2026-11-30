#!/bin/bash
# Rebuild one teacher's GLB (skin fix + painted face states) from the pre-face file.
# usage: scripts/blender/rebuild.sh <leo|mia> <input.glb> <outdir>
#   input.glb = the character file BEFORE this pass (scripts/build-characters.mjs output from the Tripo export; git history has it)
# env:  PY    python with the bpy wheel (default: ./venv/bin/python), K / PCT skin-fix strength (texfix.py defaults), JQ JPEG quality (default 61)
# Needs the Blender Python module (bpy 5.3.0 from PyPI) in a venv OUTSIDE the repo (the wheel is ~400 MB: never commit it). Blender/bpy is a tool here:
# nothing from it is shipped or linked, only the GLB files it helps write.
set -euo pipefail
who=${1:?leo|mia}; in=${2:?input glb}; out=${3:?outdir}
here=$(cd "$(dirname "$0")" && pwd); PY=${PY:-./venv/bin/python}
mkdir -p "$out"
# 1. skin fix (hands and bare forearms to the face skin tone; albedo only) -> PNG, then swapped into the GLB
$PY -I "$here/texfix.py" -- "$in" "$out/${who}_skin.png" "$who" ${K:-} ${PCT:-}
$PY -I "$here/glbtool.py" "$in" "$out/${who}_skin.png" "$out/${who}_p1.glb"
# 2. which triangles are eyes and mouth (bpy, landmarks per character are inside tsregions.py)
$PY -I "$here/tsregions.py" -- "$out/${who}_p1.glb" "$out/${who}_regions.npz" "$who"
# 3. repack those islands into the strip, paint the extra states, write the extras (pure Python: numpy + Pillow)
JQ=${JQ:-61} $PY -I "$here/facetex.py" "$out/${who}_p1.glb" "$out/${who}_regions.npz" "$out/${who}.glb"
ls -l "$out/${who}.glb"
echo "check the size against CAPS.character in scripts/characters-config.mjs, then run tests/characters.test.ts and npm run smoke:glb"
