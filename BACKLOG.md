# Backlog (the nightly task reads this top to bottom)
Rule: pick the first unblocked item, build it with the agent workflow (tester + reviewer, designer for visuals), push to main, tick it, update CHECKPOINT.md.

## Now
- [~] **Weather in every world (Kiko, 10 Dec 2026: "weather also illustrated and animated; the lesson topic sets it"; soft launch this weekend).** STAGE 1 BUILT 10 Dec (not yet pushed when written; see CHECKPOINT): validated `setWeather` command (rain, snow, heat, wind, fog, storm, clear; src/lib/weather/spec.ts), camera-attached particles (src/components/scene/Weather.tsx), page layer with fog, hot-sun glow, storm darkness, soft lightning and a "Pretend ..." chip with a close button (WeatherVeil.tsx), sounds (rain, wind, thunder in public/assets/audio/weather/), auto-off after 90 s and on travel, none on the Moon or sea floor, wind only on Mars, one per reply, never on a sensitive topic. LEFT: (a) three sounds generated but not in the repo (snow hush, storm wind, summer calm: ElevenLabs flow son8XTHJlsQMCGQd32lW; the shell and built-in browser cannot download them, so download by hand into D:\Downloads, then stage, loop-trim and add rows); snow, hot sun and fog are silent until then; (b) STAGE 2 = ground that changes (snow on the ground, cracked dry soil for heat, puddles, drifting autumn leaves), seasons by world (wet/dry season too, not only four), sky presets; (c) STAGE 3 = tornado and hurricane as a stylised spinning funnel / cloud spiral seen from a distance, labelled as an illustration, calm tone, after soft launch; (d) the tutor does not yet travel to an outdoor world on its own for weather topics (it can use the classroom). Never from the child's location. Not scale-accurate: say so. Review leftovers: tell the tutor when the child closed the weather (a report line, hint only); duck or lower weather sound under the tutor's voice (needs a listening test on a real phone); a jsdom render test of WeatherVeil (reduced motion: no flash); iOS autoplay unchecked.
- [ ] **Pricing line no longer true (Kiko, 8 Dec 2026: keep Dodo's adaptive currency).** Dodo shows and charges in the parent's local currency (test checkout: PHP 1,934.46 for the US$29 plan). The public line "One price in every country, in US dollars" (/pricing and wherever else it appears) must change, e.g. "Prices shown in US dollars. At checkout you pay in your local currency." LAND owns the page; the parent area cards say US$ too and are fine with the same note.
- [ ] **Public-launch wording sweep (Kiko, 8 Dec 2026: "all wordings should work as if we're serving the public").** Parent area done by the payment agent. Left, by owner. RULE: change the tone, never the facts; a line that says something is scripted, estimated or not lawyer-reviewed stays true until the thing itself changes (CLAUDE.md honesty rule; public claims are Tier 2).
  - LAND: site title and description "(early access)" (src/lib/seo/site.ts, (marketing)/layout.tsx), opengraph-image "Early test version", landing strap (chapters.ts), aboutCopy ABOUT_STATUS, scenes.ts note, footer link "Scripted demo".
  - [x] (Done 8 Dec, lesson chat) /learn start screen and HUD: no "Test version", no "Scripted" chip, no vendor name; the AI vs prepared-answers fact stays in plain words (badge, info panel, small print). Still LAND: the /learn page title and description say "demo lesson is scripted" (src/app/learn/layout.tsx) and the privacy notice says "The demo lesson at /learn is scripted".
  - KIKO + lawyer: /privacy, /terms, /refunds say "Early-access version" and "a lawyer has not reviewed"; privacy says "Gleeful is a test product". These can only change after the lawyer review. Consent text (src/lib/consent/text.ts, versioned) says "early-access wording".
  - PAY: the yellow "Payments are in test mode" note shows only while PAYMENTS_MODE=sandbox; it disappears by itself at `live`.
- [ ] **Confused-face Leo for the 404 and error pages (Kiko, 8 Dec 2026).** The pages are live with the smiling "Leo presenting" cut-out plus a pink "?" (src/components/app/Oops.tsx). No confused or frowning Leo art exists (the GLB has no mouth). Make one (Tripo or an artist), save as public/assets/app/leo-oops-{300,600}.{avif,webp}, add the ASSET_LICENSES.md row, change `LEO` in Oops.tsx.
- [x] **(Done 8 Dec, main: AccountLinks.tsx + AppHeader signOut.)** **Sign in / sign out visibility (Kiko, 8 Dec 2026; for the UI build, not the payment agent).** (1) Landing: at a narrow width (about 650 px, the in-app pane) the top bar shows only "Pricing"; "Sign in" is inside the menu. Show a visible "Sign in" in the top bar at every width. (2) Once signed in, the landing top bar should show "Parent area" (and a way to sign out) instead of "Sign in". (3) The setup screens (/start, steps 2 to 4) have no sign-out: a parent who signed in with the wrong account is stuck. Add a "Sign out" link there; the working route is `POST /auth/sign-out` (same-origin, redirects to `/`). Needs a designer pass on desktop and a 390x844 phone.
- [ ] Enforce `maxChildren` per plan (Solo 1, Family 4): the landing and /pricing now say "For one child" / "For up to 4 children", but nothing stops a Solo parent adding more children (reviewer, 4 Dec). Enforce in the parent area (add-child form + server check) with a test.
- [x] GLB teachers phase A (21 Nov): Leo and Mia as rigged Tripo characters + 17 clips ON by default since 21 Nov (kill switch NEXT_PUBLIC_CHAR_GLB=0, escape hatch ?rig=procedural), procedural rig is the fallback. Pipeline `scripts/build-characters.mjs`, runtime `src/lib/teacher/glb*.ts`, tests (characters, glbClips, glbAnimator), `npm run smoke:glb`. Awaiting tester/reviewer/designer, then the founder's look at the screenshots.
- [x] Grown-up gate before landing voice (22 Nov, founder approved; branch `grownup-gate`): mic + spoken replies off until a grown-up taps Yes (light check, not age verification). Awaiting tester/reviewer/designer.
- [ ] Gate follow-ups: the same gate for the `/learn` demo mic and voice; designer look at the card at 390x844 and with a screen reader; decide whether a remembered Yes should survive a new tab (today: per tab session).
- [ ] Landing phone polish (designer, 21 Nov): hide the 'pretend picture' card on phone from the FIRST answer on (it covers the board text; today it is hidden only once the paywall shows). 'Mute voice' shows on/off through aria-pressed plus the icon only (the label stays 'Mute voice'): consider a visible on/off cue.
- [x] GLB round 2 (21 Nov): tester bugs (walk/act floor, per-rig smokes, pointAt facing, cache header), reviewer disposal notes, loading line, merged backlog-a11y with a face-safe paywall layout. Awaiting re-check by tester/designer.
- [ ] GLB phase B (needs the founder's decision on the look): turn the flag on after a real-phone test (Honor X9b: fps, memory, load time of 2.5 MB), Mia's trousers colour, a real eating clip + snack prop, face (blendshapes or a texture-swap mouth) if lip movement is wanted, map `cheer`/`bow`/`laugh_01` to new gestures, give the old scroll hero (`HeroScene.tsx`, unmounted) the GLB path or delete it, per-character height and framing tune, ASSET_LICENSES: confirm Tripo animation presets are covered.
- [x] Landing taste live feel + guided arc (21 Nov): mic, spoken replies (ElevenLabs landing pool 5k chars/day, browser-voice fallback), ACT, Stop/voice toggle, model CHOICES replace starter chips, name-in-system-prompt fix, procedural pr_pyramids/pr_palms, grown-up paywall naming the topic. Awaiting tester/reviewer/designer, then commit.
- [ ] Run the taste prompt against the real model (small, capped): 10 questions across maths/animals/history/reading/GMRC + the safety set adapted for /api/taste; check arc, CHOICES, ACT, "are you a real person". Needs Kiko's OK (spend).
- [ ] More procedural props on demand (volcano cone, globe, simple boat, rice terraces) so pictures fit common questions.
- [x] Phase 1 acting out (21 Nov): `act` command (run, jump, eat, sit, clap; swim and climb built but no world allows them yet), per-world `actions` in the registry, procedural overlays in the animator, prompt + scripted "can you jump?", unit tests + `npm run smoke:act`. Awaiting tester/reviewer/designer.
- [ ] Acting phase 2: water scenery (a pool or lake world) so `swim` can be declared; a climbable (ladder, tree, rock wall) so `climb` can be declared; small procedural food props for `eat` (own primitives, no paid assets); a run that travels between spots; designer review of how sit and crouch frame on a phone (legs sit under the choice buttons).
- [ ] ELEVEN_PUBLIC on for the lesson demo (the landing taste now has its own pool, on with the key) → pick real Leo/Mia voices.
- [ ] `tests/evals/` + `npm run evals` (docs/BRAIN_LEARNING.md step 1).
- [x] Figure tiers: 3D character → portrait → name card; napoleon.glb wired as first character (21 Nov). Placement (left/center/right) and view (full/closeup) are validated words; code places. Still open: teacher reacts to the figure, compare two figures, wall/hand placements, portrait tier has no rows yet.
- [x] Tripo batch 1 (17 models: 12 animals/space/nature props tp_*, 5 people) shrunk, licensed, wired. Rizal added (realistic draft, 694 KB). Next batch: driven by what kids ask.
- [ ] Portrait fallback: Wikimedia public-domain files (needs approval to browse), licence rows.

## Lesson UI and brain (lesson chat, from 8 Dec 2026)
- [x] (9 Dec) Show table step 1: count, share and sort with 30 library things, name cards or counters for anything else, and the "Visuals to build next" list on /admin (docs/SHOW_KIT.md).
- [x] (9 Dec) `visual_gaps` applied live. Check /admin "Visuals to build next" after one real lesson with a missing thing.
- [x] (9 Dec) Tripo batch 1 in the library: toy car, cow, chicken, pig, goldfish, songbird, flower in a pot. Still to export: dog, cat, sheep, snail, bee.
- [x] (9 Dec night) Render plan batch A in the library (docs/RENDER_PLAN.md): mango, banana, egg, orange, cookie, cupcake, tomato, strawberry, sheep, bee, book, crayon, pencil, leaf, seashell, ball, teddy bear, cup, coin. Made but not yet exported: die, balance scale, wall clock, carrot, snail, dog and cat (heavy 2M-face first tries: regenerate). Tripo's page stopped loading its plan settings at 22:30 (price showed 70 instead of 40), so generation is paused.
- [ ] Show table polish (designer and tester, 9 Dec): placed name cards with long names are too small on phones; with 3 groups the middle sign covers the tutor's body; counts of 8 to 20 cover his body (never his face); focus drops to the page after the last sorted thing; the close X is round (shared widget style). Run `scripts/kit-break.mjs` after any change.
- [x] (9 Dec) Show moves inside every world (market, Mars, rainforest), tutor does the first step; world builder (PlaceScene); Rainforest world; /admin "Worlds to build next".
- [ ] Next worlds (founder: "Every new topic!"): Garden / pond (living things: needs Tripo flower, bird, snail, bee), Farm (dog, cat, cow, chicken, pig, sheep), Ocean (orca, shark, fish: needs a water look), Human body, Weather and sky. Then whatever tops /admin "Worlds to build next".
- [ ] Rainforest: facts pending human review; tarsier is small on a phone; no scripted (no-AI) path for it yet.
- [ ] Show table next: (2) bulk Tripo run for curriculum things (dog first), (3) compare and order, (4) look closer with labelled parts. Also: drag instead of tap, group signs sit over the tutor at some sizes, the board still says "Ask me a question!" while the table is out.
- [x] (9 Dec) Practice 1 batch: go to the world first when one fits (division -> market), question stays above its buttons, ask before telling, hints that do not give the answer, labelled Type button, tutor personalities. docs/BRAIN_LEARNING.md "Practice log".
- [ ] Add a controller test for `choicesTurn` (buttons restored after Stop keep the question of the turn that offered them); tester, 9 Dec.
- [ ] Watch in practice 2 (prompt-only rules, not enforced in code): ask before telling; hint quality after "I don't know"; one best answer in choices. Add live eval cases once the wording settles.
- [ ] The opening still offers "Mars (science) / Sharing equally (math) / Fraction bars" to every child: fit it to grade and interests.
- [ ] First answer felt slow in one test turn (about 4.3 s to text, about 6 s to sound). Measure across a real session, then decide (streaming, shorter prompt, prefetch voice).
- [ ] Locked state when time runs out or a payment fails: one calm screen, one exit to /parent (doc 24 item 7). Not built.
- [ ] "Getting the classroom ready" screen, kid home, grown-up gate before the mic on /learn (doc 21, doc 24 items 4 to 6). Not built.
- [ ] At widths 600 to 760 px (and tall narrow windows) the start card sits over the tutors' bodies; faces stay visible. Better: move the camera up or the card to a side sheet.
- [ ] If ElevenLabs fails mid-lesson the browser's built-in voice takes over (robotic). Founder dislikes it: decide between silent captions and the fallback voice.
- [ ] Pick the real Leo and Mia voices (still the stand-in ElevenLabs voices; `/api/voice` says `standInVoices: true`).

## Next
- [x] **(Done 11 Dec 2026, main: InfoScenes.tsx, InfoPage.tsx, info.css, StartShell.tsx.)** UI pass on /start, /terms and /privacy (founder, 11 Dec 2026, from live test; he then asked for it directly): the "We updated our permission wording" page was a long left-aligned wall of text with a 3-line heading and a narrow column. Still open: /parent and /sign-in were not part of this pass. Words and consent flow unchanged.
- [ ] Math board for algebra/calculus live sessions (founder, 30 Nov, FB AI-blackboard reel): handwritten equation -> live graph -> child drags a slider -> curve moves, story beat before the check. Spec in docs/MATH_BOARD.md. Brain-driven (Haiku chooses equations, code validates + draws, safe parser); not started; needs Kiko's answers on first grade band and sliders-vs-handwriting.
- [ ] Signed-in sidebar/burger; per-learner lesson summaries table (RLS, tests/db, mutant); privacy/consent update.
- [ ] `brain_signals` aggregates table (after Kiko OKs what is logged).
- [ ] Nightly scheduled task + weekly 5-line report.
- [ ] Phone card vs chalkboard text overlap; scene lighting (designer, shared Stage lights).
- [ ] GitHub Actions gate (typecheck, test, mutate) on every push.

## Later: 3D artist (after revenue; founder, 7 Dec 2026)
- Both tutors' left arm bends a little awkwardly at the elbow in the idle (visible on the landing classroom). Kept as is for now. Brief for the artist: the full-detail Tripo models (see ASSET_LICENSES), clean bind pose and skin weights on the arms and hands, then we re-bake the Tripo motions with `scripts/bake-motions.mjs`.

## Kiko only
Console 50/80% alerts, ElevenLabs key spend cap + training opt-out, Honor X9b real-device test, SITE_INDEXING at launch, lawyer review, payments/Vercel Pro.

## Admin page follow-ups (22 Nov)
- [ ] /admin is built read-only (ADMIN_EMAILS). Set ADMIN_EMAILS in Vercel, sign in at /sign-in, open /admin. Google sign-in: founder is adding the Supabase Google provider.
- [ ] Sign-up / trial / consent totals need a founder decision (secret key in one admin-only route, or a reviewed count view + RLS tests + mutant). Shared counters need the `brain_signals`-style table.

## Personal greeting and interests (idea, 23 Nov 2026)
- Step 1: greet by the saved nickname ("Hi, Gaddi! I'm Leo, your AI tutor") and set question level from the saved grade. Read only from the server-side profile, never from child-typed text.
- [x] Phase 1 built (23 Nov, uncommitted until main session commits): parent-only fields `interests` + `name_say`, consent v2026-11-23.v1, privacy notice, migration `20261123064826` NOT applied live (founder pastes it into the SQL Editor). Awaiting tester/reviewer/designer and a lawyer look at the wording. Child-facing use is NOT built.
- [x] Phase 2 (8 Dec 2026, lesson chat): Leo/Mia read nickname, grade and interests server-side and use them; the hello and the start screen say the child's name; consent 2026-12-08.v1 + privacy notice updated (lawyer has not seen the wording). No "remembers you" claims.
- [ ] `name_say` for the voice (send the respelling to the voice only, keep the caption spelling). Not built.
- [ ] Tell the parent when a nickname cannot be spoken (digits, symbols, more than 3 words or 24 characters): today the tutor silently uses no name (reviewer, 8 Dec).
- Step 2 (founder decision first): parent picks interests from a fixed list; Leo uses them in examples. Needs a consent-text and privacy-notice update and a re-confirm.
- Step 3: short first-session intro chat that only fills the same fixed lists.
- Also: optional "how to say it" field for the name (voice pronunciation). No "remembers you" claims until measured.

## Payments vendor switch (28 Nov 2026)
- [x] Dodo Payments live account approved 4 Dec 2026 (was: Product Information submitted (Individual, SaaS/AI software) and under review (they say ~72h). Founder still to do: ID check (Persona), bank (UnionBank PHP, name must match ID), 2FA by 7 Dec 2026).
- [x] Dodo adapter built (4 Dec 2026): provider interface, checkout session, Standard Webhooks, customer portal, old provider code removed. Founder next: docs/BILLING_GO_LIVE.md (env, webhook URL + events, test round, then one live purchase + refund). Confirm UNVERIFIED payload fields from one real test delivery before `live`.
- [ ] Polar only if Dodo declines (its policy lists AI content generation as "may not be accepted"); Paddle application still unanswered.

## Marketing video tooling (idea, 14 Nov 2026)
- [ ] OpenMontage (github.com/OpenMontageInc/OpenMontage): possible tool for marketing videos once we start marketing. AGPLv3, so keep it OUT of the Gleeful codebase; verify the real source repo first; run it isolated from our keys; follow the honesty/kids rules; add ASSET_LICENSES.md rows for anything used.

## Landing page motion + field trip (28 Nov 2026)
- [ ] Motion polish from Charles Liu's reel (ease-out entrances, 150-250ms popovers, 30ms stagger, press scale 0.97, pulse on correct, exits 20% shorter, no bounce on everyday UI) as shared motion settings; reduced motion respected.
- [ ] "Take a field trip" scroll section below the hero: classroom -> Mars -> Fair Share market -> parent view -> ask box; reuse existing worlds and scenes, lazy-loaded, still-card fallback for reduced motion / weak phones / no 3D. No new worlds, no scroll hijacking.
- [x] Greeting audio wired (28 Nov, commit 382586c).
- [ ] Landing polish round after the story taste ships: motion tokens, design laws (docs/DESIGN_LAWS.md), field trip section, every state designed.

## Product bar (founder, 30 Nov 2026): "paying $29 a month is a no-brainer"
- Storytelling is the moat and runs through EVERY lesson and session, not only the landing taste: answer briefly, take the child there (visual + narrated beats), break mid-story with "want to know more?", then one check question. The landing story taste (30 Nov) is the template; /learn must match or beat it.
- Next audit: run real kid-style questions through /learn, list every place it falls short of that bar (flat answers, board-only text, no visual, no pause, no check).
- Other parts of the no-brainer: parent summary after each session, facts verified against sources, safe by default, fast and never broken, honest labels. Live voice, latency and memory stay unclaimed until measured.

## Cleanup (reviewer, 4 Dec 2026): dead code after the one-stage landing
- [ ] Remove when nothing imports them (check with grep first, keep tests green): `src/components/landing/HeroScene.tsx`, `src/components/landing/worlds3d.ts`, `src/components/landing/Posters.tsx`, `src/components/landing/chapters.ts`. Left alone on purpose while another builder works on new files.

- Consolidate docs/AGENT_LESSONS.md (238 lines, target ~120): merge near-duplicates, prune lessons whose tests make them hard to repeat. Tier 0, do in one pass.
- JS-off: Plans beat says "ask Leo or Mia 3 questions free, right here" while the hero says asking needs JavaScript (`TRIES_LIVE` in scenes.ts). Make the no-JS line true.
- Add stage-e-smoke check for the real speak/duck/un-duck chain and a Plans-beat check in taste-unavailable mode.
- Delete dead code: HeroScene.tsx, worlds3d.ts, Posters.tsx, chapters.ts (see reviewer note).
- [ ] After the 11 Dec batch: measure the tutor's talk share and the voice cache hit rate in real sessions; durable voice cache for lines with no child's name (needs a privacy decision and a storage choice); add a line to the Privacy Notice if audio is ever kept beyond server memory; pre-record the fixed lines; tell the tutor when the child closed a game; listen test on a real phone (mic, Stop, weather sound).
