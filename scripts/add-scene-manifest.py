"""Add or refresh Egypt scene props in src/lib/assets/manifest.ts from the files in public/assets/scenes/egypt/.
Usage (repo root): python3 scripts/add-scene-manifest.py sphinx palm-tree ...
An existing tp_eg_* row is updated in place (kb from the file); a new one goes after the last tp_eg_ row.
The ASSET_LICENSES.md row must exist first (tests/sceneAssets.test.ts checks it)."""
import os, sys, json
ITEMS = {
    "pyramid": ("Egyptian pyramid (scene)", ["egypt", "pyramid", "ancient", "history", "desert"]),
    "pharaoh": ("Pharaoh-style king (scene)", ["egypt", "king", "ancient", "history"]),
    "basket": ("Woven basket (scene)", ["egypt", "market", "basket", "grain"]),
    "treasure-chest": ("Treasure chest (scene)", ["egypt", "treasure", "chest", "history"]),
    "map-scroll": ("Papyrus map scroll (scene)", ["egypt", "scroll", "map", "papyrus", "history"]),
    "sphinx": ("Sphinx statue (scene)", ["egypt", "sphinx", "ancient", "history", "statue"]),
    "palm-tree": ("Palm tree (scene)", ["egypt", "palm", "oasis", "nature"]),
    "obelisk": ("Obelisk (scene)", ["egypt", "obelisk", "ancient", "history"]),
    "reed-boat": ("Reed boat (scene)", ["egypt", "boat", "nile", "reed", "history"]),
}
P = "src/lib/assets/manifest.ts"
lines = open(P).read().split("\n")
for f in sys.argv[1:]:
    name, tags = ITEMS[f]
    aid = "tp_eg_" + f.replace("-", "_")
    kb = round(os.path.getsize(f"public/assets/scenes/egypt/{f}.glb") / 1024)
    row = (f'  {{ id: "{aid}", name: "{name}", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", '
           f'file: "scenes/egypt/{f}.glb", kb: {kb}, tags: {json.dumps(tags)} }},')
    at = [i for i, l in enumerate(lines) if l.startswith(f'  {{ id: "{aid}",')]
    if at: lines[at[0]] = row
    else: lines.insert(max(i for i, l in enumerate(lines) if l.startswith('  { id: "tp_eg_')) + 1, row)
open(P, "w").write("\n".join(lines))
