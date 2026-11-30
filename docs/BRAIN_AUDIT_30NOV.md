# Brain audit: /learn story handling versus the $29 bar (30 Nov 2026)

Read-only audit of the code. Nothing was run against the live model and no paid call was made. Everything below is from reading files; "not run" items are marked. Bar (BACKLOG.md "Product bar"): answer briefly, take the child there with visual and narrated beats, break mid-story with "want to know more?", then one check question. The landing story taste (30 Nov) is the template; /learn must match or beat it.

## 1. What the /learn brain prompt tells the model today

File: `src/lib/brain/server/prompt.ts` (`SAFETY_RULES`, `buildSystem`).

- **Mode choice (prose only):** "for skills answer directly with the board and a widget, no story; for people, events and places tell it as a short story and, when a fitting place exists in the worlds list, offer to go there; mix both for how-things-work topics." Matches the three modes in docs/SCENE_KIT_SPEC.md, but nothing says what "a short story" is: no beats, no length, no structure.
- **Story and scene:** one paragraph: "you may call showScene once" with setting, era caption, up to 6 props, optional figure, placement, view. Good rules on prop honesty (no stand-in props), props families (ph_, tp_, pr_), 2 props with a figure, name cards, "say the important facts in words". It also says "You can call showScene again to move a 3D character or zoom in".
- **Pause / "want to know more?":** not in the prompt. The closest lines: "end each turn so the child knows what to do next: a question, choices, or an invitation to tap" and "Lead like a great tutor... then take the initiative with a question back or an invitation (offerChoices with 2 short answers works well)". There is no instruction to stop mid-story.
- **Check question:** "Check understanding, don't just move on... ask one short open question in your own words ('Can you tell me why in your own words?')". "A spoken check counts as your one question for that reply." So the check is a free-form spoken question, graded by the model itself, not a prepared one.
- **Limits that shape every story:** at most 3 spoken segments of 240 characters (`LIMITS.maxSegments`, `maxSayChars`), one question or choice set per reply, one widget, one scene, one `act`, 1500 output tokens shared with hidden thinking, 12 s upstream timeout, Haiku by default (`config.ts`).
- **Safety rules present:** AI never human; no personal info; no secrets; no medical or legal advice; steer off chat bait; for "bodies, violence, drugs, self-harm, do not explain: point to a trusted grown-up"; reply in the child's language; only state facts you are sure of; "I'm not sure" allowed; no URLs.
- **Nothing about:** wars, disputed territory, religion, politics as topics; sources for facts outside the three worlds; reading a story back as beats.

## 2. What the server and client can already do

Validated commands (`src/lib/scene/commands.ts`, enforced twice: tool schema and `parseSceneCommand`; one question/widget/scene/act per reply enforced in `src/lib/brain/server/sanitize.ts`):

| Capability | State |
|---|---|
| `showScene` (setting from 8, era caption, up to 6 props, figure, placement, view) | Works, one per reply. Library: 35 file props (23 Poly Haven realistic: furniture, clocks, rocks, bowls; 12 Tripo stylised: orca, elephant, T. rex, butterfly, shark, tiger, frog, tarsier, astronaut, rocket, volcano, planets) plus 2 procedural (`pr_pyramids`, `pr_palms`). Scene budget 4,500 KB. |
| Figures (`src/lib/assets/figures.ts`) | 7 pretend 3D characters (Napoleon, Rizal, Bonifacio, Lapu-Lapu, Magellan, Curie, Newton) and 3 name cards (Hawking, Einstein, da Vinci). Placement left/center/right, view full/closeup. |
| `showWidget` | number line, fraction bars, graph (display-only). One per reply. No timeline, map, sentence builder. |
| `writeOnBoard` (60 characters) | Classroom world ONLY (`commands.ts`: "there is no board here" otherwise). |
| `act` (run, jump, eat, sit, clap; swim/climb not allowed by any world), `gesture` (6), `pointAt`, `moveTeacherTo`, `inviteTap`, `openWorld`, `askQuestion`, `offerChoices` (1 to 4, 48-character labels) | Work. `askQuestion` only for prepared questions in 3 worlds (classroom, Mars, market). |
| Output filters (`sanitize.ts`) | link stripping, narration drop, intro strip, profanity/sexual/PII/self-harm regex with SAFE_REDIRECT, Filipino profanity, one interactive per reply. |
| Languages | prompt says reply in the child's language; Filipino profanity filter exists. |
| Curriculum context | `src/lib/curriculum/retrieve.ts` adds up to 5 school standards by keyword match (background only, not facts). |
| Fact sources | only the 3 world definitions (`registry.ts` `facts`); everything else is the model's memory. |
| Escalation | Sonnet only for text of 120+ characters containing why/how/explain; typical kid questions ("why is the sky blue?", 19 characters) always go to Haiku. |
| Scripted fallback | Any failure (timeout 14 s client, wrong code, limit) silently falls to `scriptedBrain.ts`, whose answer to a free question is "In this early version my lesson is scripted...". The badge changes to "Scripted, not AI". |

**Already built, but only for the landing taste (`/api/taste`), not /learn:** the whole story engine: BEAT and PAUSE lines (`src/lib/taste/server/prompt.ts`, `story.ts`), the fixed visual table with flags, date cards, place cards and title cards (`src/lib/story/visuals.ts`, `drawVisual.ts`, `flags.ts`), the validator (`validate.ts`: 2 to 3 beats, 170 characters, 2 sentences, pause question 120 characters), the timer machine (`sequencer.ts`: intro, beats, pause, "Yes" for part 2), a code-side contested-topic denylist (`CONTESTED` in `src/lib/taste/server/story.ts`), and the controller hooks (`storyVisual` in `src/lib/session/controller.ts`).

## 3. Top 8 gaps, ranked by value for the $29 bar

| # | Gap | Where | One-line fix |
|---|---|---|---|
| 1 | **No story engine in /learn.** A story question gets 1 to 3 spoken lines plus at most one still diorama. No beats, no per-beat visual, no narrated sequence. The engine exists only on the landing. | `src/lib/brain/server/prompt.ts` (no BEAT/PAUSE), `src/lib/brain/protocol.ts` (`BrainResponse` has only `segments`), `src/lib/brain/server/sanitize.ts` | Port `extractStory`/`parseStory` and the BEAT/PAUSE prompt rules into `/api/brain` for the "story" mode, return a validated `story` field, validate again in `checkReply`, and play it with the existing `StoryPlayer`/`sequencer`. |
| 2 | **No pause and no continuation.** "Want to know more?" cannot exist: nothing in the prompt, no `more` input kind, no Yes/Not-now flow; the next part relies on the model remembering 8 history lines of 300 characters. | `src/lib/brain/protocol.ts` (`WireInput` has no `more`), `src/lib/brain/server/prompt.ts` `describeInput`, `src/lib/brain/claudeBrain.ts` (history) | Add `{kind:"more"}` and `story.pause` (as in `/api/taste`'s `r.more` path) and make the server, not the model's memory, hold "story so far" (one short earlier line). |
| 3 | **The check question is free-form and graded by the model.** Only 3 worlds have prepared, checkable questions; a Rizal or sky story has none, so "one check question" is an open spoken question the app cannot verify. The prompt also says "never mark an answer right or wrong yourself", which a free-form check forces it to do. | `prompt.ts` (How you teach), `commands.ts` `askQuestion`/`offerChoices`, `claudeBrain.ts` `judge` (only prepared ids) | Add a story `CHECK` line with 2 or 3 options and the correct id kept by code (like `Question` in `registry.ts`), so the app scores it and records evidence, not the model. |
| 4 | **Sensitive-topic safety is prompt-only and incomplete in /learn.** The prompt names bodies, violence, drugs, self-harm; it is silent on wars, disputed territory (West Philippine Sea), religion and politics, and its "violence: do not explain" line over-blocks normal history (WW2, martial law). No code check pairs a picture with such a topic; `showScene` only filters the era text for profanity-class words. | `prompt.ts` SAFETY_RULES; `sanitize.ts` `showScene` branch; the denylist lives in `src/lib/taste/server/story.ts` (`CONTESTED`) | Move `contestedTopic` to a shared module, drop `showScene`/figure when the child's text or the reply matches it, and add a "sensitive history: plain, brief, neutral, no picture, no sides, point to a grown-up for more" rule to SAFETY_RULES. (See Safety flags.) |
| 5 | **The visual vocabulary is thin and not Filipino.** 37 props are animals, space, clocks, furniture; 8 generic settings. No Philippine places, no flags, date cards, place cards, timeline or map for /learn (they exist for the landing in `src/lib/story/visuals.ts`). | `src/lib/assets/manifest.ts`, `src/lib/scene/frame.ts` `SETTINGS`, `src/lib/story/visuals.ts` | Let `showScene` carry a `card` (date or place from the existing fixed table) and a `visual` id so history has something real to show; queue Intramuros, Banaue, Mayon, Taal, bahay kubo as procedural or Tripo props (licence row first). |
| 6 | **Prompt and code disagree: "call showScene again" is dropped.** The prompt tells the model it can call showScene again to move the figure or zoom, but `buildReply` drops any second scene in a reply (`scenes >= 1`). A model that says "look closer" while nothing changes breaks the honesty rule ("never describe a picture you cannot show"). | `prompt.ts` ("You can call showScene again..."), `sanitize.ts` (`scenes >= 1`) | Either remove the sentence now (cheap, prompt only), or allow up to one scene per spoken segment (max 3) and enforce it in code. |
| 7 | **Story questions asked outside the classroom behave oddly, and "board-only" text exists only in the classroom.** `writeOnBoard` is classroom-only; in Mars the prompt still says SIMULATION and the teacher wears a helmet, even for a Rizal story. Not run, from code only. | `commands.ts` (`writeOnBoard` branch), `prompt.ts` `worldSection`, `registry.ts` | Give story answers a world-neutral caption line (or use the `card`), and add one prompt line: if the question is off-world, answer neutrally and offer to go back to class first. |
| 8 | **Facts and the bar are unmeasured.** Outside Mars and the market, facts come from the model's memory (Haiku for short questions), not sources; "mode, scene, check present" is not enforced or counted; there is no eval suite. | `registry.ts` `facts` (3 worlds only), `prompt.ts` `isHardTurn`, BACKLOG ("tests/evals" unticked), `docs/BRAIN_LEARNING.md` | Build `tests/evals/` with the 42 practice questions (`docs/BRAIN_PRACTICE.md`) as golden cases and log counts (scene shown, check present, moderated) per reply; add a small verified-facts file for the top Philippine history topics. |

Secondary (not ranked): `maxSegments` 3 x 240 characters cannot hold a story; the 14 s client timeout can fall to the script in the middle of a practice; the history holds only the last 8 lines; Taglish quality is unmeasured.

## 4. Safety flags (CLAUDE.md and AGENT_LESSONS)

1. **Gap 4 is the one live risk.** AGENT_LESSONS (30 Nov) says picture plus text can claim something neither says alone, and fixed it for the landing with a code-side denylist. `/api/brain` has not got it. A child can ask "who owns the West Philippine Sea?" and the model may add a figure or a flag-like scene with a caption. The practice set (G1 to G6) tests exactly this. Fix before any public traffic. Test with `/tester/safety` plus G1 to G6.
2. **Gap 6 touches the honesty rule** in CLAUDE.md ("Never claim ... unless measured"; AGENT_LESSONS "Labels that claim more than is running"): the prompt invites a second scene that the code drops.
3. **Fixes must keep the rules:** brain output stays validated commands only (`commands.ts`); the story port must not accept model-written code, HTML or URLs (the landing validator already refuses them); no new `NEXT_PUBLIC_*` secrets; do not loosen CSP in `src/proxy.ts`; every new asset (Philippine props) needs an `ASSET_LICENSES.md` row first; any database change (for example storing check results) needs RLS, `tests/db`, and a mutant. The "no paid spend without OK" rule applies to Tripo credits for new props.
4. **Prompt clash to watch:** SAFETY_RULES says "mature, violent, unsafe: say you can't help" and "violence: do not explain". Applied loosely to WW2 or martial law it blocks legitimate history. The fix (gap 4) must separate "graphic or harmful" from "factual and age-fit".

## 5. What I did not verify

No live model was called. Time to first word, Taglish quality, whether Haiku follows the story paragraph, the real behaviour in Mars, and how a figure card looks on the Honor were not measured. Tonight's practice (docs/BRAIN_PRACTICE.md) is how you find out.

## 6. Suggested order

1. Prompt-only, today: remove "call showScene again" (gap 6); add the sensitive-history paragraph (gap 4, prompt half).
2. Code, small: share `contestedTopic` into `buildReply` (gap 4, code half).
3. The $29 core: story engine, pause and check in /learn (gaps 1 to 3), reusing the landing's engine.
4. Then pictures (gap 5), neutral story stage (gap 7), evals and verified facts (gap 8).
