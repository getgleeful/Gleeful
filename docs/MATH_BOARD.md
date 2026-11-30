# Math board: live algebra / calculus sessions (spec, 30 Nov 2026)

Reference (founder, 30 Nov): Facebook reel "China's classrooms just left America behind" (Anik Singal, reel 1420873686531613). Observed frames, nothing more: a teacher handwrites `y = x² − 3` on a smart board; the equation is mirrored to a second board; a graph panel appears with a grid and two curves (one red, one blue) plus a sine-style form `A sin(B…)`; a floating tool palette; later a wireframe cube the teacher manipulates. We did not verify the product behind it or its claims. We copy the feel, not the product.

## The feel we want
1. **Handwriting first.** The equation appears as if written (stroke-by-stroke reveal), in chalk/handwriting font, not typeset text dropped in.
2. **Type becomes graph.** Writing the equation makes the graph appear beside it on a grid, curve drawn in live. A second curve (transformed version) in a contrasting colour for compare.
3. **Teacher points, child drags.** Teacher points at the part (the "−3"), then a slider or drag handle on the board changes it and the curve moves. Child manipulation is the point.
4. **Floating tool palette** (small, bottom of the board): pen, graph, shape, reset. Max 4 tools.
5. **3D shape on demand** (cube, cone, plane): rotate by drag. Reuses the figure tier of the scene kit.
6. **Story hooks into the math** (our moat): each concept gets a 1-line story beat ("a ball thrown up draws this curve") before the check question.

## How it fits our rules (revised 30 Nov: the brain knows the math)
Founder decision: we are NOT building an equation dataset or our own AI. The model (Claude Haiku for the live brain) knows algebra and calculus. Code only checks and draws what it returns.
- **Model does:** choose or invent the equation for the moment, set its numbers, write the story beat, explain, ask and write check questions, diagnose the misconception from what the child did, generate fresh practice at the child's level, answer any question about the graph.
- **Code does (narrow):** validate the structured output, draw it, and compute the answer key. Model returns data such as `{kind:"quadratic", a:-5, b:20, c:2, slider:"a", range:[-10,-1]}`; code range-checks and renders. Commands stay in `src/lib/scene/commands.ts` (`board_write`, `board_graph`, `board_param`, `board_shape`), validated like every other command. No model-written code, HTML or URLs, and no model-written formula string is ever run.
- **Any equation:** a small safe expression parser (numbers, x, + - * / ^, sin cos tan ln sqrt, parentheses; nothing else) so the child or the model can use any function. Tested like `validate.ts`, with hostile inputs. Code computes the curve, values, derivatives and areas, so the numbers on screen are always right even if the model's prose is wrong. The model decides what to ask; code decides what the right answer is.
- Grade bands: K2-K4 stays Fair Share market; Math board starts at G7-G8 (linear, quadratic), then G9-G12 (trig, exponentials), calculus last (slope as tangent, area as sum of slices).
- Honest labels: any simplified picture carries the simulation notice. Cost: board commands add small output tokens per turn; re-run `/cost-report` once real usage exists.

## Build order (each step tester + reviewer + designer)
1. Board surface: handwriting reveal + graph panel + one function kind (quadratic) + one slider. One lesson: "what does the −3 do?" with misconception options.
2. Compare curve + palette + reset.
3. Linear, sine, exponential kinds; 5 lessons across them.
4. 3D shape on demand.
5. Calculus: tangent line sliding along a curve; area slices.

## Open questions for Kiko
- First audience for math: G7-G8 or high school? (affects first lessons)
- Does the child draw on the board (touch handwriting) in v1, or only drag sliders? Handwriting recognition is a real cost/risk; sliders are cheap and safe. Recommended: sliders first.
