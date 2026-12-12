import type { Brain, BrainContext, BrainInput, BrainReply } from "./types";

/** Codes that will not fix themselves in seconds: stop asking the server for a while. A bad request is about ONE turn, so it never pauses the AI (practice 10 Dec 2026). */
const SKIP_CODES = new Set(["brain_disabled", "brain_unconfigured", "daily_limit", "global_limit", "forbidden_origin", "tester_required"]);
const SKIP_MS = 5 * 60_000;

/**
 * Model first, script when the model cannot answer. The lesson never dies
 * because a network call failed. `kind` tells the truth about the LATEST turn (the opening hello is scripted).
 */
export class FallbackBrain implements Brain {
  private last: Brain["kind"] = "model";
  private skipUntil = 0;
  private seq = 0;
  constructor(private primary: Brain, private fallback: Brain, private now: () => number = () => Date.now()) {}

  get kind(): Brain["kind"] { return this.last; }

  async respond(input: BrainInput, ctx: BrainContext): Promise<BrainReply> {
    // The opening hello is a fixed line anyway: play it instantly from the script instead of
    // leaving the teacher standing idle for seconds while the model writes a greeting.
    // The script spoke, so the badge says so; it flips to AI when the model answers a turn.
    const mine = ++this.seq;
    // A child who learns in another language is greeted in it by the AI (a moment slower than the prepared English hello).
    const greetInLanguage = input.kind === "session_start" && !!ctx.language && this.primary.kind === "model" && this.now() >= this.skipUntil;
    if (input.kind === "session_start" && !greetInLanguage) {
      this.last = this.fallback.kind;
      // The AI will answer what the child picks, so the opening buttons may offer any topic (founder, 10 Dec 2026).
      return this.fallback.respond(input, this.primary.kind === "model" && this.now() >= this.skipUntil ? { ...ctx, aiStarters: true } : ctx);
    }
    if (this.now() >= this.skipUntil) {
      try {
        const r = await this.primary.respond(input, ctx);
        // A slow earlier turn must not overwrite the kind of a newer one.
        if (mine === this.seq) this.last = this.primary.kind;
        return r;
      } catch (e) {
        const code = (e as { code?: unknown } | null)?.code;
        if (typeof code === "string" && SKIP_CODES.has(code)) this.skipUntil = this.now() + SKIP_MS;
      }
    }
    if (mine === this.seq) this.last = this.fallback.kind;
    return this.fallback.respond(input, ctx);
  }
}
