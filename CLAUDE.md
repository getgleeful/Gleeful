# Gleeful — instructions for Claude sessions

Product name: **Gleeful** (chosen 13 Nov 2026; quick USPTO + Google screen clean in classes 9 and 41, attorney clearance still needed). Mascot name idea: Glee.

Brain learning loop: docs/BRAIN_LEARNING.md. Work queue: BACKLOG.md.
Read first: PRODUCT_VISION.md → CHECKPOINT.md → BUILD_PLAN.md → docs/ARCHITECTURE.md → SECURITY.md. Workflow: docs/AGENT_WORKFLOW.md. **Before any build, test or review: read docs/AGENT_LESSONS.md** (recurring mistakes and how each is enforced). Database: docs/DATABASE.md.

- Founder is non-technical and wants short updates: status, decisions, real blockers, exact next action. Details go in files.
- Review in tiers, to save tokens (founder, 5 Dec 2026: "be wise and frugal on token spend"). Build a whole batch first, then gate ONCE. **Tier 0** (copy, docs, tiny CSS): the main session runs typecheck and the related tests; no agents. **Tier 1** (a batch of visible features): one **tester** + **designer** pass at the end; the **reviewer** reads only the new diff. **Tier 2** (payments, sign-in, database, child data, security, public claims about the product): full **tester** + **reviewer** (+ **designer** if visible) + `/security-check`. Fix rounds: the main session re-verifies the fixes, or the reviewer gets only the fix diff, never a full re-review. One branch at a time, so nothing is reviewed twice. Brief agents with the diff and a short checklist, not "read all the docs". Repeat findings become automated tests (`/retro`). Details: docs/AGENT_WORKFLOW.md.
- Agents running side by side use their own ports (3111 main, 3222 tester, 3333+ builders) and never `pkill` another agent's server. A second builder works in its own clone.
- Crawlers: every public page may be indexed (`/`, `/pricing`, `/faq`, `/about`, `/privacy`, `/terms`, `/refunds`, `/learn`; `src/lib/seo/site.ts`). /admin, /api, /auth, /feedback, /parent, /sign-in, /start, /tester and /voice-lab are always noindex and disallowed. Indexing is off until `SITE_INDEXING=on`, which must be set in Vercel BEFORE the production build or redeploy.
- Routes: `/` is the public landing page (`src/app/(marketing)`, `src/components/landing/`); the lesson app lives at `/learn`.
- Never claim live voice, latency targets, lip sync or memory work unless measured. Label simulated/unverified things in UI and docs.
- Brain output (scripted or model) may only trigger validated commands in `src/lib/scene/commands.ts`, with ids the current world declares. No model-written code, HTML or remote URLs.
- Mars is one sample world. New subjects should be data in `src/lib/worlds/registry.ts` wherever possible.
- Secrets stay server-side: route handlers under `src/app/api/` (`/api/brain` exists) and `src/lib/brain/server/` with `import "server-only"`. Nothing sensitive in `NEXT_PUBLIC_*`.
- Every database change: RLS on, explicit grants, tests in `tests/db`, a planted-hole mutant in `scripts/mutate-rls.mjs`. Create migrations with `npx supabase migration new <name>`.
- Never weaken the CSP in `src/proxy.ts` to make something work; add the specific origin instead.
- No purchases, subscriptions or uncapped API spend without the founder's OK.
- New asset or source → add a row to ASSET_LICENSES.md first.
- Commit straight to `main`. Update CHECKPOINT.md at the end of each working session.

Commands: `npm run dev` · `npm run typecheck` · `npm test` (includes database security tests) · `npm run mutate` · `npm run check:secrets` · `npm run build:test` then `npm start -- -p 3111` then `npm run smoke` (full journey; `W=390 H=844 TAG=p` for phone, `RM=1` for reduced motion). `npm run smoke:landing` (landing page: poster, reduced motion, 3D flight, no-waitlist and US$ price checks; `ORIGIN=http://localhost:<port>`). `npm run build` is the deployment build (no test hooks).
GLB teachers are ON by default (founder, 21 Nov 2026). Escape hatch: `?rig=procedural` (sticky for the browser session; `?rig=glb` clears it). Kill switch: build env `NEXT_PUBLIC_CHAR_GLB=0`. `&perf=1` shows a measured fps / triangles / draw calls / GLB load ms overlay (off unless asked). Production-build smoke (no test hooks): `npm run build` + `npx next start -p 3333` + `npm run smoke:preview` (`W=390 H=844 TAG=p`, `RM=1`).
GLB teachers (test build): `npm run build:characters` rebuilds `public/assets/characters`; `SMOKE_URL="http://localhost:<port>/learn?test=1&rig=glb" npm run smoke:glb` (add `W=390 H=844 TAG=p`, `RM=1`, `TEACHER=mia`, `FALLBACK=1`); break run: `SMOKE_URL=... node scripts/break-glb.mjs` (corrupt/slow/failing files, context loss, spam). `QS=rig=glb` makes `smoke:landing` use the GLB teachers. Run Chrome smokes ONE AT A TIME (2-core box). Every smoke that touches the teacher reads the rig kind (`window.__teachers.leo.rig.glb`) and uses per-rig expectations (the GLB has no mouth).

## In-house skills (.claude/skills)
- `/new-world` — add a world as data + scene + tests.
- `/new-lesson` — add a K1–K12 skill: question, misconception options, hint, recall check, sources.
- `/security-check` — the full gate before any push to main.
- `/retro` — after each round: lessons into docs/AGENT_LESSONS.md, repeat findings into tests or /security-check items.
- `/cost-report` — cost per live minute and plan margins from `config/pricing.json` (`scripts/cost-model.mjs`).
Pricing strategy: claude.ai doc "Pricing Strategy — Gleeful" (https://claude.ai/artifact/5jRbinCYteSV4NzZFt7V2B).
