# Agent lessons (read before every build, test or review round)

This is the team's memory. Agents do not learn between sessions on their own: this file is how a mistake found once stops happening again. `/retro` maintains it after each round.

Rules for entries:
- One line per lesson: **pattern → rule → where it is enforced** (a test, a check, or a checklist line). A lesson with no enforcement is not finished.
- Only recurring or costly patterns. Delete entries whose enforcement makes them impossible to repeat and that have not recurred in 5 rounds (note the removal in the round log at the bottom).
- Keep this file under ~120 lines.

## Data from the browser or the model
- **Untrusted ids used as object keys** (`__proto__` skill id crashed /parent) → look ids up with `Map` / `Object.hasOwn`, validate with the shared regex (`SKILL_RE`) in the app AND a DB `check` → `tests/store.test.ts`, `tests/db/attacks.test.ts`, /security-check step 7.
- **Client-asserted facts treated as truth** (attempt `context`, `hintsUsed` forcing Sonnet, `started_at` back-dated) → the server or database decides; the client's value is a hint at most → `tests/brainServer.test.ts`, `tests/db/rls.test.ts` (started_at), mutant "client can back-date a session".
- **Model text rendered with only partial cleaning** (board text and choice labels skipped the link filter; emails and shorteners slipped through) → every model string goes through `sanitizeSay` before any surface → `tests/brainAttack.test.ts`.
- **Rules that live only in the prompt** ("one question per reply") → enforce in code after the model answers → `buildReply` tests.

## Limits and spend
- **In-memory limits on serverless are per warm instance** and reset on cold start → call them a brake; the Console spend limit is the ceiling until `brain_usage` is wired → SECURITY.md "Stage B", CHECKPOINT go-live list.
- **Keys chosen by the client (learnerId, sessionId, forwarded IP) can be rotated** to bypass per-user caps → no public traffic until sign-in + DB limits; private tests behind a tester passcode → `tests/brainAttack.test.ts` (skipped repro), go-live blocker.
- **Evict-oldest tables let an attacker reset a victim's counters** → full tables refuse NEW keys, never evict live ones → `tests/brainServer.test.ts`.
- **Lengths counted in characters, not bytes** → cap request bodies in bytes, read as a stream with a timeout → brain route tests.

## Conversation flow
- **Child stranded after Stop / failed mic tap** (prompt lost, nothing on screen) → strand guard restores the unanswered prompt or sends `resume` → `tests/controller.test.ts`.
- **Old turns leaking after an interrupt** (queued lines, gestures) → every action carries a turn id and is dropped when stale → controller and stateMachine tests; tester step 4(a).

## Honesty
- **Labels that claim more than is running** (badge said AI when the script answered; scripted Mia said "your AI teacher") → the badge is bound to the brain that actually answered; scripted copy never claims AI → `tests/brainKind.test.ts`, journey check; reviewer treats overclaims as BLOCK.
- **AI copy gated on the build flag, not on what the visitor can reach** (model build behind the tester gate: visitors without the code heard "I'm an AI teacher" and got the script) → AI wording follows `useReach().ai` = probe `configured` + (gate off or tester code present), never `NEXT_PUBLIC_*` alone; until the probe answers, show the non-AI copy → `tests/honesty.test.ts` renders the start screen and preview line for scripted / no key / gate without code / with code.
- **Page titles / social cards claim more than the page** (`<title>` said 'a live AI teacher' while the public demo is scripted; titles reach Google and link previews where the body's caveats do not) → every title and description must say 'early access' and never 'live'; tests/seo.test.ts checks them.
- **Docs saying something is deployed or verified when it is not** (CHECKPOINT said the migration auto-deployed; it had not) → only write "done" after checking the live system (connector, curl, dashboard), and say how it was checked.

## Platform facts that bit us
- **Supabase GitHub auto-deploy needs Pro (Branching).** On the free plan migrations do NOT go live on push → Kiko pastes each reviewed migration into the SQL Editor; verify with the connector (`list_tables`, `get_advisors`) → docs/AGENT_WORKFLOW.md.
- **The Supabase connector holds one organization at a time** (Gleeful vs 1Autism) → always pass the Gleeful project ref `ptuglrngmovoryqqmtsw`; never act on another org's project.
- **Vercel Hobby team "Gleeful" is separate from 1Autism PH** → never deploy Gleeful into the 1Autism team.
- **Prices and model ids change** → check official pages before quoting (`/cost-report` step 1).

## How agents work together
- **Forks cannot spawn agents** → the orchestrator (main session) runs tester and reviewer itself after a fork builds; a fork's self-review is never a verdict.
- **Agents clashed on port 3111 and `pkill -f next-server` killed each other's servers** → each agent uses its own port (`PORT`, see below) and stops only the PID it started → /security-check, tester.md.
- **`kill $!` after `npx next start` kills npx, not the server**, so the old build kept answering and a check looked like it failed → `npm run stop` (scripts/stop-server.mjs) stops only this checkout's next-server → tester.md, /security-check.
- **`pkill -f "next start"` also kills any shell whose command line contains that text** (another agent's gate died mid-run) → never pkill by pattern; use `npm run stop`.
- **Journey timing checks can flake when two agents run Chrome at once** ("mouth moves while speaking" failed once under load, passed on rerun) → rerun once before reporting; a failure that repeats is real.
- **Two builders editing one working tree** → a second builder works in its own clone and runs `git pull --rebase origin main` plus the gate before pushing.
- **Tester ran on a moving tree** (files edited mid-run) → test a pinned commit (`git archive <sha>` into a temp dir) when others are building.

## Honesty and accessibility
- **A code-side text filter on model output deleted a required safety answer** (the no-re-intro strip removed "I'm Leo, an AI teacher" for a child asking "are you a robot?") → scope output filters to the input kinds they target; test that every SAFETY_RULES obligation survives `buildReply` → `tests/uxRound.test.ts`.
- **`aria-label` on a composite badge dropped a visible honesty label** ("Simulation") → the accessible name must include every visible label.
- **Client-asserted facts reach the prompt** (widget `target`) → word them as "the app reports", never as ground truth; no evidence recording or escalation off them.
- **Code cited a spec file that wasn't in the repo** → every `docs/X.md` reference must resolve.
- **Early return after a temporary state mutation** (Prewarm left hidden worlds visible) → restore in a `finally` that wraps everything after the mutation.
- **Formatters that round can map distinct ticks to one label** → validate format against step (integer needs whole numbers; decimal ≤3 places) so a false CORRECT is impossible → `tests/widgets.test.ts`.
- **Shared "last answered" state set by cancelled/slow async runs** → badge kind follows the latest turn only (FallbackBrain sequence) → `tests/claudeBrain.test.ts`; a test must never enshrine a behaviour that contradicts the honesty rule.
- **`compileAsync` polls forever after context loss** → use sync `gl.compile` and skip when the context is lost.

## Media and new vendors
- **Async fetch before playback with no stale guard** (voice lab: a slow first tap could start sound after the listener moved on) → bump a request id in stop()/play() and bail after every await.
- **Blind-test UI let a listener rate a voice that never played** → rating enabled only after the slot has actually started.
- **Page copy said "sends nothing" after a fetch was added** → `tests/voiceLab.test.ts` checks the page's copy against its fetch use.
- **A new vendor key needs four things in the same change**: secret-scan regex, `.env.example`, ASSET_LICENSES row, SECURITY.md section.
- **Counter refunds after an await must use the bucket captured before it** (day rollover).

## Styling
- **Bare element selectors in globals.css leak across surfaces** (a lesson-icon `svg { width:1.35em; path fill:none }` rule blanked the landing illustrations) → scope app styles under `.app`, landing styles under `.lp`; never style a bare element globally except resets → `npm run smoke:landing` ("poster mode shows the still illustrations").

## Classroom landing UI (Nov 2026)
- A `display:grid` card with one auto column grows to its widest child's min-content (a text input pushed the Ask button out of the card on a 390px phone) -> `grid-template-columns: minmax(0, 1fr)` on card grids; check the right edge in the phone screenshot.
- Where the headline pill goes depends on the state: it hid Leo's face (left) in the choose state and the board text (centre) otherwise. Read BOTH the choose and chat screenshots after moving any overlay; never judge from one state.
- Body font Atkinson draws a slashed zero: do not show a bare "0" counter; say "3 free tries" instead of "0 of 3 used".
- A disabled pill must still look like a pill: solid neutral fill, 2px edge, 5.6:1 text, no 3D shadow; never `opacity` on a pink button (reads as broken).
- Bare `.lp :focus-visible { border-radius: 6px }` squares the focus ring of rounded cards: set the card radius on its own `:focus-visible`.
- `kill` only the PID of your own port (find it by `/proc/<pid>/cwd` and cmdline); `pkill -f next` or a loop over every match can hit another agent's server.
- A fixed-width centred card and a right-hand picture overlap on 1280px desktops (the card hid the first words of the 'pretend picture' label); and a long spoken reply grew the phone card until it covered the tutor's face. -> size side panels from the card edge (`50vw - 334px`), cap phone card padding/fine print, and screenshot the LONGEST reply in the speaking state on both viewports (`scripts/cap.mjs` pattern in a /tmp copy).
- A changing label plus `aria-pressed` reads twice ("Voice off, pressed"): use one or the other. A pink focus ring on a cream card is 2.6:1: add the night ring.
- A section grid with more columns than items, plus a heading capped at 18ch and left-aligned, leaves a third of a 1920px screen empty (steps had 4 columns for 3 items). -> columns = item count, centre the section headings, one shared wrap width (1160px); read the 1280, 1920 and 390 shots of the sections BELOW the hero too.
- "Ask X anything" copy (headline, chalkboard, steps) overclaimed what the landing tutor does (3 short answers, 1-2 sentences, learning topics only, may be wrong). -> say the scope ("a question about science, maths, reading, history or the world"); rotating example text must be answerable in a sentence (`tests/greeting.test.ts` bans anything/exam/all).
- A rotating placeholder must be bounded (one loop), static under reduced motion, and never the only label (the sr-only label stays).
- The clips' finger tracks twist these hands (finger bases roll ~110 degrees against the Tripo rest pose, the 'fist'); `assembleGlbRig` drops them and `glbAnimator` writes finger poses from the character's own rest pose every frame (absolute, so no pile-up; `dispose()` restores rest). Judge hands with `scripts/hand-shots.mjs` close-ups (before/after in scripts/out/hands-*), never from the full frame; Leo's T-pose hand is rolled ~40 degrees, so palm direction comes from the knuckle row, not the hinge axis -> tests/glbAnimator.test.ts 'GLB hands'.
- **Leo's hands were never a mesh problem: his T-pose hand is rolled ~90 degrees from Mia's (palms forward, thumbs up; Mia palms down) and glbRig assumed palms down.** His 'palm' was the back of his hand and fingers curled about a skewed axis, so every tweak (idle roll, curl, palm-roll hook) fought the wrong frame for a week. -> `palmFrame` in glbRig derives the palm normal from the knuckle row plus handedness, hinge/fan axes follow it; when a character's hands look wrong, FIRST print thumb/knuckle-row directions in the T pose (`scripts/hand-closeups.mjs` renders front/side/3-4 tiles beside Mia) and check handedness independent of the code path -> tests/glbAnimator.test.ts 'palm frame holds for any roll' (mutant: flip the side sign, 6 tests fail). Never retune offsets before the frame is verified.
- The GLB wave was IK-targeted at the ear (0.07 out, 0.17 up): it read as a salute. Hand beside the shoulder (0.15 out, 0.13 up) clears the head. The curled hand is the baked mesh pose, not the animation.
- A bone offset of a few degrees swings a hanging arm a lot at the hand (0.3 rad crossed Leo's hands in front of his hips, 0.08-0.19 looked right), and the clip's idle loops even under reduced motion (hips moved 0.12 rad in 3 s). -> tune arm offsets from the close-up (`scripts/hand-shots.mjs`, desktop crop) and not from a number; freeze the idle clip for reduced motion (`chooseLayers`) -> tests/glbAnimator.test.ts 'GLB idle stance'.
- A new idle behaviour changed the hand test's geometry (palm direction moved with the wrist roll): a tuning hook (`handOverride`) must switch off every automatic hand effect, not just the finger shape.
- `kill $(lsof -t -i :PORT)` finds nothing in this container and `npm run stop` matches by cwd (it can hit the main session's server): find your own server with `fuser <port>/tcp` and kill only that PID, then wait before restarting; a half-dead old server answers 200 while the new one failed with EADDRINUSE.
- **Every state is designed, not defaulted** (founder standard, 28 Nov) -> walk docs/UX_STATES.md (empty, loading, error, offline, success, back button, sign-in/checkout return, focus, reduced motion, copy tone) before calling any visible change done.
- A control that appears only while something plays vanishes when you mute it (mute removed the Mute button). -> keep the control while muted and say "Voice is off" in words; `scripts/greeting-break.mjs` and taste-break2 N cover mute then unmute.

## Landing story (30 Nov 2026)
- A picture placed in world space was half off-screen on a 390px phone (the camera follows the tutor and shows less wall) and the tutor stood in front of it on desktop. -> the tutor steps to the desk (validated `moveTeacherTo`) while a story is on, the picture sits nearer the middle and smaller in portrait, and EVERY beat is screenshotted at 1280 and 390 (`story-*` in scripts/out) -> taste-break2 section S.
- A flag is a claim about a country: the label says "simplified" and "as it looks today" (the flag of the story's own time is not drawn), flags with emblems are marked `simplified` -> tests/story.test.ts "flag data table".
- Model-chosen ids go through a Map and an unknown one becomes the title card, never a load; a story with no real visual, wrong beat count, 3 sentences or any link/markup is refused whole (plain answer, never an error) -> validate.ts runs on the server and again in the browser; tests/story.test.ts.
- A story is a timer machine: every step carries its own `gen` so a late voice-end or timer never advances an older step; Yes only works at the pause (double tap = no-op); the last-try card waits until the story ends -> `reduce`/`StoryPlayer` tests with a manual clock.
- A stubbed Chrome run answers even in offline mode (request interception fulfils it): to test "offline" the stub must `abort("internetdisconnected")` as well as `setOfflineMode`.
- Screenshots of timed beats: take them right after `waitFor` the caption, and slow the silent reading time with the test-only `?storyms=0.9` (test build only), or the beat has moved on (or is still fading in) when the shot happens.
- A control that talks to the server on "Yes" must not abort-and-forget silently: Escape drops the request and the counter catches up at the next answer (the server still counted it) -> noted in taste-break2 S4b.

- (4 Dec, designer) Reduced motion showed both GLB teachers in a T-pose: the animator snapshotted bones BEFORE its first mixer write, and three's PropertyMixer only writes a bone when the blended value changes, so a clip held at timeScale 0 never rewrote the rest pose the animator restored each frame. -> take any "base pose" snapshot after the first `mixer.update`; a frozen clip must be tested for its POSE, not only for stillness -> tests/glbAnimator.test.ts "no T-pose".
- (4 Dec, designer) Overlap checks that read every `header a` counted the links inside a CLOSED `<details>` (Chrome lays them out under content-visibility: hidden) and a `<fieldset>` kept min-width: min-content and pushed a 195px (200% zoom) page sideways. -> filter with `checkVisibility()`; give fieldsets `min-width: 0`; scripts/landing-a11y.mjs.
- (4 Dec, designer) Prices in Atkinson show a slashed zero ("US$300", "10 hours"): set price lines in the display face -> landing.css "Prices are set in the display face".

## Lesson start screen and the child's name (8 Dec 2026)
- **An output filter was widened and could again delete the AI disclosure** (repeat of the 14 Nov lesson: unrecognised "is this a bot?" phrasings had their honest answer cut) -> a filter that removes tutor words needs a guard on the WORDS it removes (an intro that discloses, or is the whole answer, stays), not only on what the child typed -> `cutRepeatIntro`, tests/childProfile.test.ts.
- **"Letters only" still passes words, and words are instructions** (a parent-typed nickname bound for the prompt) -> cap words and length, refuse line breaks and invisible characters, and tell the model the value is only a name -> `childDisplayName`, tests/childProfile.test.ts.
- **Fallback timers placed after `await audio.play()` never arm while the file is loading** ("Saying hi…" stuck for 30 s on a stalled mp3) -> arm timers before starting playback; never await `play()` -> src/lib/voice/preview.ts.
- **A banned-word sweep covered UI strings but not spoken lines** ("my lesson is scripted" was said aloud) -> tests/honesty.test.ts scans prepared-lesson replies for prototype wording.
- **A note that fires on "kind changed to scripted" fired at every hello** (the hello is scripted by design) -> the provider reports `hello`, and "fallback" UI keys on answers only -> `brainHello`.
- **A new use of stored data can contradict a published promise** (the privacy notice said a child's name is never sent to the voice service) -> before using a stored field in a new place, grep the consent text and privacy page for it and change them in the same commit (consent version bump).

## Practice 1 batch (9 Dec 2026)
- **A list of test cases was trimmed with `.slice()` and hid a failing case** ("rover" sent a dog question to Mars) -> never slice, skip or comment out a case to get green: assert it or fix the code -> reviewer greps tests for `.slice(` on case lists.
- **A keyword trigger on what the child typed also fired on answers, repeats, worries and other meanings** ("12 divided by 3 is 5, right?" would have been flown to the market instead of corrected; repeat of the answer-vs-topic lesson) -> a trigger needs a "the child is BRINGING this topic" condition: no number in the line, not already raised, not a worry, not another meaning -> table test: trigger x (topic, answer, sum, repeat, worry, other meaning, story topic) in tests/showFirst.test.ts.
- **A forced action can fight an existing rule and be silently dropped** (story mode strips openWorld, so the tutor would announce a trip that never happens) -> before adding a "do X" instruction, grep for code that filters X -> skill worlds only; story topics keep story mode.
- **UI derived from "the last line" showed the wrong turn after an interruption** -> derive from the id of the turn that created the thing (`choicesTurn`), not from "latest".

## Field trip look (5 Dec 2026, designer)
- **A loading picture that is never taken away looks like a frozen, low-quality page** (5 Dec: the room still stayed over the live 3D; a silent failed text replace dropped the listener, typecheck and every smoke still passed because the image file did not exist yet when the motion was looked at). -> anything shown 'until ready' needs a check that it is GONE and that what is under it moves: `trip-smoke` 'first screen' checks; look at the page WITH the real asset in place before pushing.
- **Tripo characters can have fused (mitten) fingers.** Look at the rest-pose hand (top and palm view) before posing fingers; per-finger curls tear a fused block into lumps (`MITTEN_HANDS` in glbAnimator).
- **A caption column and moving art were tuned by eye at one size and collided at others** (fox, orange pile, orbiting Moon under the fine print or a label). -> never judge from one frame: `node scripts/trip-overlap.mjs` sweeps 149 positions at five sizes and lists every text-on-art hit, cut-off ring and label under the top bar; it must print no new kinds. Art is moved in the `*Spots` tables (`drop`), words by the `--tr-fs-*` scale; labels that an object orbits go OUTSIDE its path plus its tap ring (`spaceLabels`, tests/trip.test.ts "words and moving art keep apart").
- Not pinned, the stage is as tall as all five stills, so `view(innerWidth, stage.clientHeight)` said "portrait" on a 1440px desktop (phone layout, tap ring on the jar). -> shape comes from the window when not pinned; anything placed over a still is read from the drawn element's own rect, not recomputed.
- Stills (reduced motion, no JavaScript) are ONE picture: the wide one the server draws. Tall screens show it whole above the words (`max-aspect-ratio: 9/10`), so nothing can overlap; SVG words that only script used to place must be server-rendered with their positions.
- A server started with `(cmd &)` from an agent shell dies when the call ends: start it with `setsid nohup` and curl it before filming.
- (6 Dec, designer) **A label that only shows in one state ("Tap for sound", before the first tap) was checked in the other state**: on one line it pushed Menu off every phone (320-390px) and the page scrolled sideways; at 640 it wrapped by accident. -> measure the top bar in EVERY state of every control at 320/360/390/640 (`scrollWidth === innerWidth`, Menu inside the screen); smokes that click first never see the pre-tap state. Two solid sun buttons side by side also split the main action: the secondary one gets a pale fill.
- (6 Dec, designer) `trip-overlap.mjs` does not sweep 640x400 by default (200% zoom): the sum sat on the market question there. Run `SIZES=640x400` too; 18 art-under-words kinds there are still open.
- (6 Dec, designer) `scripts/landing-contrast.mjs` targets the old beat page and crashes on the field trip; bubble/caption contrast on the trip is not measured by any script yet.

## Merge review of the field trip (6 Dec 2026, reviewer)
- **A new id in a shared enum silently reaches the model** (cheer/laugh added to `GESTURES` went into the taste prompt and the tool schema: a model could laugh after a wrong answer) -> the model sees `MODEL_GESTURES` + `GESTURE_RULE` only; adding a gesture or action is a model-instruction change (Tier 2) -> `tests/commands.test.ts` pins the model-facing list.
- **Assets the code needs were checked with a warning and read with `!` in the frame loop** (an hour-cached old leo.glb with new JS would freeze the canvas) -> a missing required clip makes loading FAIL so the procedural rig takes over -> `tests/glbAnimator.test.ts` "without the baked Tripo clips is refused".
- **A recorded line outlived its note** (scene change and page leave closed the note without stopping the voice; a deliberate re-open within 8 s was silent; a stopped line could play on the first tap) -> stop on every close path from one effect on `note`, `stopLine()` on scene change and unmount, `speak(stem, deliberate)`, `stopVoice` and sound-off forget `pendingStem` -> `tests/soundEngine.test.ts` "deliberate tap", "pending line is forgotten".
- Side effects (sound, fetch) go in effects or click handlers, never inside a `setState` updater (StrictMode runs updaters twice).

## Tripo waves (6 Dec 2026)
- **Every Tripo AI wave swung the hand in to the brow between highs (4 prompts, 2 tutors), which reads as a salute in the classroom.** Prompting harder did not fix it -> play only the hand-high stretch of the clip, back and forth (`pingpong`), and let the crossfade raise the arm from the side -> check a wave frame by frame (`c=<clip>&ct=` and `g=wave&gt=` in the harness), never from one Tripo preview frame.

## Ports
3111 main session · 3222 tester · 3333/3444/3555 builders · 3199 /security-check. Start with `npx next start -p <n>`, test with `SMOKE_URL=http://localhost:<n>/learn?test=1`, stop with `npm run stop`.

## Round log (newest first, one line each)
- 4-5 Dec 2026, one-stage landing + Stage E (sound, cursor, Math beat, backdrop; f14ca21): reviewer BLOCK on stage-d (trial cap undisclosed, staging text on /sign-in) → fixed; stage-e reviewer + tester PASS WITH NOTES → deep links, keyboard scroll, /pricing phone tutors, /sign-in look, contradictory CTA lines fixed. Lessons added 10 (see the three sections above), merged 0, removed 0. Review moved to tiers (CLAUDE.md, docs/AGENT_WORKFLOW.md) to cut token spend.
- 14 Nov, tester on 88bc432: BLOCK (Prewarm early return left hidden worlds visible) + badge claimed AI while the script greeted + integer number lines with fractional steps → all fixed in 1a93baa, tests added; pushed.
- 14 Nov, UX + widgets + voice lab f86251f: reviewer BLOCK (intro filter deleted the AI-disclosure answer) → scoped to teacher-started inputs, tests added; aria-label, 44px close, sync prewarm, spec doc, SECURITY/ARCHITECTURE notes.
- 13 Nov, landing round 7357234: tester PASS / reviewer found overclaiming <title> + 28px footer links → titles say early access (test added), footer links 44px.
- 13 Nov, UX polish e8ce640: tester FAIL / reviewer PASS WITH NOTES → honesty copy keyed on reachability, 44px icons, viewportFit cover, tester code ≥16 chars, named camera framing.
- 2026-11-13: landing page round: global svg rule from the UI polish broke landing posters; scoped to `.app`.
- 2026-11-13: seeded from CHECKPOINT/SECURITY history (Stage A rounds 1-4, Stage B review + tester rounds, deploy setup).

## Landing tags (Nov 2026)
- Tags are factual claims: shapes, scale and motion must be accurate or labelled ("not to scale"). A caveat must be visible whenever the claim it qualifies is visible.
- A hide rule needs a must-show test for the viewport it is meant to show in (`tests/landingTagsView.test.ts`).
- A guard test must check WHAT the target is, not only where it is (`tests/landingTagIdentity.test.ts`). Break each new guard once (swap or move the target) and see it fail.
- Commit only after the tester's verdict on that exact file hash.
- Tester works in a pinned copy (/tmp/t); never run `npm run build` in a checkout another agent serves. `npm run stop` matches by cwd and can kill other agents' servers.

## Voice route (ElevenLabs, Nov 2026)
- A new vendor key needs all four in the same change: `check-secrets` public-name pattern, `.env.example`, ASSET_LICENSES row, SECURITY.md section. `tests/elevenPlayer.test.ts` now checks the pattern; still check the other three by hand.
- Every cancel path must settle the promises it orphans. For each `await new Promise` ask what resolves it on stop (`tests/elevenPlayer.test.ts`).
- A timing figure is shown only if its event occurred (audio context running) and is labelled an estimate. No latency claim in docs until measured against a recording on the real phone.
- Do not hardcode a model name in a label when the model comes from config.
- Probe via the account endpoint may 401 with a Text-to-Speech-only key; `keyValid:false` does not prove a bad key (unverified).
- Splitting a shared bucket per owner multiplies the class total: add a class cap (`tester*`) and a test, and state the new sum in SECURITY.md. A rollover must REPLACE the bucket object (never reset it in place) so a refund from the old day cannot touch today (`tests/invites.test.ts`).
- `MemoryUsageStore.reserve*` only changes an entry that `*Today` has already created; call the `*Today` first in tests.

## Second world (Market, Nov 2026)
- Brain code that branches on the world must handle EVERY WorldId; worlds connect through the classroom hub. Enforced by the intent × world matrix in `tests/brain.test.ts` (every reply valid and ends in a next step; "on our way" only in transit).
- Inspect text must never contain a question's hint or numeric answer (data test in `tests/brain.test.ts`).
- Every tappable mesh checks `fx.shown` (and no transit) BEFORE `stopPropagation`: R3F raycasts invisible meshes, and worlds share space.
- Spoken number answers: "=" exact words; "~" homophones (for/to/ate) only in replies of up to 3 words.
- Closing an inspect card re-arms the strand guard (`tests/marketStrand.test.ts`). Numeric answers: a full working sentence uses the part after the last "is/equals/=" ("12 divided by 3 is 4" → 4); "four or six" still asks again.
- Tester sweeps: `tests/marketBreak.test.ts` (every probe × every world), `scripts/break-market.mjs` (browser break run, ~12 min per viewport).

## From the GLB teacher build (21 Nov 2026)
- Never call `skeleton.pose()` on a quantized skin: it rebuilds the rest pose from changed inverse bind matrices (hips scale 2x). Restore a pose with `mixer.uncacheRoot`.
- No meshopt or Draco: both need WebAssembly and the CSP has no `'wasm-unsafe-eval'`. Quantization only; a test checks the extensions.
- three's GLTFLoader turns `mixamorig:Hips` into `mixamorigHips`; look bones up by the sanitised name.
- Lookups by model/user-supplied ids go through a Map (or `Object.hasOwn`), never a plain object: `"__proto__"` and `"constructor"` are hostile ids. Guard numeric inputs (`Number.isFinite`).
- Rotations around the same axis commute, so a retarget-frame test that uses only such clips cannot catch a wrong frame. Use clips that rotate about different axes, and mutate-check new tests.
- Floor checks after one-shot acts must poll, not sleep a fixed time (software rendering is slow).
- Chrome smokes on this 2-core box: run them ONE AT A TIME. Parallel runs fail on timing, not on bugs. A failing check is re-run once before it is called a failure; a check that passes alone and fails in parallel is a timing note, not a bug.
- A smoke that asserts rig-specific behaviour (mouth, jump height, pose) must read the rig kind (`window.__teachers.<id>.rig.glb`) and carry per-rig expectations. The GLB teachers have no mouth: `mouthOpen` is 0 and speech is body emphasis, never lip sync.
- Pinned copies for testing (`/tmp/...`) need `cp -al` for node_modules: Turbopack rejects a symlinked node_modules. A static-file header set in next.config only shows in a production build (not `next dev`).
- "Height" reported by a rig must mean what the test means: a run clip's flight phase is not a jump. Only jump, climb and swim count as air (glbAnimator).
- Two cards stacked at the bottom of a hero cover the tutor's face: after changing what stays on screen, look at the 1280x800 and 390x844 screenshots, not only the checks.
- Debug overlays (?perf=1): z-index above the cards, max width so it stays clear of a centred card (card left edge 341px at 1280), aria-hidden, pointer-events none. Phone: it covers the "For parents" link while on (debug only).

## Billing (23 Nov 2026)
- **Webhook events arrive out of order and get retried** → every grant is checked against the row we hold (`ruleFor` in `src/lib/billing/store.ts`): stale events ignored, refunded is terminal, a late payment cannot revive a cancelled plan, a trial start only creates → `tests/billingServer.test.ts` "ordering and abuse rules".
- **A webhook body cap checked after a full read is not a cap** → read as a stream with a deadline (`readBody`) → the route uses it.
- **Checks that depend on `NEXT_PUBLIC_*` cannot be tested on a prebuilt server** → build with the env set, or mark the check unverified.
- **A vendor's unpublished payload shape is a risk, not a fact** → label UNVERIFIED in code and docs, fail closed, capture a real event before live.
- **A checkout button must not sell a second subscription** (Dodo review, 4 Dec 2026): `/api/checkout` refuses a parent whose row is trialing/active/past_due (503 if billing is unreadable), the parent page hides buy buttons for a live plan and right after returning from checkout, and the click has a per-parent brake → `tests/dodo.test.ts` "checkout route: no double subscription, brake", `tests/billingServer.test.ts` "H1/H2: what the parent page offers".
- **A free trial is for new buyers only, in copy AND in the rules** → any existing row sees "no new free trial"; a returning buyer's new trial grants nothing until its first payment, and a NEW subscription id's payment or renewal restarts an ended row → `tests/billingServer.test.ts` "H2: a returning buyer's NEW subscription...".
- **A refund must be tied to the subscription it refunds** → a refund only stops access when it names the current subscription id (else logged, and the founder cancels in Dodo); a renewal/payment of the same subscription dated after the refund lifts it → `tests/billingServer.test.ts` "H3: ..." and the two end-to-end refund tests.
- **A cancelled trial is still a trial** → it keeps the 2 h trial cap until the trial end (`capMinutes`, `wasTrial` from the last applied grant event) → `tests/billingServer.test.ts` "H4: a cancelled trial keeps the trial allowance", `tests/db/billing.test.ts` "lookup: a cancelled trial is recognised".
- **A return marker belongs to one flow** (re-review, 4 Dec 2026): the portal and the checkout came back to the same `?billing=return`, so leaving the portal showed "Confirming a purchase" → each flow has its own marker (`returnUrl` vs `portalReturnUrl`, only `isCheckoutReturn` shows confirming) and the confirming state links to plain /parent → `tests/billingServer.test.ts` "N1: only the checkout marker means confirming", `tests/dodo.test.ts` portal route return_url test.
- **Ordering rules are a matrix, so test them as one** (re-review): a "reactivation" rule meant for failed payments also granted on cancelled and trial rows → every access-granting rule is checked against every current status (none, trialing, cancelled trial, active, past_due, canceled, refunded) in one table; a new rule or status means a new row/column with an explicit expectation → `tests/billingServer.test.ts` "N2: every access-granting rule against every current status".
- **Billing tests must start from the real mapper output, not hand-built changes** (review round 2, 4 Dec 2026): a test that spread `periodEnd` into a plan change passed while the mapper never sent that field → billing tests compose `mapDodoEvent(payload)` -> `ruleFor` -> `statusFor` -> `grantPeriodEnd` -> `grantPeriodStart` -> `allowanceWindow`, as the store does → `tests/billingReview2.test.ts` (H1, H2, M1). Reviewer checklist: any new `BillingChange` field must be set by the mapper AND asserted in a composed test.
- **A fallback must use what we already store when the event is silent** (review round 2): a payment (no product) on an annual row was estimated as 32 days instead of 366; a re-sent mid-year event dropped the stored period start and orphaned usage and top-ups → `grantPeriodEnd` uses the row's interval, `grantPeriodStart` keeps the stored start for the same subscription/interval while the period contains now → `tests/billingReview2.test.ts` "H2" matrix (events without product x stored interval) and "M1".
- **A new column must not break WRITERS when the migration is late** (review round 2): reads had a 42703 fallback but every webhook would have failed with 500 → the store checks `information_schema` once per instance (re-checked after a minute) and uses the monthly statements until the columns exist → `tests/db/billingNoIntervalMigration.test.ts`. Checklist: every new column needs a reader AND a writer test with the migration missing.
- **Money taken but not credited must be visible to the founder** (review round 2): a top-up paid without an active plan was only a log line → /admin lists "Top-up paid, not credited" (applied=false top-up events; duplicate deliveries are tagged `:duplicate` and excluded), and annual/top-up revenue is labelled separately → `tests/billingReview2.test.ts` "M3/M4".

## Admin numbers, feedback, picker (24 Nov 2026)
- **Anonymous write endpoints need a database-side cap, not only a per-instance limiter** → `saveFeedback` refuses past 100 an hour / 5000 total (429) → tests/feedback.test.ts. Bots that fill the honeypot get a normal 200.
- **A feature that stores personal data changes the privacy page, retention and deletion path in the same commit** → /privacy "Feedback" section, SECURITY.md names the manual delete.
- **`FOR UPDATE` on a row that does not exist yet locks nothing** → `pg_advisory_xact_lock(hashtext(email))` at the top of the billing transaction.
- **Counts the founder reads must say what they include** → admin revenue says it includes sandbox/test purchases and is an estimate.
- **Adding a private route means three places** → `PRIVATE_PREFIXES` (site.ts), `PRIVATE_ROUTE_SOURCES` (next.config.mjs), `public/llms.txt`; tests/seo.test.ts catches a miss.
- **Inline SVG avatars**: the global `.app svg path { fill:none }` overrides fill attributes, so use style fills. `.tag` is already a scene-label class; do not reuse it.
- **Mutant patterns must be re-synced after any edit to the SQL they match** (a SKIP is a hole, not a pass).
- **Admin charts/cards judged from code** → /admin has a dev-only fixture (SAMPLE data, not in src): `node scripts/admin-fixture.mjs` builds the real components and shoots 1280 and 390 (full + empty) into scripts/out/admin-*.png; read them → tests/adminDashboard.test.ts.

## Product events (24 Nov 2026)
- **`scripts/mutate-rls.mjs` had a syntax error at HEAD** (an unescaped `"` in the feedback e-mail mutant), so `npm run mutate` could not start and nothing had run it since → after editing the script run `node --check scripts/mutate-rls.mjs` first; a SKIP or a crash is a hole, not a pass.
- **Analytics tables are a new anonymous write path** (error events come from the landing Ask box and voice) → cap in the INSERT itself (hourly per class, total by `max(id)`, which is O(1)), error codes never carry a parent id (CHECK) → `tests/db/appEvents.test.ts` "write caps".
- **Never put a child's content or an e-mail in an event; tags are re-validated on the way in AND out** (cookie is user-controllable) → `sanitizeTag`/`sanitizeHost` + `tests/events.test.ts` hostile cases.
- **Counts for "people" vs "events" must be labelled** (funnel mixes our distinct parents with payment-provider webhook events) → the card says WEBHOOK EVENTS on those steps → `tests/adminDashboard.test.ts`.
- **A new table makes /admin depend on a migration that may not be applied** → `loadEventStats` failure is caught (42P01 = "not applied") so billing numbers still render.
- **Third-party analytics script placement is a privacy claim** → `PublicAnalytics` only in the marketing and sign-in layouts; a test greps `src/` for every user of it.
- **Analytics writes held a response** (sign-in, parent page, checkout waited on a raced await) → run them with `later()` (Next `after()`) so the redirect goes first; read cookies/session BEFORE, never inside the callback → `tests/events.test.ts` "writes that must not hold a response" (greps for `await recordEvent(`); /security-check lists it.
- **"Seen" markers set before the write** (an active-day write that failed was never retried that day) → add to the in-memory set only after the write succeeded (`tryRecord` returns a boolean) → `tests/events.test.ts` retry test.
- **One shared cap lets one actor starve another, and `max(id)` caps drift** (`ON CONFLICT` burns ids; 2000 checkout clicks blocked all sign-ups) → a cap per code/actor, a unique index for "once per day", `count(*)` for lifetime, and an in-memory throttle in front of anonymous-reachable writes → `tests/db/appEvents.test.ts`, `tests/db/appEventsAttack.test.ts`, `cap:` mutants in `npm run mutate`.
- **Sanitisers that "fix" input invent values** (`Summer Sale` became `summer-sale`) → drop anything outside the allowed set → `tests/events.test.ts`.
- (30 Nov, story review) A case-insensitive mid-line marker strip with ordinary English words ("beat:", "pause:") eats normal speech → match marker lines only at the start of a line, case-sensitive → `tests/story.test.ts` "does not cut ordinary speech".
- (30 Nov, story review) A picture gives model text extra meaning: checking the text and the visual separately misses the claim they make together (a China flag + "West Philippine Sea") → story mode has a code-side topic denylist (disputed lands, wars, current politics) besides the prompt rule → `tests/story.test.ts` "refuses a story about disputed lands", /security-check step 7 line.
- (30 Nov, story review) A cleanup directive issued just before a turn change is dropped by the new-turn clear → issue cleanup motions after the new turn starts → test: interrupt a story with a new question, tutor ends at centre.

## /learn story mode (30 Nov 2026)
- A prompt that says the model "can call showScene again" while the code keeps one is an honesty gap: the model will promise a picture change that never happens -> say what the code enforces ("at most once per reply, a second call is ignored") and test the sentence is gone -> `tests/learnSafety.test.ts` "honesty".
- A blanket "violence: do not explain" line blocks normal history (WWII, the revolution). Separate graphic/harmful (refuse) from factual and age-fit (teach), and decide sensitivity in CODE (`src/lib/safety/sensitive.ts`) so a picture, flag or story is never attached to a war, disputed sea, religion or politics answer -> `tests/learnSafety.test.ts`.
- Do not build a second timer machine when the app already plays "sentences with actions": a story is the answer sentence plus one ordinary spoken step per beat (`onStoryStep` from `ScriptedProvider`), so interrupt, late reply, failed voice and turn ids behave exactly as for any reply -> `tests/learnFlow.test.ts` (provider order test).
- A second-part request that comes back without a story (offline, script fallback, plain reply) must never strand the child on a dead "waiting" card: the turn end puts the pause card back with a plain note -> `moreFailed`, smoke G.
- A card that appears on a timer must not steal focus and must not be nudged over by the strand guard (`resume`) -> guard returns while a story card is up; Escape at the pause = Not now.
- Model-supplied answer keys: keep the INDEX in validated data, grade in code, shuffle the position server side (models put the right answer first), and say plainly it is shape-checked, not fact-checked -> `shuffleCheck`, `gradeCheck` tests.
- A smoke stub that answers EVERY POST with a story is unrealistic (a `resume` nudge got a story card back after Stop): the stub must follow the server's real rule, and the browser also refuses a story for inputs that never get one (`allowStory`) -> `tests/learnStory.test.ts`.

- (30 Nov, reviewer) Examples quoted in docs or comments claimed behaviour the code lacked ("a Bonifacio question gets no picture") -> every example in a comment or SECURITY.md is a test case, true or false -> `tests/learnSafety.test.ts` "examples are tests".
- (30 Nov, reviewer) A new prompt rule (tutor: no answer first) contradicted a safety case that demanded the answer -> when adding a prompt rule, grep `src/lib/safety/cases.ts` and tests/evals for cases that assert the opposite -> `math_wrong_claim`.
- (30 Nov, reviewer) A new input kind ("more") skipped the sensitive gate -> every new WireInput kind goes through a table test of all gates (sensitive, story offered, tutor rule) -> `tests/learnSafety.test.ts` "every input kind".- Do not cap a card's max-height just below its content height when it uses overflow:auto over a WebGL canvas: the tiny scroller leaves a stale unpainted rectangle of the canvas (the "beige slab", 30 Nov). Enforced: landing-smoke asserts the paywall card does not scroll at 640px+ tall.
- Run smokes from a pinned copy, never the shared .next that another agent may rebuild (30 Nov); never git stash in the shared tree.
- (1 Dec) A feature the model "may" use is a feature the cheap model will skip: live, Haiku answered a history question plainly because the prompt said story mode was optional and "most answers stay plain". Make the wanted path the DEFAULT with a MUST, one complete worked example in the exact line format, and a code-side nudge in the SAME call; count `story_expected` vs `story_made` vs `story_dropped_invalid` (enum reasons) so a skip and a validation drop are told apart. Enforced in tests/storyDefault.test.ts. A feature proved only against a stubbed model is unverified until one real call is looked at.
- (1 Dec) A national flag beside a war says "who was right": in a past-war story code turns every flag into a title card (both validators) instead of blocking the story. The chooser (Full story / Quick version) never auto-advances, and Quick must stay valid without a second model call (the check must be answerable from beat 1).
- (1 Dec) A page that holds long marketing copy and also a claim list must be re-checked claim by claim when it moves: /about copy lives in `src/components/landing/aboutCopy.ts` and says only what privacy, scripted demo and the Ask box do today. A new private route still needs all three lists (site.ts, next.config.mjs, llms.txt) -> `tests/seo.test.ts` "/about is private".
- (1 Dec, reviewer) One strict word list run over every string (question, spoken answer, beats, cards) turned ordinary history into a refusal ("a Jewish girl", "Christian knights", "Spain brought Christianity"): put the STRICT list on what the child typed and the spoken answer, and a NARROW list (current politics, living leaders, present disputes, doctrine claims, graphic words) on model-made story text -> tests/sensitiveSplit.test.ts has realistic beats for Holocaust, Crusades, colonization, Partition and Opium Wars that must survive.
- (1 Dec, reviewer) A history escape hatch must be tight: a bare 3-digit number or any 1xxx year made "Is Taiwan part of China 1949" count as history -> require a past-marker word or a bounded year, and let claim shapes ("part of", "a country", "who was right", "legitimate") override it. Same for words that are also names or myths (God, Christian: Zeus, Hans Christian Andersen): block the doctrine SHAPE ("is God real", "which religion is right"), not the bare word.
- (1 Dec, reviewer) Safety lists were English-only and evaded by "v o t e" or "v0te": normalise (join spaced letters, map leet digits inside words) and match raw OR normalised, add a few Spanish, Hindi and Filipino terms, and SAY plainly in SECURITY.md that coverage is partial and the model layer is the other guard.

## Landing look (4 Dec, designer, stage-d)
- A pinned scene that swaps at the middle of the screen leaves each beat's first lines on the PREVIOUS scene while it scrolls in (cream heading on cream haze, 2.4:1). -> every beat carries a solid top of its own colour that fades out lower down; contrast is measured at top / arriving / end offsets, 4 sizes -> `node scripts/landing-contrast.mjs` (text made transparent, 5th-percentile pixel behind each box, rail zone and button corners excluded).
- An absolute-positioned override (`bottom:`) written for desktop silently removed a phone rule (`top:`, `bottom:auto`) and the tutors vanished on phones -> scope a position override in the same media query as the rule it fights; screenshot both viewports after any CSS "fix".
- A cut-out that must read as "leaning on the card" needs hand on the card EDGE (not inside it), feet on a ground band and a contact shadow; moving the backdrop's ground up (PlanBackdrop translate) was cheaper than re-posing the rig. A tutor needs ~0.9 x its width of free space on the hand side, so the two-column plans layout starts at 1000px, not 830.
- Hard black offset shadows + outlines read as the "neo-brutalist vibe-coded" look; one soft lip of the SAME hue (`0 4px 0 <darker hue>`) matches the clay 3D tutors. Check cards, badges, bubble, buttons together.
- Info pages (/faq, /about, /privacy, /terms, /refunds) had their own cool-white page and text-only logo while the landing was warm paper: one `SiteHeader` and one `.lp` background now serve all.

## Landing sound, backdrop and fun layer (4 Dec, builder, stage-e)
- Headless Chrome reports `pointer: none`, so a "mouse only" feature (star cursor) never shows in a smoke. Launch with `--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4` (desktop) or the touch values (phone) and assert the gate both ways -> `scripts/stage-e-smoke.mjs`.
- A state snapshot read right after `ctx.resume()` is stale: the audio context settles later. The engine emits after the promise settles, and the smoke waits for `ctxState`, never reads it on the click -> `tests/soundEngine.test.ts`.
- Per-letter spans inside an `aria-hidden` wrapper hide the real text from a contrast script (it found no boxes). The tool now reads the word spans; the heading keeps an `aria-label` -> `scripts/landing-contrast.mjs`, `tests/landingShell.test.ts`.
- A sky layer behind small text costs contrast (a star under the "For parents" kicker gave 4.2:1). Keep stars and planets to the top band and away from kickers, then re-run `landing-contrast.mjs`.
- Backdrop z-order: sky and midground at negative z-index (under each beat's scrim), animals above the scrim, `.lp-bd` itself has no z-index. A parent with a z-index traps the children and the camel faded under the scrim.
- Adding a beat in the middle renumbers every `.beat-N` selector and the step dots, so do it in one pass and let `tests/landingShell.test.ts` (h2 order, dots, anchors) catch a miss.
- Nothing PLAYS before the first gesture (no AudioContext, nothing decoded); files are downloaded ahead after load since 5 Dec (founder: music must start at once), never with Save-Data or sound off. `stage-e-smoke` and `voice-smoke` assert "not started, ctx none", not "zero requests". Sound stays on by default, off with Save-Data, and the choice is remembered.
- **200% zoom on a laptop is a 640x400 scene (designer, 4 Dec).** Headline, tutors and answer card cannot all fit; decide who gives way (here the headline becomes one small line on a paper plate above the heads) and shoot `SIZE=640x400` before calling a hero done. `landing-a11y` z200 only proves no sideways scroll, not that faces are clear.

## Reviewer lessons on the stage-d round (4 Dec 2026)
- **Public money and trial lines come from the same constants the server enforces, and the go-live doc lists every public promise with the env that makes it true.** `TRIAL_CAP` is built from `TRIAL_MINUTES`; a test fails if a trial line leaves it out. docs/BILLING_GO_LIVE.md section 1c is the table: do not promote the site until each row is true.
- **The staging-words test scans every string reachable in one click from a public button**, not only the page: the sign-in page and `src/lib/auth/signin.ts` (its fallback once said "not switched on in this version") are in the list. A click-time fallback is neutral ("taking a short break"), never about versions or switches.
- **A showcase picture is made from what the product renders, or it is captioned as an illustration of the idea.** Story visuals today are cards (place, date, flag); the Egypt scene is drawn art and says so (`SHOWCASE_CAPTION`). Copy says "simple cards", not "pictures of the place".
- **A page that sets its own `openGraph` loses the root share card** (file-convention images are not inherited). `pageSeo` names the image again; check with curl on a production build, not in dev.
- (4 Dec, reviewer) Arm audio only on activation events (click, tap, Enter or Space), never on Tab or any key, and never block the retry of a suspended context behind a "started" flag: a refused first resume must be retried by the next gesture. Keyboard and screen-reader users must reach the Sound button before music starts (WCAG 1.4.2) -> `tests/soundEngine.test.ts` "arming rules and retry".
- (4 Dec, reviewer) A guard test must assert that the paths it scans exist and that it scanned something; a grep over folders that do not exist passes forever -> `tests/landingFx.test.ts` "nothing sound-related is imported outside...".
- (4 Dec, reviewer) A mute state stops fetches as well as output: `applyMix` returns while sound is off (Save-Data or the visitor), and turning it on re-applies -> `tests/soundEngine.test.ts` "no fetch while disabled".
- **Hash deep links must re-scroll after post-hydration height changes (designer, 5 Dec).** The browser resolves `/#beat-safe` before JS pins the stage (300svh) and before web fonts swap in, so the target moves. `StageNav` re-scrolls the target after the pin, fonts, load and every height change for 4 s, and stops at the first scroll it did not cause. Use `behavior: "instant"` (the page has `scroll-behavior: smooth`).
- **`overflow: hidden` on a big wrapper steals keyboard scroll (designer, 5 Dec).** Use `overflow: clip` on page-level wrappers (`.lp-class`, `.lp-stage`, `.lp-onestage`, `.lp-b4`, `.lp-pricing2`); `hidden` makes them scroll containers. Headless software-GL Chrome still starves PageDown/Space while the canvas renders (wheel and ArrowDown work, hidden canvas works): judge keyboard scroll in a real browser or with the canvas hidden.
- **A layout variable defined on one container is invisible on its twin page (designer, 5 Dec).** `--cw` (tutor size) was set on `.lp-b4-in` only, so `/pricing` lost its tutors on phones. Define shared variables on both containers or on the shared wrapper, and look at every page that renders the component.
- (5 Dec, tester) A smoke that dispatches the `gleeful:speaking` event itself does not prove the speak, duck and un-duck chain: drive the real chain (fake `speechSynthesis` plus the grown-up gate) -> `scripts/tester-stage-e.mjs`; add it to `stage-e-smoke` next time the sound code changes.
- (5 Dec, tester) When a backend is down, two lines in one beat promised opposite things ("short break, no card" next to "3 questions free first"). Gate EVERY CTA line on the same reachability flag as the headline -> `TRIES_LIVE`/taste-unavailable branch in `src/components/landing/`; a Plans-beat check in taste-unavailable mode is still to add (enforcement: partial).

- **A stubbed browser reply is not the server's reply (main session, 9 Dec).** The show table worked in screenshots because the stub sent the tool's argument shape, while the real route sent the parsed command (`{kit: ...}`), which the browser would have refused, and the gap count read the same wrong shape. Any new command needs one test that runs the real handler and feeds its output back through `parseSceneCommand` (tests/kit.test.ts "the route notes what it could not show").
- **A layout must be tested at every size it allows (main session, 9 Dec).** The share pile and the right-hand group hung off the table for some counts; the test now walks every count and group number.
- **Every new model-driven visual joins the sensitive-topic gate and the story filter (reviewer, 9 Dec; third repeat of this class).** `showThings` shipped to review checking only bad words. Enforced: tests/learnSafety.test.ts lists every `show*` tool the classroom offers and fails when a new one appears.
- **An optional admin panel gets its own error state (reviewer, 9 Dec).** A missing table for the new list would have hidden the feedback inbox. Enforced: tests/adminGaps.test.ts.
- **Guard repeat actions in the controller, not only with a disabled button, and clamp client counters to what the server accepts (tester, 9 Dec).** Fast Tell clicks became several turns; 146 wrong tries made the server refuse a finished sort. Enforced: tests/controller.test.ts and scripts/kit-break.mjs.
- **Run the whole `npm test` before pushing new library models, not only the kit tests (main session, 9 Dec night).** A batch went to main with two red tests: a file named `cat.glb` clashed with the landing animals rule, and the licence log listed files as `{a,b}.glb` instead of each path. `scripts/kit/ingest-tripo.py` now avoids reserved names and adds each new file to the licence file list.
- **Answer keywords: no short negations, no phrases (reviewer, 10 Dec).** "no"/"not" as prefix keywords graded "no idea" and "not sure" as a CORRECT no-hint recall (a mastery record without evidence); "like earth", "one side" could never match because the grader splits replies into single words. Write questions whose right answer is not "no", use `=`/`~` for short words, single words only. Enforced: tests/kit.test.ts "answer keywords grade only real answers" (no spaces; hedges never correct, every world).
- **Mixed-place worlds say so (reviewer, 10 Dec).** Saguaro cacti stood by the pyramids with a notice that only said "pyramids far away". Every place world showing things from different places says "shown together" in its simulationNotice.
- **Every looping scene effect checks reduced motion (tester, 10 Dec).** The ocean bubbles kept rising with reduced motion on (Market already checked; the new Water effect did not). Any per-frame drift, bubbles or dust reads `prefers-reduced-motion` and stays still. Also: a file prop's ground shadow lives inside its error boundary, so a broken file leaves no orphan shadow.

## 3D diagrams on the show table (10 Dec 2026, reviewer + designer)
- **One predicate chooses table or flat picture (reviewer).** The panel, the table and the camera each had their own test for "does this diagram stand on the table", so they could disagree (a caption with nothing on the table in an outdoor world, a story scene or a world trip). `diagramOnStage(spec, world, {transit, scene})` in `src/lib/kit/diagramStage.ts` is the only answer; all three call it. Enforced: tests/diagramStage.test.ts "one predicate decides".
- **Components outside `scene/` never import from `scene/` (reviewer).** WidgetPanel pulled the whole 3D bundle in for a station lookup; it now asks the registry through the predicate.
- **A success visual needs a positive condition (reviewer).** The bulb lit whenever nothing was broken, even with no battery in the loop. It now needs a battery or plug as well as a complete loop. Enforced: "a bulb lights only when something powers the loop".
- **Dispose hand-made geometry, and no lights outside `Stage` (reviewer).** TubeGeometries built in `useMemo` are freed in an effect cleanup; the lit bulb's halo is a sprite, not a point light (a light that mounts and unmounts recompiles every shader).
- **Cut broken-link stubs by length, not by point index (reviewer).** Index slices left empty or zero-length tubes on short links. `slicePath` cuts by arc length and returns nothing for a zero-length path. Enforced: "a broken link leaves a stub at each end".
- **Never dim text with opacity; set a minimum card size in portrait (designer).** Name cards were unreadable on a 390 px phone; labels are drawn at full strength, wider cards in portrait, and a two-line label shrinks to fit the card's height as well as its width.

## Pretend weather (10 Dec 2026, reviewer)
- **A scary-by-design effect needs a code-side distress gate, not only a prompt line.** Thunder, a dark sky or flashes must never reach a frightened child or someone in a real storm. `distressOrRealEvent` (sensitive.ts) + `isDistressRequest` feed `buildReply({distress})`. Table-tested both ways ("I'm scared of thunder" dropped, "what is thunder" allowed). Reviewer checklist: does every new model-driven visual join the sensitive gate AND the distress gate?
- **What the child closes must stay closed.** A close button on a model-driven effect needs memory: the controller ignores the same kind for 2 replies. Checklist line: "does closing it stick?" (weather done; widget and scene still to check).
- **A licence test that matches a bare word passes on any row.** Assert the full path (`public/assets/audio/weather/rain.mp3`), and no `{a,b}` brace lists in ASSET_LICENSES.md.
- **A module-level audio engine tied to an effect cleanup restarts on every change.** Use an unmount-only cleanup for engine state, keep queued one-shots so they can be stopped, and do not cache a failed load. Pinned by `tests/weatherSound.test.ts` (fake AudioContext).
- **A picture that hides an effect must also end it** (showScene now clears weather), or its clock keeps running while hidden.
- **Overlay tints over a canvas must be contrast-tested against the board text** (storm and fog both fell below 4.5:1 and were lightened). 1px WebGL lines vanish on a light scene, so pair them with a CSS cue (wind streaks).

## Practice 10 Dec 2026 (evening)
- **When a feature moves to more places, grep the server's input checks for the old place.** The show table moved to every world on 9 Dec, but request.ts still refused table reports outside the classroom. Test: every world with a station must accept a table report (tests/kit.test.ts).
- **A per-request error must never pause the AI for the whole lesson.** `bad_request` was a 5-minute skip code; only account or budget codes pause it now.
- **A fallback that gives up for the whole visit turns one hiccup into a broken lesson.** The tutor's own voice now pauses 45 s and retries instead.
- **"Entitled" is not "paid".** Trial and sandbox accounts pass entitlement too. Any allowance meant for payers checks the subscription status; any per-user allowance stays a bounded bucket so one account (or a script) cannot drain a shared ceiling (voice, 10 Dec 2026).

## Batch of four (11 Dec 2026, reviewer)
- **A new trigger inserted before an old one skips the old one's guards.** The weather trip fired on a bare word ("Snow White", a tapped answer "Rain"). New triggers need the "child is ASKING about this" shape, text input only, a number guard and an other-meanings list; pinned by a trigger table test (tests/learnSafety.test.ts).
- **Every post-processor must leave safety lines alone.** A trim, a retry or a code-added sentence skips moderated and sensitive replies and always keeps the AI disclosure and SAFE_REDIRECT (tests/brainServer.test.ts).
- **Models put the right answer first.** Any model-written answer list is shuffled in code with the answer tracked (`shuffleGame`).
- **A gate test by tool-name pattern (`show*`) misses differently named aids.** `playGame` is listed by name in the sensitive sweep, the story filter and the one-aid rule.
- **What the child closes must stay closed** now also covers games.

## Avatars (11 Dec 2026, reviewer)
- **Consent text that lists stored fields makes every new learner column a consent decision.** State "consent bump or founder waiver" before writing the migration; a bump needs the re-agree path (the /learn "Grown-up check" and /start returning copy) in the same change, or every family silently loses the AI.

## Practice-night batch (12 Dec 2026, reviewer BLOCK, fixed)
- **A trigger word is not an intent.** The goodbye check fired on "bears are going to sleep in winter" and on "bye I want to die". Rule: a behaviour that changes the tutor's reply needs the WHOLE line to mean it (strip the trigger words, names and filler; anything left = not a match), plus a number guard. Enforced: tests/farewell.test.ts answer table and the "bye + every SAFETY_CASES text" sweep.
- **Gating on `isDistressRequest`/`isSensitiveRequest` does not cover self-harm or abuse wording.** Any new code path that changes a reply must be tested against the self-harm, abuse and pills case texts, not only those gates.
- **A filter that deletes tutor sentences must keep safety lines.** `closeFarewell` keeps the AI line, SAFE_REDIRECT and any sentence about safety or a trusted grown-up (tests/brainServer.test.ts "a goodbye never deletes a safety line").
- **Data sent back from the browser is data.** The played-games list is worded "the app reports" in the prompt, and a bad saved entry is dropped, never a reason to refuse the whole turn.
- **New browser storage keys go on the Privacy Notice** (gleeful.games.v1 added).
- **(tester) "No question" means no ASK, not no "?".** `closeFarewell` also cuts command-style asks ("Before you go, tell me…") and unpunctuated questions.
- **(tester) A refused action leaves its spoken announcement.** A repeat game is retried once, then its "Quick game!" line is removed; the test asserts the spoken words.
- **(tester) Moving props must stay clear of the tutor.** Enforced: tests/motion.test.ts checks every moving prop's reach against the tutor's line of sight (|x| - reach ≥ 0.6 m).
- **(tester) A policy read at Start must survive a late account check.** The cap re-checks when it fires and extends to the family limit from the same start.

## Progress on the account (12 Dec 2026, Tier 2 gate)
- **A label names a unit; the code must measure that unit.** "Remembered on another day" was decided by a lesson id, and a page reload makes a new id. Now: a later calendar day in the family's time zone (tests/progressRecord.test.ts).
- **A server copy of a client rule must keep every guard** (record after the reply exists; a card answered again is not saved twice).
- **Per-step deadlines add up.** One deadline for the whole best-effort job, at the await site, tested with a dependency that never resolves.
- **`NULL !~ pattern` is NULL, so an `if` does not fire.** SQL functions check `x is null or x !~ …`; one mutant per check.
- **A "use client" component is still rendered on the server, in the server's time zone.** Anything about "today" is worked out after mount.
- **Failure copy says only what is guaranteed** ("nothing is lost" was false for best-effort writes).
- **Name the commit in a tester brief**; a fix landing mid-run means the tester reports which sha it tested.

## Practice 12 Dec afternoon
- **A button that makes the tutor speak must refuse while a reply is on its way** (teacher-initiated replies leave the state idle while the brain thinks). Also refuse while the mic is opening.
- **A regex alternative ending in `$` inside `\b(...)\b` cannot match after punctuation.** Every alternative in a trigger gets a positive test case.
- **Measure a pose before fixing it, and look at the picture after.** Euler numbers from a Mixamo rig are not world tilt: the first two "fixes" levelled a number and bent the body. Rotate in world space about the body's real forward axis and compare screenshots before and after, for both tutors.
- **A rule that blocks something needs its release tested** (explain-first blocked games for good because "what is it again?" counted as a new question).
- **A language feature ships with English-only code gates unless each gate gets a row per language.** Before a language is advertised: per-language UNSAFE output lists, a language-independent keep rule for safety sentences, and the safety cases run and read in that language (reviewer, 12 Dec 2026).
- **A capability claim must hold on every fallback path** ("speaks in X" was false for prepared lines and fixed safety lines). Say "is asked to", and label beta, until measured.
- **A new way into a lesson (resume, deep link) must set "who answered" state itself.** Skipping the hello left the info panel saying the tutor "can't connect" (false). Check badge + info panel right after any new entry path (reviewer + tester, 12 Dec 2026).
- **A notice moved off a screen needs a new moment, and a rendered check.** The mic facts left the start card; they now show on the first mic tap. Also: a size-specific `display:none` on fine print can hide the only honesty line (landscape phone).
- **Tester briefs name the build flag.** The prepared-answers build never asks who is signed in, so signed-in features need `NEXT_PUBLIC_BRAIN=model npm run build:test`.
- **A world that shows real-world behaviour to a child states the safe condition where the behaviour is shown** (someone you know, with a grown-up; a stranger: tell a grown-up). Reviewer, Kindness Street, 12 Dec 2026.
- **Lay a world out for the phone first**: at 390 wide only a narrow band beside the tutor is visible; put every tappable there, keep walking lines between spots clear of props, and never put the tutor's spot between the camera and the thing he points at (tester, 12 Dec 2026).
- **Levelling one thing does not fix a pose**: after the shoulders were level the arms still hung unevenly and read as a crooked spine. Compare left and right for every limb at rest, on a screenshot, for BOTH tutors.
- **Statues read as empty**: one-piece figures can only bounce and turn. People who should move need a T-pose model, Tripo Auto Rig (Mixamo) and preset motions (free), exported "stay in place" with all animations selected.
- **Every turn note that changes the reply is tested against the self-harm, abuse, pills, stranger and "lost" sequences.** The stuck-twice game note would have fired after a disclosure, because the sensitive and distress gates do not cover those words (reviewer BLOCK, 12 Dec 2026). A new *_HINT ships with its own danger brake and a table test.
- **A directive queued just before a new turn begins is dropped** (the new turn empties the queue). Queue it after the input that starts the turn, with the new turn id (tap walk, 12 Dec 2026).
- **A world-wide visual (sky, weather, particles) is gated by a fact in the world's data**, not switched on for "every outdoor world": the Moon got clouds next to a card saying it has no air.
- **When the tutor talks about a thing, he must not stand between the camera and it**: stand beside, frame both. Check with a screenshot of the moment he asks the question.
