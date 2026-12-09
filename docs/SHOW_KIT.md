# The show table ("show it" kit)

Founder, 9 Dec 2026: "our moat is visual learning" and "how can we implement it on each topic a child asks... we're building for everybody not just for a kid asking about dinosaurs".

## The idea
Teaching MOVES that work with ANY thing, plus a LIBRARY of pictures, plus a FALLBACK for anything we do not have yet, plus a COUNT of what was missing so we can build it.

| Part | Where | Notes |
|---|---|---|
| Moves | `src/lib/kit/spec.ts` | Built: `count` (tap each, up to 20), `share` (deal into 2 to 6 equal groups, up to 24), `sort` (2 to 6 things into 2 or 3 named groups). Next: compare, order, look closer with labelled parts. |
| Library | `src/lib/kit/things.ts` | 30 things today, each a row pointing at a 3D model already in the asset manifest. `resolveThing("red apples")` finds `apple`. |
| Pictures | `public/assets/kit/<id>.webp` | 256 px pictures rendered from our own 3D models (`scripts/kit/render-sprites.mjs`), under 40 KB each. Flat pictures facing the camera, so phones stay fast. |
| Fallback | `KitTable.tsx` | No picture: sort shows a name card, count and share show pink counters. The lesson never stops. |
| Gaps | `visual_gaps` table, `/admin` "Visuals to build next" | The object name only (lower-case English letters, up to three short words), a count and two dates. No child, parent, session or sentence. The child's own first name is skipped. |
| Layout | `src/lib/kit/layout.ts` | Code decides every position. The model sends words and small whole numbers only. |
| Command | `showThings` / `hideThings` in `src/lib/scene/commands.ts` | Classroom only. Validated on the server, sent on in the tool's own argument shape, validated again in the browser. |
| Report | brain input `kind: "kit"` | Code works out right or not right from the tutor's own table. When wrong, the tutor is not given the right number to say. |

## Adding a thing
1. Add the model (ASSET_LICENSES.md row first), shrink it, add it to the asset manifest.
2. Add a row in `things.ts` (id, names, asset).
3. `npx vite build --config scripts/teacher-cutouts/vite.config.mjs` then `node scripts/kit/render-sprites.mjs <id>`.
4. `npm test` (tests/kit.test.ts checks the picture exists and is small).

## Not measured, not claimed
The table is not live 3D manipulation and has no drag yet (tap and buttons). No claim about learning outcomes. Not yet tried with a real child.
