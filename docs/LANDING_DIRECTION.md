# Landing direction: scroll as time travel (draft v0.1, 4 Dec 2026)

Status: proposal for Kiko. Nothing here is built. Nothing here is measured unless it says "measured".
Borrow from bloodybrilliant.xyz: mechanics and discipline only (one canvas driven by scroll, one style, few elements, air, opt-in sound, tiny pill nav). Never their art, code, audio, copy or layout.
Principle: the landing taste IS the product. One shared stage (docs/TIME_TRAVEL.md): the landing scroll and /learn drive the same Stage, Director, CameraRig, ERAS table. No landing-only visuals.

## 1. What is wrong today (from the 1440x900 and 390x844 screenshots and the code)
- It is one still room. `Landing.tsx` renders only `ClassroomHero`; the scroll story (`HeroTrack`, seven "broadcast" chapters) is no longer mounted. Scrolling does nothing, so nothing says "time travel".
- Three loud things compete at first glance: headline slab (navy), chalkboard text ("Ask me a question!"), and a cream card with a pink button. No single thing to look at. Leo and Mia stand like a team photo, not in a story.
- The card on both sizes is a state message ("The live tutor is resting"), the first thing a parent reads. Fine as honesty, bad as the first impression. The empty/unavailable state needs its own warm design.
- Type fights the clay look: Unbounded is wide, heavy and techy; the headline sits in a boxed slab. The clay teachers are soft and warm; the type is not.
- Chrome is heavy: pill logo, four text links, dark Try-free button, headline pill, card, all in different shapes/weights. No shared icon set, no sound control, no sense of place or time.
- Colour is a flat sample palette (sun, pink, night, lagoon) with a navy slab; none of it is taken from the scene, so UI and 3D never feel like one world.
- Phone: the headline pill collides with the board; card covers the floor and half of Leo's legs. Desktop: layout is fine but empty on the right.

## 1b. Page structure (founder, 4 Dec 2026; supersedes the six-scene shell below for the page's HTML)
The page answers a parent's six questions, in order, and cuts anything that answers none (copy in `src/components/landing/scenes.ts`):
1. What is this? Hero headline + one line. 2. Can I try it now? The Leo / Mia box (3 free tries, no card), the main thing on screen.
3. What does it do? Egypt (works today), Rome and the Pacific (Coming soon); every picture labelled pretend. Mars cut: it did not earn a place.
4. Is it safe? Three points, each true today (privacy notice, the tutor's rules, the parent area). 5. What does it cost? Solo and Family from `src/lib/billing/plans.ts`, the card-required trial line, the payments-off caveat until go-live. 6. Questions? FAQ from `content.ts`, then the footer.
The scroll story of section 2 still applies to the 3D stage (step 2), behind these sections.

## 2. Storyboard: one pinned stage, six scenes (about 600 vh of scroll on desktop, 500 on phone)
Stage stays pinned; HTML copy scrolls over it; scroll progress feeds `Director` as a ref (no React re-render per frame). Each scene change is the existing `time_warp` (1.6 s; 0.8 s if scrolling fast). Scroll never owns the time: a scene change that starts runs to the end; scrolling back replays it reversed. Leo comes from `place()` per scene; no new animation needed for the first cut.
Always on screen: the label "A pretend picture to help us imagine, not the real thing" (existing EraTag) in every era.

| # | Scene | What scrolls / camera / Leo | Copy line (draft) |
|---|-------|------------------------------|-------------------|
| 1 | Classroom, hello | Slow dolly in on Leo and Mia; they blink and breathe; Mia steps back. Leo waves once. Headline top-left, nothing else. | "Meet your tutor." Sub: "An AI tutor for kids, in a friendly 3D classroom." (never "ask me anything": the tutor's scope is science, maths, reading, history and the world) |
| 2 | Ancient Egypt | Warp (sand-gold flash). Wide arrival, then medium; pyramid backdrop, palm, basket. Leo waves, then open hands. | "Ask how pyramids were built. Leo takes you there." |
| 3 | Rome | Warp (terracotta). Colosseum far, Leo walks 2 steps right, camera pans with him. | "Ask who sat in the Colosseum. Leo goes to look." |
| 4 | A global era: Silk Road (yurt, camel, once generated) or Pacific voyaging | Warp (dusk orange). Slow lateral drift parallax; Leo points at the horizon. Choose one; the other waits. | "Ask how goods crossed a continent. Follow the road." |
| 5 | Space / science | `space_flight` transit; Leo with helmet (existing Mars helmet rule), camera low, stars drift. Label says "simulation". | "Ask why Mars is red. See it from here." |
| 6 | The ask box and the 3 free tries | Warp home to the classroom at "evening" light (sky eases dusk). Ask box fixed at the centre, Leo large left, Mia right. Under it: "3 free tries. No card needed for these." (only if true at launch). Paywall tease, below the fold: names what was explored, the 7-day trial and price from `src/lib/billing/plans.ts` (never import `config/pricing.json` in `src/`; tests/landingShell.test.ts keeps them equal), never urgency. | "Your turn. Ask Leo something." |
Copy rules: lower-case warm verbs, no "revolutionary", no learning-outcome or speed claims, no "real Egypt" (say "pretend"). Era dates come from `ERAS.label`. Preview scenes without files say "Preview" (as chapters do now). Scripted vs live labels stay (CLAUDE.md honesty rule).
Time-of-day thread (the borrowed mechanic): sky and light ease from morning (scene 1) to dusk (scene 5) to lamp-lit classroom (scene 6), done with lerped light colour and fog in `Director`, not post effects.

## 3. Type, colour, icons
Now (measured from repo): Unbounded (display) + Atkinson Hyperlegible (body), both SIL OFL 1.1 via Fontsource; `--m-*` motion tokens exist in `landing.css`.
Proposal:
- Display: **Fraunces** (variable, OFL 1.1, `@fontsource-variable/fraunces`), SOFT axis ~100, WONK 0, weight 600. Reason: soft rounded serifs match clay shapes and read warm, not techy. Caveat: it is also the bloodybrilliant display face; with different weights, colours and layout it is a common typeface, but if Kiko wants distance, fallback is **Young Serif** (OFL).
- Text/UI: keep **Atkinson Hyperlegible** (OFL, already licensed, built for low-vision readers; best for parents on small phones). Inter is the alternative; not recommended, no gain. Small caps: Atkinson has no true small caps, so UI labels are uppercase, 0.08em tracking, 12-13 px, weight 700.
- Scale (ratio 1.25 from 18 px, keep `--t*`): display clamp(2.4rem, 5.4vw, 4.8rem) line-height 1.05, no slab behind it; scene line 1.4rem; body 1.125rem; label 0.78rem caps. Min tap 44 px.
- Payload: budget under 120 KB woff2 for both, latin subset, `font-display: swap`, preload display only. Not measured yet; gate in step 1.
- Palette tokens, sampled from the clay GLBs and era skies (to be picked with an eyedropper in step 1, values below are starting points): `--paper #FBF4E6` (warm page and cards), `--ink #1F2A44` (navy text, softened), `--clay-teal #2F8F83` (Leo's jumper), `--clay-orange #E8743B` (Mia's jacket), `--clay-mustard #D9A93A`, `--sand`/`--terracotta`/`--dusk`/`--space #141B33` per era sky (from `SETTINGS`). Pink stays only for the single main button. Rule: UI colours are always one of the current era's sky or ink; no new hues per section.
- Grain: one subtle static noise overlay (CSS, 3-4% opacity, tiny tile) over HTML only; none on the canvas (cost, and clay should stay clean). Optional, off with Save-Data.
- Icons: one set, inline SVG, **Phosphor Icons, "bold" weight (MIT)**: sound-on/off, play/pause, arrow-down, globe, graduation-cap, lock-simple, check, x, caret. About 12 icons, copied into `src/components/landing/icons.tsx` (no runtime package, no icon font), 2 px optical stroke, rounded caps, `currentColor`. Reason: rounded and chunky matches the clay and fonts, MIT is simple to attribute. Lucide (ISC) is the alternative.

## 4. Interaction
- One scroll controller: a `ScrollTimeline` ref (0..1) plus scene index with hysteresis (no flicker at boundaries); `scroll-snap` off; keyboard (Space, PageDown, arrows) works because it is real scroll. A "Skip to ask box" link after scene 1 for anyone who wants it.
- **Top bar (founder, 4 Dec 2026, replaces the pill):** logo left; `Try free` and `Menu` right. No centre pill, no Kids/Grown-ups copy mode (one audience: grown-ups; old `?for=kids` links show the same page), no Sound button until sound exists (step 4 adds it back as a real control). Menu (a `<details>`, works without JS): Pricing, About, FAQ, Sign in. Footer: Pricing, Privacy, Terms, Refunds, Sign in. Phone: the logo mark, Try free, Menu.
- Custom cursor: desktop only, `(pointer: fine) and (hover: hover)`, a small clay-coloured dot that grows over buttons; hidden when reduced motion is on; the system cursor is never hidden over text inputs. Cheap to drop if it costs anything.
- Micro-interactions (all use `--m-*`): Leo and Mia blink every 3-6 s (random), head follows the pointer a few degrees on desktop (not on touch); scene copy fades up 8 px with 30 ms stagger; a small "tick" on the pill toggles; press scale 0.97. Nothing flashes; no more than 3 full-screen changes per second ever; warp flash is a colour dip, max 0.4 s peak brightness change below WCAG flash limits (to be checked by designer).
- Touch: same scroll, no cursor, no hover-only info; tap targets 44 px; sticky ask box respects safe areas.

## 5. Sound (default OFF, no autoplay, ever)
- One `Sound` toggle in the top bar (added only when sound exists). First tap creates the `AudioContext` (user gesture), saved in `localStorage` as a choice only; it is off on every new visit.
- Per era: one ambient bed (classroom room tone, desert wind, city murmur, steppe wind, soft space hum), 20-30 s seamless loops, crossfade 1.2 s with the warp. Tiny tap sounds (pill, Leo's wave "pop", warp "whoosh"), under 0.4 s each.
- Source: generate with our ElevenLabs sound-effects tools (loops, stings), review by ear, then store as mp3/ogg under `public/audio/landing/`. Every file gets an ASSET_LICENSES row first (prompt, date, model, plan, "commercial use per ElevenLabs terms, verify at launch"). CC0 (freesound CC0, Pixabay-free-of-attribution only if terms allow) is the backup; CC-BY-NC and anything from bloodybrilliant is out. Credits are spent only after Kiko's OK (no uncapped spend rule).
- Budget: the six beds plus taps at 64 kbps mono should be about 1.5-2 MB total (estimate, not measured); lazy-load per era only after the toggle is on.
- Kid-safe loudness: master gain capped at -20 dBFS peak for beds (about -26 LUFS integrated target), taps at -18 dBFS, a `DynamicsCompressor` limiter on the master, no sudden onsets, fade in 600 ms. Muted when the tab hides. The tutor's voice stays the separate, already-gated path (never autoplay).
- Honesty: label "Sound: music and effects, not the tutor's live voice". A recorded greeting stays labelled "Recorded greeting, not live voice".

## 6. Fallbacks (the page is complete at every level)
1. No JS or crawler: server-rendered HTML with all six scenes as sections, each with a still poster (SVG or WebP, our own art), the copy line, the ask-box link to `/learn`, price and trust text. This is also what SEO reads.
2. No WebGL, Save-Data, <4 cores or <3 GB, fps under 22 over 2 s, kill switch, loader error: stills per scene, a plain crossfade as you scroll, no pin; same copy and ask box (card-based ask works without the 3D). Reuses `canFly()` / `eraGate.ts` logic; one function, not two.
3. Reduced motion: no warp, no parallax, no cursor, no blink loop, no grain animation; still 3D frame per scene (Kiko's open question 1 in TIME_TRAVEL.md) or the stills; copy and ask box unchanged. Sound still opt-in.
4. Slow phone: start at the poster, load the 3D only on idle, drop DPR to 1.25, cap at 4 era files in memory (one era at a time, dispose on exit).
5. SEO: only `/` indexable, with one `h1` ("An AI tutor for kids" style, final text from Kiko), `h2` per scene, descriptive alt text for posters, JSON-LD stays claim-free; `/about`, `/learn`, `/parent`, `/tester`, `/api` stay noindex (`src/lib/seo/site.ts`, tests/seo.test.ts must still pass). Indexing remains off until `SITE_INDEXING=on`. Core Web Vitals: LCP is the h1 text or first poster, never the canvas; unmeasured, check with Lighthouse in step 5.

## 7. Build order (agent hours are estimates; each step ends with tester + reviewer, plus designer where visible; `/retro` after each)
1. **Type, colour, icons, pill nav, grain, posters shell** (about 6 h): Fraunces + Atkinson check, tokens in `landing.css`, `icons.tsx`, nav pill with Kids/Grown-ups and a dead Sound toggle, no-JS six-section page with posters. ASSET_LICENSES rows: Fraunces (OFL 1.1, @fontsource-variable/fraunces, version), Phosphor Icons (MIT, copied SVGs, notice kept), any poster art. Gate: tester + designer + reviewer (contrast, 200% zoom, SEO tests).
2. **Scroll timeline on the shared stage** (about 8 h): pinned stage, `ScrollTimeline`, scene index with hysteresis, scenes 1, 2 and 6 only (classroom, Egypt, ask box), `time_warp` driven by scroll, cleanup/dispose, all fallbacks of section 6. Gate: all three; run smokes one at a time on the 2-core box.
3. **Rome, the global era, space** (about 7 h): data rows and assets per TIME_TRAVEL.md step 5, light/sky time-of-day lerp, Leo walking and pointing per scene. Needs Tripo credits (plan expires 20 Dec). Gate: all three; then **Kiko's Honor X9b test with `&perf=1`** (era scene still unmeasured; do not ship scenes 2-5 before it).
4. **Sound** (about 5 h): Web Audio engine, toggle, beds and taps, loudness limiter, licence rows, tests (off by default, never starts without gesture, mute on hide). Gate: tester + reviewer + designer (labels); Kiko listens on phone speaker and headphones.
5. **Polish and ship** (about 4 h): cursor (desktop), micro-interactions, paywall tease copy, Lighthouse and a11y pass, desktop (1280, 1440) plus phone (390) plus reduced motion screenshots, CHECKPOINT.md. Gate: all three.
Total about 30 agent hours (range 24-38), plus Kiko's device checks after steps 3 and 4.

## 8. Risks and open questions
Risks
- Performance: the era scene is unmeasured on a device; six scenes means more loads. Mitigation: one era in memory, 22 fps fallback, per-era caps from TIME_TRAVEL.md. Classroom hero measured 60.1 fps on the X9b (40k tris, 62 draws) only for that scene.
- Scroll-jacking annoys parents and hurts a11y: we pin but never hijack the wheel, and always keep skip links and a no-pin fallback.
- Trying to look like their site: keep our own clay 3D, our own copy, our own palette; the shared things are an open font and general mechanics.
- Honesty drift: every scene must stay "pretend picture", scripted vs live labelled; paywall copy states only what is running.
- Weight: fonts, icons, sound and six scenes all add bytes; set a page budget in step 1 and report real numbers.
Open questions for Kiko
1. Display font: Fraunces (warm, but same face as the site you studied) or Young Serif for distance?
2. Global era for scene 4: Silk Road (needs a generated yurt and camel) or Pacific voyaging (canoe, caravel)?
3. Is "3 free tries, no card" the line to show on the landing, given the 7-day trial with a card comes after? (Billing is not live; the copy must match what runs on launch day.)

## Step 2: one stage (plan, 4 Dec 2026; supersedes 1b's stacked sections for `/`)
Founder feedback (4 Dec): one landing screen, not three cream sections; more colour; the pricing area must look designed (Leo leaning on the Solo card, waving); borrow the pinned-stage mechanics; no staging or "coming soon" copy anywhere; a parent must get: what is it, try it, what it does, is it safe, what it costs.
- **One stage.** `/` is one pinned full-viewport stage (`position: sticky`, 100svh) holding the existing 3D classroom with Leo and Mia. Native scroll only: no wheel/touch hijack, no scroll-snap. The scroll position picks the beat (centre-line rule with hysteresis); nothing is scrubbed per pixel. Beats are real `<section>`s in page order, each with an `h2` (beat 1 keeps the `h1`); their content scrolls over the pinned stage (on short screens and phones the long beats simply flow).
- **Beat 1 HELLO:** the classroom, the headline (now on the LEFT on desktop; the camera puts Leo and Mia on the right), the Ask box with the 3 free tries. The taste flow (pick, tries, story, paywall, mic gate, daily reset) is untouched code.
- **Beat 2 ASK ABOUT THE PAST:** the stage crossfades to the existing Egypt still poster (ScenePosters.tsx) with the pretend label, the example question and "Ask it now" back to the Ask box. No 3D era here: the era scene is opt-in (`?era=on`) and its phone fps is unmeasured, so the scroll never starts it. Rome / Pacific "coming soon" cards are gone.
- **Beat 3 IS IT SAFE:** the three SAFETY points (same wording) as cards floating on the classroom, the privacy link.
- **Beat 4 COST (finale):** PlanPicker (same component and data as /pricing: plans.ts + catalog) restyled for the stage, Monthly/Annual when configured, top-ups, Start 7-day free trial (/sign-in), TRIAL_LINE. The camera solves its position from the Solo and Family card rectangles so Leo stands behind the left edge of Solo (the card covers his left arm, so he reads as leaning) and Mia beside Family; Leo waves (the animator's existing `wave` gesture, a fixed code call, not brain output) when the beat arrives, at most 3 times, never with reduced motion. No WebGL or GLB failure: the procedural rig or the still poster; the cards stand alone.
- **After the stage:** a quiet footer block: FAQ as `<details>` (FAQ text, with the trial answer made launch-true), footer links.
- **Chrome:** top bar unchanged (logo, Try free, Menu). Bottom: a step pill (4 in-page links, `aria-current="step"`) and a counter "02 / 04 · ASK ABOUT THE PAST" (display face, no slashed zero). No Sound toggle: no sound ships yet. No "Play the story" button in this step (open question for Kiko).
- **Fallbacks:** no JavaScript or reduced motion: the stage is not pinned; beat 1 is the classroom (3D or poster) and beats 2-4 are plain coloured sections with their stills; nothing moves on scroll. No WebGL: the classroom poster stays on the stage. Focus entering a beat scrolls it into view (no content only reachable by scroll position).
- **Colour:** taken from the classroom render: wall teal, rug coral, sun yellow, chalkboard green, warm wood; Fraunces + Atkinson stay; Phosphor icons inline. No new files, fonts or paid generation in this step.
- **Tests:** landingShell (beats, headings, no Coming soon, no staging copy incl. "not switched on" / "nothing is charged" anywhere on the page), tasteUi (prices only in the cost beat), landing smoke (beats, pill, counter, focus, reduced motion, no-JS), screenshots `scripts/out/stage-*`.

### Step 2 as built (4 Dec 2026, after three founder notes during the build)
- **Plans beat = the founder's target mockup** (`/home/claude/reference/pricing-target.png`, layout only, none of its launch wording): night sky into an Egypt dusk (`PlanBackdrop.tsx`, inline SVG), cream headline "Find your Gleeful plan.", Solo cream / Family mint cards, Leo leaning on Solo's top-left corner and Mia mirrored on Family, hours line, "Need extra hours?" (packs, only when configured), a dark trial bar. `/pricing` uses the same `PlanPicker` and backdrop. The 3D camera lean was dropped in favour of the cut-outs: they work with reduced motion, no JS and no WebGL too.
- **Cut-outs** are renders of OUR GLB rigs (`scripts/teacher-cutouts/`: harness.ts + render.mjs in local headless Chrome, encode.mjs to AVIF/WebP 300/600 px and `src/components/landing/cutouts.ts`, which also stores where the leaning hand is). Swappable: replace the PNGs and re-run encode.mjs. Beat 2 stands the same Leo and Mia in the Egypt still (the drawn tutors are left out there).
- **No pills** (founder, 18:47): controls are uppercase tracked labels with a glyph; the step indicator is a thin rail with numbered ticks (counter at its left end on wide screens); Monthly / Annual is two words with a sliding underline (still radios); badges are small caps with a dot; the one primary action per view is a solid 8px block with a hard offset shadow and an arrow. A single soft band sits behind the top bar and behind the rail. `scripts/landing-smoke.mjs` fails on any control with a radius over 10px.
- **FAQ** rewritten as parent questions; each answer is backed by a prompt, plans.ts or a page (header of `content.ts`); hour packs appear only when the catalog has them.
