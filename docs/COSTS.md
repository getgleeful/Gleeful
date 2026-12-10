# Costs — Gleeful (updated 2026-11-13)

## Development — spent so far: $0
No assets bought, no services subscribed, no API calls made. Existing Claude subscription only.

## Running cost per session, current build: $0
The scripted brain makes no AI calls. Voice uses the browser's built-in speech (free).

## Running cost with a Claude brain (Stage B) — ESTIMATE, NOT MEASURED
Claude API prices checked on the official pricing page, 2026-11-12 (USD per million tokens):

| Model | Input | Output | Cached input |
|---|---|---|---|
| Claude Haiku 5.5 (prompts ≤100k tokens) | $0.10 | $0.50 | $0.01 |
| Claude Sonnet 5.5 | $2 | $10 | $0.10 |

Assumptions for one 15-minute lesson: 40 teacher turns, each with a ~3,000-token prompt (instructions, world facts, tools, recent history) of which ~2,500 are cached, plus ~120 output tokens. Cache writes are ignored. Recheck these against real usage.

| | Haiku 5.5 | Sonnet 5.5 |
|---|---|---|
| Per lesson | ≈ $0.005 | ≈ $0.10 |
| Light use (8 lessons a month) | ≈ $0.04 | ≈ $0.80 |
| Typical use (20 lessons a month) | ≈ $0.10 | ≈ $2 |
| Heavy use (60 lessons a month) | ≈ $0.30 | ≈ $6 |

What this means:
- With text-only Claude plus free browser voices, the brain is a small part of a $30 subscription, even on Sonnet. For comparison, the earlier OpenAI Realtime estimate was ≈ $0.50–$1.00 per lesson.
- The trade-off is voice quality and latency. Browser voices are free but sound robotic on many phones. A paid text-to-speech service would add a per-minute cost; price it before choosing one.
- Which model teaches well enough for Grade 3 has to be tested side by side. A cheap wrong answer is not cheap.

Not yet included: hosting, storage, a TTS service (if needed), support, payment fees, acquisition.

## Full live-voice stack, per live minute — ESTIMATE (2026-11-12)
Run `node scripts/cost-model.mjs` (prices in `config/pricing.json`). Pricing strategy: claude.ai doc "Pricing Strategy — Gleeful".

| | Unoptimized | Optimized (launch target) |
|---|---|---|
| Ears: Deepgram Flux ($0.0065/min promo) | $0.0065 | $0.0016 (only while the child talks) |
| Mouth: Cartesia Sonic (~775 credits/audio min) | $0.0161 | $0.0080 (half the lines pre-recorded) |
| Pipe: LiveKit ($0.01 + $0.0004/min) | $0.0104 | $0.0010 (own relay) |
| Brain: Haiku 5.5 + 10% Sonnet 5.5 | $0.0010 | $0.0010 |
| **Total** | **$0.034/min ≈ $2.04/hr** | **$0.0117/min ≈ $0.70/hr** |

Plans (one price worldwide): Solo $29 / 10 live hrs (71% margin at cap), Family $79 / 40 live hrs (60%). Unoptimized, Family at its cap loses money, so the cost cuts are launch blockers.

Console: workspace `ai-teacher` has a $20/month dev spend limit (2026-11-12). Raise it at go-live (CHECKPOINT go-live checklist).

## Spend guards to build in Stage B
- Key only on the server.
- Per-child daily turn cap and per-lesson time cap, enforced on the server.
- Monthly spend limit set in the Claude Console.
- `max_tokens` capped per reply (landing taste: 600, or 800 on story-eligible turns only, founder-approved 1 Dec 2026; worst case per story turn about $0.00040 at Haiku $0.5 per million output tokens, about $0.18 to $0.24 per day at the 600-turn global cap; ESTIMATE, not measured).


## Deepgram Aura-2 text-to-speech (14 Nov, from review-site prices, verify on Deepgram's page)
About $30 per million characters pay-as-you-go (Aura-1 about half), so roughly $1.60 per live hour at ~54,000 characters per hour. Free $200 credit, no card: that covers roughly 6.6 million characters (about 120 hours of speech) for testing and the private MVP phase. Spend is braked by `/api/tts` (daily character ceiling). Cached lines still apply: fixed lines should be pre-recorded once, not spoken live.

## 3D assets and ComfyUI (16 Nov 2026) — ESTIMATES
Model: ComfyUI and AI image-to-3D are an OFFLINE build tool, not a live-session cost. Free CC0 packs (Quaternius) and Blender (free, scripted) come first; AI generation only for gaps.

One-off asset budget (not per minute; never in COGS):
- fal.ai Hunyuan3D image-to-3D: $0.225 per model (rapid), +$0.15 PBR textures, $0.375 pro. Comfy Cloud Standard $20/mo (4,200 credits, about 23 credits per GPU minute, about $0.11 per minute of GPU).
- 100 models x 3 tries at $0.225 = about $68. 150 models x 4 tries at $0.375 to $0.525 = about $225 to $315. Add Comfy Cloud about $20/mo while generating. Plan for $100 to $400 total; spent so far $0.

IF a tutor generated a model live (NOT recommended): headroom at the 55% floor with all optimizations on, at the full cap, is about $4.58/month (Solo) and $3.52/month (Family) = about 20 and 15 rapid models a month. At the 65% target there is none for Family: Family is already 59.5% at its 40 h cap, below the 65% target. Live generation also breaks the rule that the brain only triggers validated commands, and takes tens of seconds per model.
Safe live alternative: a pre-built library (cache hit = $0), plus an overnight "request a model" queue with a per-child monthly cap.
No per-minute figure changes; `config/pricing.json` untouched.

## Real stack with the tutor's voice on ElevenLabs (10 Dec 2026, ESTIMATE)
The model above assumes Cartesia + Deepgram + LiveKit. What runs today: the browser's own speech recognition (free), no LiveKit, Haiku brain, and the tutor's voice on ElevenLabs `eleven_v4_turbo` at a list price of $0.04 per 1,000 characters (elevenlabs.io/pricing/api, checked 10 Dec 2026; about 1 minute of speech per 1,000 characters). Tutor talks 50% of the lesson (existing assumption), payment fees 5%.
- Cost: about $0.021 per lesson minute, $1.26 per lesson hour. ElevenLabs is ~95% of it.
- At each plan's full cap: Solo $29 / 10 h: ~52% margin. Solo annual $25: ~45%. Family $79 / 40 h: ~31%. Family annual $70.83: ~24%. All under the 55% floor AT THE CAP; real families may use far less (measure in the soft launch).
- Credits: ElevenLabs plans include credits (Creator $22 ~121k, Pro $99 ~600k, Scale $299 ~1.8M a month, from their pricing page); Turbo may count 0.5 credit per character on self-serve plans (unconfirmed for our account). One Solo family at its cap needs ~300k characters a month.
- Per-family voice cap raised from 3,000 to 10,000 characters a day (about 10 minutes of the tutor talking, ~20 minutes of lesson; Kiko OK 10 Dec). Site ceiling stays 30,000 a day and the credit cap on the key stays the real ceiling. If ELEVEN_PARENT_CHARS is set in Vercel, it overrides the default.
