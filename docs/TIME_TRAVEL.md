# Time-travel story scenes (spec v0.1, 1 Dec 2026)

Why: Kiko tested the landing on his phone. A story is only 2D cards (map pin, date) over the classroom, and Leo is a small head behind the panel. A parent expects "Leo is time-travelled to ancient Egypt". This spec makes that real, small and global from day 1.

Principle (unchanged): scenes are DATA, the model only names ids from fixed tables, code validates, nothing model-written is loaded or run. No extra model calls.

## 1. What exists today (reuse, do not rebuild)
- **Story pipeline:** `src/lib/story/validate.ts` (2-3 beats, `{text, visual, card}`), `visuals.ts` (fixed id table, unknown id -> title card), `sequencer.ts` (intro, chooser, beats, pause; `pick(quick)` already keeps beat 1 only), `sensitiveBeatText` and `stripFlags` (safety). `ClassroomHero.tsx` plays it and draws cards via `StoryFlat` on narrow screens.
- **Frames:** `src/lib/scene/frame.ts` has `SETTINGS` (desert, ancient_city, seaside...), `PROP_SLOTS` (code places props), `PLACEMENTS`/`VIEWS`, `MAX_SCENE_KB`. `StoryPanel.tsx` draws a diorama but in its OWN second `<Canvas>` (two WebGL contexts is bad on phones; do not use it in the hero).
- **Assets:** `src/lib/assets/manifest.ts` (ids, kb, tags, look "stylized"), `figures.ts`, `SafeGLTFLoader` (no Draco/meshopt, CSP has no wasm; quantization only).
- **Engine:** one R3F canvas (`Stage.tsx`), `Director.tsx` (transit styles `fade`, `space_flight`, `space_return`; flash colour; hidden swap; reduced motion = short fade), `CameraRig.tsx` (named shots, `[portrait, landscape]` pairs), `worlds.ts` (only file mapping world -> scene), Leo/Mia GLB with `place()`, walk, gestures, face swap, caps.
- **Gap:** the landing story never moves Leo or changes the camera. Today `visual` is a 2D card only.

## 2. Minimal data model
New file `src/lib/story/eras.ts` (pure data, client and server safe), same style as `visuals.ts`:
```
ERAS: Record<EraId, {
  id, label,            // "Ancient Egypt, about 2500 BC" (our text, shown on screen)
  setting,              // existing SettingId: sky + ground colours (desert, seaside...)
  slots: { backdrop, left, right, front, far: [x, z, scale] },   // code places, model never gives numbers
  props: Record<PropId, { asset: string; slot: SlotName; enter: "pop"|"rise"|"fade" }>,  // max 8 per era
  cams: Record<CamId, ...> // see below
  sober: false          // true = no props, cards only (see risks)
}>
CAMS = "wide" | "medium" | "close"   // each has [portrait, landscape] numbers, like SHOT in CameraRig
```
Story JSON grows by three optional fields (the model picks words only):
`story.era` (EraId), per beat `props?: PropId[]` (max 2, must exist in that era's table), `cam?: CamId`. Beat -> picture rule in code: beat shows its new props (earlier ones stay, max 5 on stage), camera preset, caption. Anything unknown or missing is dropped; if `era` is unknown the story plays exactly as today (cards).
Zero-cost fallback: a small code table topic keyword -> era ("egypt", "pyramid", "rome"...), so a story without era still gets one. No second model call.
Global from day 1 (data rows, assets in 4): `egypt`, `rome` (colosseum), `medieval` (castle, knight), `greek` (temple, philosopher), `silk_road` (yurt; camel to generate), `pacific` (caravel, galleon; a plain voyaging canoe to generate), `china` (great wall), `maya` (step-temple), `viking` (longship). Rows without assets stay disabled (cards).

## 3. How it fits the landing hero
- **One canvas.** The era group sits far off-screen (like hero worlds 40 units apart) inside the existing `Stage`; `worlds.ts` gets one `EraScene` entry. No second Canvas. Leo is `place()`d on the era ground at arrival, as `Director` already does.
- **Transit:** new style `time_warp` in `Director.tsx`: about 1.6 s, colour flash in the era's sky colour, short FOV punch and a few cheap speed streaks (one instanced mesh); hidden swap of Leo and scene in the flash. Out: same, reversed, back to the classroom. Quick version: 0.8 s each way.
- **Camera:** `medium` default frames Leo from the knees up, large, at the left or right third; `wide` for arrival (Leo plus backdrop prop); `close` only for short reaction beats (Leo's face texture is low-res, close-ups are soft, so default is `medium`). Look target is raised so his face sits in the upper 60% of the canvas.
- **Captions:** compact strip pinned to the bottom 22% of the canvas, 2 lines max (beat text already capped at 170 chars), semi-opaque, never over the face. The chooser (full / quick) and the pause question use the same strip with small buttons. Existing `aria-live` caption kept.
- **Quick version:** `pick(quick)` keeps beat 1: warp in, one beat, warp out.
- **Mobile budget per era** (hard caps, tested): download at most 2.0 MB (not the old 4.5 MB), at most 70k triangles for the era on top of Leo (about 22k), at most 20 draw calls, textures 512px or less, no shadow maps (blob shadows), DPR cap 1.5. Load starts while the chooser is on screen; only one era in memory (dispose on exit). Target: first warp-in under 3 s on 4G.
- **Fallback to today's cards** when: no WebGL, Save-Data, fewer than 4 cores or 3 GB, the existing 22 fps check fails, era files not ready when the warp would start (never wait: show cards), any loader error, or kill switch `NEXT_PUBLIC_TIME_TRAVEL=0`. Reduced motion: no warp, no prop animation; Leo stays in the still pose; one fade and a still 3D frame per beat (my choice; set cards instead if you prefer).

## 4. First slice: Ancient Egypt
Current files are 50k triangles and about 800 KB each (`tripo-batch/shrunk`), too heavy for 5 per scene (4 MB, 250k triangles). Each prop needs a scene-grade copy: 8-15k triangles, 512px, 250-400 KB (extend `scripts/shrink-glb.mjs` with a `--scene` profile).
Egypt props (from the set unless noted):
1. `pyramid` (backdrop, 20k triangles max). Check it reads Egyptian, sand colour.
2. `pharaoh` generic costume king (right). Name him only as "a pharaoh-style king", never a real person.
3. `basket` (front, grain and market life).
4. `treasure-chest` (left; "tomb treasure" only as a prop, no mummies, no tomb scene).
5. `map-scroll` (as a papyrus scroll, front).
6. NEW, about 4 x 30 credits: sphinx (generic, no face detail), palm tree, obelisk, reed boat. There is NO sphinx in the 50 files. Tripo credits (9,265) are fine, plan expiry 2026-12-20 is the only clock.
Blender cleanup first (30 min per prop): pivot at bottom centre and 1 unit = 1 m, remove stray ground discs or bases (great-wall and pagoda had them; check all), kill gloss, check no text or glyphs, no flags, no religious symbols or deities, merge to 1 material, weld, decimate to the scene profile.
ASSET_LICENSES rows: LICENSE_ROWS.md already drafts the rows for 40 of the 50. Needed: scene-grade copies of the 5 existing (same source row, "derived, shrunk") plus 4 new rows for the new generations (generation id, prompt, Pro plan, ToS 5.2.2, "verify at launch"). Every row before any file enters `public/`. Manifest ids use `tp_` (stylized) only, never mixed with `ph_` props.
Leo: stands on a sand disc, one idle, wave at arrival (existing gestures). No new animation needed for slice 1.

## 5. Build order (agent hours; Kiko phone test on the Honor X9b after steps 3 and 5)
1. **Data and validation, about 4 h.** `eras.ts`, story schema fields, `parseStory` drops bad ids, prompt lists era/prop/cam ids from the table, keyword fallback, tests (unknown id, `__proto__`, too many props, sober topic). Gate: tester + reviewer.
2. **Assets, about 5 h.** Scene profile in shrink script, Blender cleanup of 5, 4 new generations, manifest rows, ASSET_LICENSES, size tests (caps above). Gate: tester + reviewer (licences, CSP-safe files).
3. **EraScene + camera presets + prop animation, about 7 h.** One canvas, slots, `pop/rise/fade`, `wide/medium/close` portrait and landscape, cleanup and dispose, `?perf=1` numbers. Gate: tester + reviewer + designer (Leo large, face not covered).
4. **Warp transit, caption strip, chooser, quick trim, fallbacks, about 7 h.** `time_warp` in Director, strip layout, all fallback triggers, reduced motion, smoke test on 390x844 with and without WebGL. Gate: tester + reviewer + designer.
5. **Rome and the other global eras as data plus assets, about 6 h** (3 more props each at most), measured on the phone, `/retro`. Gate: all three.
Total about 29 agent hours (range 24-36), plus Kiko's phone checks. Slice 1 (steps 1-4) is about 23 h.

## 6. Risks
- **Mobile perf:** unmeasured fps on a real phone (no GPU here). Mitigation: hard caps, `?perf=1`, 22 fps check falls back to cards; do not ship before the Honor X9b test.
- **Safety:** an era id is only a place; it enables no flag, no person figure, no religion or war imagery. Eras have `sober` rows (no props, cards only). `sensitiveBeatText` and `stripFlags` still run on the text; contested topics (war, conquest, doctrine, current politics) never get a "fun" scene: era forced to cards or a neutral title. No gods, mummies, sacred objects or real named people as models. Label "A pretend picture to help us imagine, not the real thing" always visible. Ids validated again in the browser.
- **Cost:** no new model calls; about 40 extra tokens per story. Asset generation is a one-off (about 120 credits for Egypt, 500 for the rest). No new purchases without OK.
- **Honesty:** Leo is in a pretend scene, not a real place; say "pretend", not "real Egypt". No lip sync claim (face swap follows loudness).
- **Other:** two WebGL contexts (do not reuse StoryPanel Canvas in the hero); memory on low-end phones (one era loaded, dispose); loader failure must never break the lesson (existing `PictureGuard` pattern).

## 7. Open questions for Kiko
1. Reduced motion and slow phones: still 3D frames (my pick) or today's cards?
2. OK to spend about 120 Tripo credits now (sphinx, palm, obelisk, reed boat) before the plan expires on 20 Dec, and about 380 more for the other eras?
3. Ship order: Egypt only first for a phone test (about 23 h), or Egypt plus Rome together before the landing goes back to parents?

## Founder principle (1 Dec 2026)
The landing "taste" must BE the product experience, not a lite version. Free tries = the real thing. So the time-travel story stage is ONE shared component and one data table used by both the landing hero and /learn (and later /parent previews). No landing-only visuals. The cards-over-classroom story shipped on 1 Dec is the fallback layer only (no WebGL, slow phone, reduced motion), not the main experience.

## Founder addition (1 Dec 2026): no asset yet? still go 3D
Three tiers, all instant, all validated in code:
1. Library props (Tripo-made, reviewed, licensed) for the era.
2. Generic scene: neutral backdrop plus a small fixed kit of safe primitive props (box, sphere, cone, pillar, tree, boat, tent, tower) in a fixed palette. The model only picks ids. Always works for any topic.
3. Misses are counted by category enum only (never child text). We generate and review the missing assets in a batch so the library grows from real demand.
Not doing: live text-to-3D per question. Generation takes far longer than a child will wait, costs credits on every question (uncapped spend risk), and unreviewed generated meshes in front of children break our rules (reviewed assets, licence rows first). Revisit later only with caching, moderation and a hard daily cap.

## Build notes, step 3 + minimal step 4 (1 Dec 2026, builder s3)
- Code: `src/components/scene/EraScene.tsx` (one group inside the shared Stage canvas, x = 400, shown only while `session.eraStage` is set), `eraLoad.ts` (load, kit shapes, dispose), `CameraRig` era branch (presets in metres, `setViewOffset` frames Leo in the part of the canvas the card and label leave free), `Director` merges the warp flash and era sky. Pure data: `eraAssets.ts` (prop -> manifest file or kit stand-in), `eraGate.ts` (no WebGL / Save-Data / <4 cores / <3 GB / `NEXT_PUBLIC_ERA_SCENE=0`), `eraStage.ts` (beat -> cumulative props + camera). Store: `eraStage` via `controller.tasteEra` (validates again). Landing hero wiring in `ClassroomHero.tsx`; /learn is NOT wired yet (same store call, see open questions).
- Fallback to cards when: gate says no, files not READY at beat 1 (never waits), a load error or 12 s timeout, fps < 22 over 2 s after arrival (`blockEra`, whole session), WebGL context lost. Test builds: `?test=1&era=on` skips the device gate and the fps check (2-core box).
- Era with no files (rome ...) plays with its own label and sky and kit-shape stand-ins; Egypt's sphinx, palm, obelisk, reed boat are stand-ins until files arrive (add a row in `eraAssets.ts` FILES and the manifest; nothing else changes).
- Reduced motion: no streaks, no prop animation, 450 ms colour dip, camera cuts; Leo keeps the still pose (existing rule).
- Measured (software GL, counts only): Egypt era load 400-1100 ms locally, 1.5 MB, scene frame 11-13 draw calls and 73-85k triangles in total including Leo. fps is NOT measured on a device: Honor X9b test still needed.
- Smoke: `scripts/era-smoke.mjs` (screenshots scripts/out/era-*.png).

## Egypt fill-ins (4 Dec 2026, builder)
- New scene files (Tripo H3.1, round 4): `tp_eg_sphinx` (3 m long), `tp_eg_palm_tree` (5 m), `tp_eg_obelisk` (5 m), `tp_eg_reed_boat` (4 m long); `tp_eg_pharaoh` replaced by the plain-crown generation (no cobra). Sphinx forehead knob (cobra shape) smoothed flat with `scripts/blender/flatten.py`.
- Egypt now has 9 files, 2.51 MB in total: over the 2 MB per-era download cap. The cap is NOT raised: `eraAssets.ts` lists files in load-priority order and an era loads from the top while it stays within `ERA_MAX_KB` (2048). Loaded: pyramid, sphinx, pharaoh, obelisk, palm_tree, reed_boat, treasure_chest (1.88 MB, 7 x 12k triangles; at most 5 on stage = 60k). basket and map_scroll draw kit stand-ins until the order changes or files shrink. Next step if wanted: load by the story's named props instead of a fixed order.
- Kit stand-ins stay as the fallback for any file that fails to load or is over budget.
