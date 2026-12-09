#!/usr/bin/env python3
"""
Bring a batch of Tripo exports into the app (docs/RENDER_PLAN.md).

  python3 scripts/kit/ingest-tripo.py batch.json

batch.json: [{"src": "/path/x.glb", "id": "mango", "name": "Mango", "tags": ["fruit", "food"],
              "thing": {"plural": "mangoes", "names": ["mango", "mangoes"]}}, ...]
"thing" is optional (only for things a child can count, share or sort on the show table).

For each item: shrink to 30k triangles and 512px textures (scripts/shrink-glb.mjs) into public/assets/tripo/<id>.glb,
add a manifest row (id tp_<id>), and a show-table row in src/lib/kit/things.ts. Existing ids are skipped, so a batch can
be re-run. Then render the pictures: node scripts/kit/render-sprites.mjs <ids...>. Then run npm test before pushing.
"""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MANIFEST = os.path.join(ROOT, "src/lib/assets/manifest.ts")
LICENCES = os.path.join(ROOT, "ASSET_LICENSES.md")
RESERVED = {"cat", "frog", "croc", "camel", "ibis"}  # landing-page animal names: tests/soundConfig.test.ts forbids these .glb names
THINGS = os.path.join(ROOT, "src/lib/kit/things.ts")


def main(path: str) -> None:
    batch = json.load(open(path))
    man = open(MANIFEST, encoding="utf8").read()
    things = open(THINGS, encoding="utf8").read()
    done = []
    for it in batch:
        i, aid = it["id"], "tp_" + it["id"]
        stem = i.replace("_", "-")
        out = os.path.join(ROOT, "public/assets/tripo", ("tp-" + stem if stem in RESERVED else stem) + ".glb")
        if f'id: "{aid}"' not in man:
            r = subprocess.run(["node", "scripts/shrink-glb.mjs", it["src"], out, "30000", "512"], cwd=ROOT, capture_output=True, text=True)
            if r.returncode != 0 or not os.path.exists(out):
                print("FAILED", i, r.stderr[-300:]); continue
            kb = round(os.path.getsize(out) / 1024)
            row = f'  {{ id: "{aid}", name: "{it["name"]}", source: "tripo-generated", sourceUrl: "https://www.tripo3d.ai/", look: "stylized", file: "tripo/{os.path.basename(out)}", kb: {kb}, tags: {json.dumps(it.get("tags", []))} }},\n'
            last = man.rfind('source: "tripo-generated"')
            eol = man.index("\n", last) + 1
            man = man[:eol] + row + man[eol:]
        t = it.get("thing")
        if t and f'T("{i}",' not in things:
            last = things.rfind('  T("')
            eol = things.index("\n", last) + 1
            things = things[:eol] + f'  T("{i}", "{t["plural"]}", "{aid}", {json.dumps(t["names"])}),\n' + things[eol:]
        done.append(i)
    # Every file must appear in ASSET_LICENSES.md (tests/curriculum.test.ts): add new ones to the Tripo file-list row.
    lic = open(LICENCES, encoding="utf8").read()
    import re
    new = [f for f in re.findall(r'source: "tripo-generated"[^}]*file: "(tripo/[^"]+)"', man) if f not in lic]
    if new:
        k = lic.index("| Tripo AI models, file list")
        cell = lic.index(" | ", k + 3)  # end of the first cell
        end = lic.index(" | ", cell + 3)  # end of the file-list cell
        lic = lic[:end] + ", " + ", ".join(new) + lic[end:]
        open(LICENCES, "w", encoding="utf8").write(lic)
    open(MANIFEST, "w", encoding="utf8").write(man)
    open(THINGS, "w", encoding="utf8").write(things)
    print("ingested:", " ".join(done))


if __name__ == "__main__":
    main(sys.argv[1])
