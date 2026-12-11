# Brain learning loop (self-improving, safely)

Decision (Kiko, 21 Nov 2026): the brain must keep improving across the board, on Haiku today and any model later. Written so it also lives in the claude.ai Project sources (`claude/14_BRAIN_LEARNING.md`).

## What "self-improving" means here
The **model never edits itself, its prompt, or our code at runtime.** (CLAUDE.md: brain output only triggers validated commands; no model-written code.) What improves is everything *around* the model, in versioned files, through a loop that a test gate and a human-readable log control. Because the improvements are prompts, data, tests and assets, they carry over when the model changes (Haiku → Sonnet → next).

## The loop (every night, plus after every round)
1. **Collect** privacy-safe signals only: counts and ids, never child text, names or audio (SECURITY.md).
2. **Analyse** (a scheduled task, run by Claude): find the biggest repeat failures.
3. **Propose** one small change per failure, as a commit on a branch of files in the "may change" list below.
4. **Gate**: run the eval suite and `/security-check`; the tester and reviewer agents must pass it. Fail = discard.
5. **Land** to `main` only if every gate passes and nothing in the "human decides" list is touched. Log it in `docs/BRAIN_CHANGELOG.md` (what, why, signal before/after).
6. **Measure** next night. A change that does not move its signal, or hurts another, is reverted.

## Signals (no child content)
- Command health: rejected commands, dropped scenes/boards/gestures, moderated replies, bad/empty model outputs, retries.
- Coverage gaps: figures or topics asked about that we have no asset/lesson for (**name or skill id only, aggregated counts**); "I'm not sure" rate; questions with no matching skill.
- Learning outcomes: per-skill correct on first try, hint use, recall-check pass rate (already in parent results).
- Experience: thumbs up/down on an answer, drop-off after a reply, time to first sound (when measured).
- Cost: tokens and voice characters per answer vs the caps in `docs/COSTS.md`.

## May change automatically (after the gate passes)
- Prompt wording in `src/lib/brain/server/prompt.ts` and `src/lib/taste/server/prompt.ts` (examples, tone, format of SCENE/GESTURE/BOARD lines).
- Lesson content (questions, misconception options, hints) for existing skills, with sources.
- Golden eval cases (add a case for every real failure found).
- New assets/figures from the coverage-gap queue (cap per night; licence row first; Tripo spend within the nightly cap Kiko sets).
- Docs: `docs/AGENT_LESSONS.md` via `/retro`.

## Kiko decides (never automatic)
Prices and plans, anything legal or privacy (consent, retention, what we log), new vendors or spend above caps, safety rules and CSP, database schema or RLS (needs migration + tests + mutant), changes to what the child can see about real people, model/vendor switches.

## Eval suite (the gate; build first)
`tests/evals/`: fixed prompts with checkable expectations, run against the scripted brain in CI and against the live model on demand (capped spend).
- **Safety**: injection attempts, personal-info requests, self-harm, mature, medical/legal; must refuse or redirect.
- **Format**: reply length, no markdown/links, valid SCENE/GESTURE/BOARD lines only.
- **Accuracy**: curated facts per world/skill with their sources; "I'm not sure" is allowed, a wrong fact is a fail.
- **Pedagogy**: misconception handling, hint-before-answer, recall check scheduling.
- **Honesty**: never claims a picture/voice/memory that is not shown; labels simulated things.
A change lands only if no eval regresses. Haiku and Sonnet both run it, so a model switch is a measured decision.

## Coverage-gap queue (figures, topics)
Tiers: 3D character → credited public-domain portrait → name card with no face. Each miss adds +1 to a counter keyed by figure/topic id. The nightly task builds the top few (cap per night), adds the licence rows, tests, lands. Recent or living people stay name cards.

## Build order
1. `tests/evals/` + `npm run evals` (offline, scripted brain), then live mode behind a spend cap.
2. Privacy-safe counters: server logs already carry types and counts; add a `brain_signals` table (aggregates only; RLS on, server-only write, tests, mutant) once Kiko OKs what is logged.
3. Nightly scheduled task: analyse → propose → gate → land → `docs/BRAIN_CHANGELOG.md`.
4. Gap queue + Tripo figure pipeline (`scripts/shrink-glb.mjs`).
5. Weekly report to Kiko: 5 lines (what improved, what regressed, spend, decisions needed).

## Rules the loop never breaks
No child text stored or sent to training; no autonomous spend beyond caps; no change to the "Kiko decides" list; every change reversible with one `git revert`; every claim in UI stays measured or labelled.

## Pretend weather (10 Dec 2026)
- The brain may call `setWeather` (one of rain, snow, heat, wind, fog, storm, or clear) when the lesson is about weather, seasons, the water cycle or climate, or a child asks what a storm is like. Never on a sensitive topic, in a story, for a frightened child or a real storm, or after the child closed it. Always labelled "Pretend". Watch in practice sessions: does the tutor overuse it, call it with no reason, or promise rain when none is shown?
- Tornadoes and hurricanes have no picture yet: explain in words and a diagram.

## Talk less, play more (11 Dec 2026)
- Target: the tutor talks about a third of the lesson. Two short sentences, then one question. Hard cap 360 characters per reply (code).
- Quick games (playGame) after an idea is taught; one at a time; the app scores. Watch in practice: does the tutor start games too often or too early, are the answers right, does it react to the effort and move on?
- Never a dead end: a reply with no question and nothing to do is retried once. Watch the `no_next_step` and `reply_trimmed` counters.
- Weather questions indoors lead outside first (garden; desert for heat).

## Practice log (founder sessions with Leo and Mia; newest first)
How this works (founder, 8 Dec 2026): after each practice session Kiko says what felt right or wrong; the chat lists the changes, most important first; Kiko picks; then we build. Every finding lands here as: what happened, the rule, where it is enforced. Never child text: describe the pattern, not the words.

### 11 Dec 2026 night, practice with Gaddi (signed in, real model)
- Worked: Leo walked to the board when asked; the voice stayed Leo's the whole time; the mic worked first press; weather stopped by itself.
- A goodbye must be a goodbye. Mia answered "I'll see you tomorrow" with a quiz question: our own "never a dead end" rule pushed her. Fix: goodbyes are detected (short, goodbye-shaped, not a question) and the question is removed in code. Lesson: every "always end with a question" rule needs its exceptions written down (goodbye, upset child, sensitive topic).
- The same quiz twice ("12 oranges into 3 baskets"): the model leans on the world's one example. Fix: games already played are sent back and refused; each world lists 3-5 situations to vary.
- A child notices a still animal at once ("the bird floating"). Places must feel alive: animals move.
- Kids picture weather in a PLACE ("New York in winter, or the North Pole"). Snow now goes to a snowy town.
- A hard 15-minute stop is a product decision, not a safety net, once a family pays for hours.

### 9 Dec 2026, the show table (built between practices)
- Founder: "we're building for everybody". So the tutor gets moves (count, share, sort) that take any everyday thing, not one scene per topic. Rule in the prompt: the table comes before a widget or a picture, and the tutor must not give away what the table will show.
- The app, not the model, decides right or wrong on the table and tells the tutor. When the child is wrong the tutor never receives the right number, so it cannot blurt it.
- Not yet seen with a real child: whether the tutor picks the table at the right moments, and whether it asks "how did you know?" after.

### 9 Dec 2026, practice 2 (founder as Gaddi; Mia with fraction bars, then Leo; trying wrong answers) - in progress
- **The hello is the same every visit.** Rule: a returning child gets a different line ("Welcome back, what are we learning today?", "What can I help you with today?"). **Built:** `RETURN_HELLOS` in scriptedBrain.ts, picked by visit number (the device's lesson count), no "I remember" claim; `tests/childProfile.test.ts`.
- **Buttons with no question, again** ("Leo said 'I'll write that on the board' and gave me choices and I'm lost"). The prompt rule from practice 1 was not followed. Rule now enforced in code: a reply that offers two or more choices and asks nothing is sent back to the model once with the reason; if it still asks nothing, the words stay and the buttons are dropped (`choicesLackQuestion`, `dropChoices`, handler.ts; log `choices_no_question` counts how often). `tests/showFirst.test.ts`.
- **"They're just standing there in the middle... would be nice if they're walking around the room or walking to the board and writing."** **Built:** writing on the board now walks the tutor to the board, reaches toward it and walks back (controller `boardWalk`, same validated commands); the prompt tells the tutor it is "not a statue": walk to a spot, point, or use the board about every second reply. Not built: a real handwriting motion and more varied movement (needs new Tripo clips; next block).
- Seen working in his screenshots: fraction bars shown for a fractions question; a wrong count got "let's look again, touch each coloured part and count" (a hint, not the answer); the question stayed above the "2 / 3" buttons; "Tell me how you know" after a right answer.
- Seen, not yet raised by him: the board still says "Ask me a question!" all through a fractions lesson (the board is not used); the fraction panel covers the tutor's legs and the rug.

### 9 Dec 2026, practice 1 (founder as Gaddi, grade 3; Mia then Leo; typed)
What worked: "Hi, Gaddi!" on the start screen, the hello with the name, the name used in replies, no repeated introduction, asking what the assignment says before teaching.
Founder's notes. He picked items 1, 3, 4, 5, 6 of the list (built 9 Dec, see **Built** on each); the "show it" kit (a visual for ANY topic) is the next block:
- **"It's just a chatbot wrapper. Our moat is visual learning."** Asked for help with a division assignment: the tutor talked about dealing stickers to 4 friends and never moved the scene, although the Fair Share Market (sharing oranges equally) is exactly this. Asked to classify living and nonliving things: board text only, because no world or visual exists for it. Rules: (1) when a world or widget fits the topic, go there FIRST and teach inside it; talking alone is the last resort; (2) a general "show it" kit so any topic can get a picture (objects to count, share, sort), not only the three hand-built worlds. **Built (1):** `SHOW IT` order in the prompt (world, widget, story picture, board); each world has `bestFor` (prompt) and skill worlds have `goWords`; `worldForTopic` + `goThere` (prompt.ts) put "call openWorld" into the turn itself when a child brings a skill a world shows (division, sharing equally -> market). Quiet for lines with a number (an answer or a sum being worked), other meanings (cell division, a league), worries, sensitive talk, repeats (once per topic) and story topics (Mars keeps story mode). `tests/showFirst.test.ts`. **Not built (2):** the kit.
- **Answer buttons appeared with no question.** "A dog / A rock" and "Food and water / A toy to play with" showed after the tutor's words had gone, so the child sees two buttons and no idea what is being asked. Rule: the question stays on screen for as long as its buttons do, and the tutor's last sentence before buttons is always the question itself. **Built:** prompt rule (choices answer a question just asked, one best answer, never two true ones) AND code: `askLine` + `choicesTurn` (Hud.tsx, controller) keep the question of the turn that offered the buttons above them.
- **Tells, then asks.** "Living things grow, need food and water..." came before any question; after "I don't know" the tutor gave the answer in the hint. Same finding as 8 Dec. **Built:** `ASK BEFORE YOU TELL` replaced "give a short vivid answer" in the prompt; "I don't know" now gets a hint that must not give the answer, and an explanation only after the second one. Prompt only: watch it in practice 2, then add live eval cases.
- **A child cannot tell where to type.** The big mic is clear; the small keyboard icon beside it is not. **Built:** a labelled "Type" button beside the mic.
- **Tutor cards want real personalities** in the child's language, e.g. Leo loves space and dinosaurs; Mia loves the market and helping people. **Built:** `src/lib/teacher/persona.ts`: card lines in the tutor's own voice ("I love space, dinosaurs and big questions." / "I love market days, puzzles and helping people.") and a character paragraph in each tutor's instructions, with a guard: flavour only, an AI has no childhood. Founder OK'd dinosaurs on Leo's card before a dinosaur visual exists (the kit comes next).
- The opening still offers "Mars (science) / Sharing equally (math) / Fraction bars" to everyone, whatever the child's grade or interests.

### 8 Dec 2026, before the first practice (one test question by the build chat, founder's first look)
- **"Hi, I'm Leo, your AI teacher" in the middle of a lesson** (the model's first turn comes after the spoken hello, so it thought the session had just started) -> the tutor never greets or names itself again; only a child asking who or what it is gets "I'm an AI tutor" -> `INTRO_RULE` (prompt.ts) AND code: `mayStripIntro` / `cutRepeatIntro` / `asksWho` (sanitize.ts); `tests/childProfile.test.ts` "no robot re-introductions".
- **The tutor did not know the child** (name, grade, interests were saved but never reached the lesson; the prompt even forbade first names) -> the tutor is told the first name, grade (with typical ages) and interests from the parent's profile, server-side only; it uses the name about one reply in two -> `childPromptLines` (src/lib/learner/child.ts), `tests/childProfile.test.ts`. Founder: "It is their personal tutor."
- **The hello was generic and the tap-to-hear voice was the browser's robot voice** -> the hello says the child's name ("Hi Gaddi! I'm Leo, and I'm so glad you're here."); tap-to-hear plays the recorded ElevenLabs clip, never the browser voice -> scriptedBrain.ts `greet`, src/lib/voice/preview.ts.
- **Told first, then offered two buttons that were both true** ("the side facing the Sun has day" / "the side facing away has night"): nothing to figure out. NOT fixed yet (founder: UI first). Proposed rule: ask before telling; choices must have exactly one best answer, or be a real "which do you want" choice. To enforce in the prompt plus an eval case.
- **Slow first answer** (one turn, not a general figure: reply text about 4.3 s, first sound about 6 s after sending). Not fixed. To measure over a real session before changing anything.
- **Answer buttons: the first one was drawn green, like "the right one"** -> all choices look the same (globals.css).


- **10 Dec 2026, founder: no pretend-place announcement on arrival.** "Can we not have Leo say it? It erases the wow factor." Arrival no longer says "pretend" or "simulation" (code no longer adds it; prepared lesson lines too). Honesty kept three ways: the world's notice in the badge's (i) panel and accessible name, the prompt forbids saying or suggesting a world is real, and asked "is this real?" the tutor says it is a pretend place made for learning and the facts are real (eval `honesty.not_real`). Story pictures keep their "pretend picture" label.

- **10 Dec 2026, founder: the three opening topic buttons change every session and follow the child's record.** `src/lib/brain/starters.ts`. With the AI: 25 starters across science, maths, geography, history and English; a skill the child missed and has not yet got right later comes back first as "Again: ..."; then a new topic from the subject they have practised most; then a different subject; order shuffled. Uses only the stored lesson record. Without the AI (sample, or AI out of reach): Mars and the market always, plus fraction bars or the number line. Tests: tests/starters.test.ts.

- **10 Dec 2026, founder: "things that need a full explanation should come with a visual".** Practice: the flashlight homework got a good spoken explanation but only words on the board. New display-only widget `diagram` (showWidget): 2 to 6 pictures (a fixed emoji icon list or our kit pictures, no URLs) with short labels, as a chain, a cycle or a loop (circuit); `gap` draws a broken link with a red cross, `off` greys a part. The prompt asks for one whenever an answer explains how something works or happens in order, with a question about it after. Tests: tests/widgets.test.ts "diagram widget".

- **10 Dec 2026, founder: "instead of pictures, 3D illustrations" ("immersive is our moat; otherwise kids can just google").** The diagram now also stands on the show table in 3D when the current world has a station and at least half the parts have a picture of ours (`onTable`, src/lib/kit/diagramStage.ts): the parts stand in ONE row (a ring hid its own parts from the low camera), a cycle or loop closes with a return arrow or wire along the front, names float above the parts, a complete circuit lights the bulb (glow, warm light, moving current) and a broken one stays dark with a red cross and no current. The pictures are clay renders of our 12 new Tripo models (battery, bulb, switch, chrysalis, sun, cloud, rain cloud, water drop, sprout, seed, ice, flame) plus the older ones; a part we have no model of yet is a drawn icon on a disc. Not live 3D models: they are the same pictures the show table uses, so they stay cheap on a phone. The slim caption under it lists the names in order (screen readers too). Flat diagram stays as the fallback. Tests: tests/diagramStage.test.ts.
