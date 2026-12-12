import "server-only";
import { WORLDS, type WorldId } from "@/lib/worlds/registry";
import { recordEraMiss } from "@/lib/story/staging";
import { recordEvent } from "@/lib/admin/events";
/**
 * POST /api/brain, as a pure function of (Request, deps) so tests can run it
 * with a mocked Anthropic. Order matters: everything that costs nothing runs
 * before anything that costs money.
 *
 * Child speech is never logged. The only logged fields are error kinds and
 * HTTP status codes.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { BrainEnv } from "./config";
import { TESTER_HEADER } from "../tester";
import { matchInvite } from "./invites";
import { LIMITS } from "./config";
import { callAnthropic, UpstreamError } from "./anthropic";
import { RateLimiter, SessionCounter, type UsageStore } from "./limits";
import { curriculumContext } from "@/lib/curriculum/retrieve";
import { buildSystem, buildUserMessage, isHardTurn, historyFlavor, isSensitiveRequest, isDistressRequest, modelFor } from "./prompt";
import { parseRequest } from "./request";
import { buildReply, choicesLackQuestion, closeFarewell, dropChoices, dropGameIntro, lacksNextStep, NEXT_STEP_FALLBACK, trimReply } from "./sanitize";
import { FAREWELL_HINT, farewellLine, isFarewell } from "@/lib/brain/farewell";
import { extractLearnStory, STORY_TOOL } from "./learnStory";
import { OFFER_LABEL, offerEligible, questionFor, storyExpected, spokenSensitive } from "@/lib/safety/storyTopic";
import { sensitiveTopic } from "@/lib/safety/sensitive";
import type { LearnStory } from "@/lib/learn/story";
import type { BrainErrorCode, BrainResponse } from "../protocol";
import { clientIp, crossOrigin, readBody } from "@/lib/http/request";
export { clientIp, readBody };
import { contextFor } from "@/lib/worlds/registry";
import { toolsFor } from "@/lib/scene/commands";
import { pickChild, type ChildInfo } from "@/lib/learner/child";
import { kitGaps, parseKit } from "@/lib/kit/spec";

/** A signed-in parent as the route sees them. `consented` = current-wording consent is on file and not withdrawn. */
export interface ParentAccess {
  id: string; consented: boolean;
  /** Billing: false = no trial/plan (or allowance used up). Omitted = true, so callers without billing are unchanged. */
  entitled?: boolean;
  denied?: string;
  /** Where to count this parent's turns once billing is on. */
  usage?: { email: string; periodEnd: string };
}

export interface Deps {
  /**
   * Who is signed in (verified server-side from the session cookie), or null. When absent, NO parent
   * can use the model: only the private-test passcode can. Closed by default, on purpose.
   */
  parent?: (req: Request) => Promise<ParentAccess | null>;
  /**
   * The signed-in parent's children (name, grade, interests from the saved profile). Asked only for a parent who passed
   * the access checks, never for a tester. Absent = the tutor uses no name. Must never throw.
   */
  children?: (req: Request) => Promise<ChildInfo[]>;
  /**
   * Things the tutor put on the show table that we have no picture of (shown as cards): object names only, to count what to
   * build next. `skip` = words never to keep (the child's first name). Fire and forget; must never throw.
   */
  noteGaps?: (labels: string[], skip: string[]) => void;
  /** Topics with no world yet, named by the tutor (wishWorld): counted for /admin "Worlds to build next". */
  noteWorldGaps?: (labels: string[], skip: string[]) => void;
  fetchImpl: typeof fetch;
  env: BrainEnv;
  now: () => number;
  usage: UsageStore;
  ipLimiter: RateLimiter;
  sessionLimiter: RateLimiter;
  sessionTotals: SessionCounter;
  /** Counts one answered turn against a paid period. Best effort; absent when billing is off. */
  countTurn?: (u: { email: string; periodEnd: string }) => Promise<void>;
  /** A signed-in parent used the live teacher today. Count only (the parent id, never what was said). Best effort, never throws; absent in tests. */
  noteActive?: (parentId: string) => Promise<void>;
  /**
   * Save this answered turn to the family's account for the parent area: the lesson (time, place), an answer to a prepared
   * question, a quick-game score. Ids, counts and times only. Best effort: resolves false when not saved, never throws; absent in tests.
   */
  progress?: (t: { sessionId: string; childId: string; teacher: "leo" | "mia"; world: string; tz?: string }, extra: { answer?: { skill: string; questionId: string; answerId: string; correct: boolean; hintsUsed: number }; game?: { kind: "quiz" | "true_false" | "odd_one_out" | "match"; score: number; total: number } }) => Promise<boolean>;
  /** Structured, content-free events only. */
  log: (event: string, fields: Record<string, string | number>) => void;
}

export function makeDeps(partial: Pick<Deps, "env" | "usage"> & Partial<Deps>): Deps {
  return {
    fetchImpl: (...a) => fetch(...a),
    now: () => Date.now(),
    ipLimiter: new RateLimiter(LIMITS.perIpPerMinute, 60_000),
    sessionLimiter: new RateLimiter(LIMITS.perSessionPerMinute, 60_000),
    sessionTotals: new SessionCounter(),
    log: (event, fields) => { recordEvent("brain", event); console.warn(`[brain] ${event}`, fields); },
    ...partial,
  };
}

const HEADERS = { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" } as const;
const fail = (status: number, error: BrainErrorCode, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify({ error }), { status, headers: { ...HEADERS, ...extra } });

/** The header that carries the private-test passcode (one name, shared with the browser side). */
export { TESTER_HEADER };

/**
 * Constant-time passcode check. Both sides are hashed first so the comparison
 * takes the same time whatever the lengths, and a wrong guess reveals nothing.
 */
export function testerOk(expected: string | undefined, given: string | null): boolean {
  if (!expected) return true; // gate off
  if (!given) return false;
  const a = createHash("sha256").update(expected, "utf8").digest();
  const b = createHash("sha256").update(given.slice(0, 200), "utf8").digest();
  return timingSafeEqual(a, b);
}

/**
 * Who a passcode belongs to: "tester" for the master code, "tester:<name>" for an invite, null for neither.
 * The master code is checked first. Used by the brain and the voice so one code opens both.
 */
export function testerPrincipal(env: { testerCode?: string; invites?: { name: string; code: string }[] }, given: string | null): string | null {
  if (env.testerCode && testerOk(env.testerCode, given)) return "tester";
  const n = matchInvite(env.invites, given);
  return n ? `tester:${n}` : null;
}
/** Shared budget key for every tester owner. Not a valid owner name ("*" is outside the invite name pattern). */
const TESTER_CLASS = "tester*";
/** True when any passcode (master or invite) is set up. */
export const hasTesterAccess = (env: { testerCode?: string; invites?: unknown[] }) => Boolean(env.testerCode) || Boolean(env.invites?.length);

/** Logged once per server instance; never includes the code or its length. */
let warnedMisconfigured = false;
export function warnTesterMisconfigured() {
  if (warnedMisconfigured) return;
  warnedMisconfigured = true;
  console.warn("[brain] BRAIN_TESTER_CODE is shorter than 16 characters: model calls AND all invite codes are refused until it is fixed.");
}

export async function handleBrain(req: Request, d: Deps): Promise<Response> {
  if (d.env.disabled) return fail(503, "brain_disabled");
  if (!d.env.apiKey) return fail(503, "brain_unconfigured");
  if (d.env.testerMisconfigured) { warnTesterMisconfigured(); return fail(503, "brain_unconfigured"); }
  if (crossOrigin(req)) return fail(403, "forbidden_origin");
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return fail(415, "unsupported_media");

  const now = d.now();
  const wait = d.ipLimiter.take(clientIp(req), now);
  if (wait) return fail(429, "rate_limited", { "retry-after": String(wait) });
  // ACCESS. Runs after the per-IP limit (so passcode guesses and session lookups are rate limited) and before
  // the body is read or anything is spent. Nobody is anonymous here: either the private-test passcode, or a
  // signed-in parent whose consent is on file. The budget owner is the verified identity, never a browser-chosen id.
  const given = req.headers.get(TESTER_HEADER);
  let owner: string;
  let parentUsage: { email: string; periodEnd: string } | null = null;
  let activeNoted: Promise<void> | null = null;
  let kids: Promise<ChildInfo[]> | null = null;
  const principal = testerPrincipal(d.env, given);
  if (principal) {
    owner = principal;
  } else {
    let p: ParentAccess | null = null;
    if (d.parent) {
      try { p = await d.parent(req); } catch { d.log("auth_error", { kind: 1 }); }
    }
    if (p) {
      if (!p.consented) return fail(403, "consent_required");
      // Paid access: a trial or plan with allowance left. 402 = pay (or wait for the next period); 503 = billing could not be read, so closed.
      if (p.entitled === false) return p.denied === "billing_unavailable" ? fail(503, "billing_unavailable") : fail(402, p.denied === "cap_reached" ? "allowance_used" : "subscription_required");
      owner = p.id;
      parentUsage = p.usage ?? null;
      if (d.noteActive) activeNoted = d.noteActive(p.id).catch(() => {}); // runs while the model call is in flight
      if (d.children) kids = d.children(req).catch(() => []); // read while the body is parsed; a failure only means "no name"
    } else if (given || (hasTesterAccess(d.env) && !d.parent)) {
      return fail(403, "tester_required"); // a passcode was offered and is wrong, or this deployment is passcode-only
    } else {
      return fail(401, "sign_in_required");
    }
  }

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > LIMITS.maxBodyBytes) return fail(413, "too_large");
  const raw = await readBody(req, LIMITS.maxBodyBytes, LIMITS.bodyReadTimeoutMs);
  if (!raw.ok) return raw.status === 413 ? fail(413, "too_large") : fail(400, "bad_request");
  let json: unknown;
  try { json = JSON.parse(raw.text); } catch { return fail(400, "bad_request"); }
  const parsed = parseRequest(json);
  if (!parsed.ok) return fail(400, "bad_request");
  const r = parsed.req;

  // Session and learner ids are chosen by the browser, so they are namespaced by the verified owner:
  // nobody can burn another family's counters by guessing their ids, and rotating ids buys nothing.
  const sessionKey = `${owner}:${r.sessionId}`;
  const sWait = d.sessionLimiter.take(sessionKey, now);
  if (sWait) return fail(429, "rate_limited", { "retry-after": String(sWait) });
  const done = d.sessionTotals.count(sessionKey, now);
  if (done === null) return fail(503, "global_limit"); // table full of live sessions: refuse new ones (never evict a live one)
  if (done >= LIMITS.perSessionTotal) return fail(429, "daily_limit");

  const ip = clientIp(req);
  const usage = await d.usage.today(`${owner}:${r.learnerId}`, r.tz, now);
  const ipDay = await d.usage.ipToday(ip, now);
  const parentDay = await d.usage.parentToday(owner, now);
  // All testers (master code and every invite) also share ONE class budget, so adding invites never multiplies the tester total.
  const isTester = owner === "tester" || owner.startsWith("tester:");
  const classDay = isTester ? await d.usage.parentToday(TESTER_CLASS, now) : parentDay;
  if (!usage || !ipDay || !parentDay || !classDay) return fail(503, "global_limit"); // fail closed when a table is full of live keys
  if (classDay.turns >= LIMITS.dailyTurnsPerParent) return fail(429, "daily_limit");
  if (usage.turns >= LIMITS.dailyTurnsPerLearner || ipDay.turns >= LIMITS.dailyTurnsPerIp || parentDay.turns >= LIMITS.dailyTurnsPerParent) return fail(429, "daily_limit");
  const global = await d.usage.globalToday(now);
  if (global.turns >= LIMITS.dailyTurnsGlobal) return fail(503, "global_limit");

  // Sonnet needs ALL budgets: this learner's, this parent's (a verified id, so rotating learnerId must not help), this client address's and the deployment's.
  const hard = isHardTurn(r)
    && usage.hardTurns < LIMITS.dailyHardTurnsPerLearner
    && parentDay.hardTurns < LIMITS.dailyHardTurnsPerParent
    && classDay.hardTurns < LIMITS.dailyHardTurnsPerParent
    && ipDay.hardTurns < LIMITS.dailyHardTurnsPerIp
    && global.hardTurns < LIMITS.dailyHardTurnsGlobal;
  await d.usage.reserve(usage, hard);
  await d.usage.reserveIp(ip, now, hard);
  await d.usage.reserveParent(owner, now, hard);
  if (isTester) await d.usage.reserveParent(TESTER_CLASS, now, hard);
  await d.usage.reserveGlobal(now, hard);
  d.sessionTotals.add(sessionKey, now);

  const ctx = contextFor(r.world);
  // Who the lesson is for comes from the parent's own account. The browser only points at one of that parent's children.
  const child = kids ? pickChild(await kids, r.child) : null;
  // Progress for the parent area (founder, 12 Dec 2026): only for a signed-in family's own child, never a tester, never mid-trip.
  // The lesson row (time, place) is started now so it runs while the model answers. An answer or a game score is saved only
  // after the reply exists (below). Each wait has one deadline, so a slow database never holds the reply.
  const mark = d.progress && child && r.world !== "transit" ? { sessionId: r.sessionId, childId: child.id, teacher: r.teacher, world: r.world, tz: r.tz } : null;
  const bounded = (p: Promise<boolean>) => Promise.race([p.catch(() => false), new Promise<boolean>((res) => setTimeout(() => res(false), PROGRESS_WAIT_MS))]);
  const progressSaved = mark ? bounded(d.progress!(mark, {})) : null;
  const sensitive = isSensitiveRequest(r);
  const distress = isDistressRequest(r);
  // A goodbye gets a goodbye: no question, nothing new (founder, 12 Dec 2026). Never on a sensitive topic or for an upset child.
  const farewell = !sensitive && !distress && r.input.kind === "text" && isFarewell(r.input.text, child?.name);
  const stuck = !sensitive && !distress && !farewell && r.world !== "transit" && stuckTwice(r);
  // Story mode is offered for a typed or spoken question, a tapped suggestion and "Yes, tell me more", never in transit or on a sensitive topic.
  const storyOffered = !sensitive && r.world !== "transit" && (r.input.kind === "text" || r.input.kind === "choice" || r.input.kind === "more");
  const part: 1 | 2 = r.input.kind === "more" ? 2 : 1;
  const curriculum = r.input.kind === "text" ? await curriculumContext(r.input.text).catch(() => "") : "";
  // The model sometimes answers with actions only (no spoken sentence), or with a line the
  // narration guard drops. One automatic retry, with a firm reminder, beats falling back to the script.
  const REMIND = "\n\n(Reminder: your reply MUST include at least one short spoken sentence to the child, in the words a teacher would say out loud, before any tool calls.)";
  let reply: ReturnType<typeof buildReply> = null;
  let story: LearnStory | undefined;
  let storyScene = false;
  const rawQ = r.input.kind === "text" ? r.input.text : r.input.kind === "choice" ? r.input.label : r.input.kind === "more" ? r.input.topic : undefined;
  const lastChild = [...r.history].reverse().find((h) => h.role === "child")?.text;
  const qText = rawQ === undefined ? undefined : questionFor(rawQ, lastChild); // the story offer tap is judged together with the question it came from
  // Buttons need their question: if the first reply offers choices and asks nothing, it is asked once more with this note.
  const ASK_FIRST = "\n\n(Reminder: your last try offered choices without asking anything. If you offer choices, your LAST spoken sentence must be the question those choices answer, ending in a question mark. Otherwise offer no choices.)";
  const NEXT_STEP = "\n\n(Reminder: your last try was a dead end: it asked nothing and gave the child nothing to do. Say at most two short sentences, then end with ONE question about what the child sees or thinks, ending in a question mark, or give them something to tap or do.)";
  const REPEAT_GAME = "\n\n(Reminder: the game in your last try was already played with this child, so it was not shown. Start a DIFFERENT game with a new first question, or skip the game and ask one question instead.)";
  let remind = "";
  for (let attempt = 0; attempt < 2 && !reply; attempt++) {
    let up;
    try {
      up = await callAnthropic({
        fetchImpl: d.fetchImpl, apiKey: d.env.apiKey, model: modelFor(hard),
        system: buildSystem(r, curriculum, { sensitive, story: storyOffered, flavor: historyFlavor(r), child }), user: buildUserMessage(r) + (farewell ? FAREWELL_HINT : "") + (stuck ? STUCK_HINT : "") + (attempt ? remind || REMIND : ""), tools: storyOffered ? [...toolsFor(ctx), STORY_TOOL] : toolsFor(ctx),
      });
    } catch (e) {
      const err = e instanceof UpstreamError ? e : new UpstreamError("failed");
      d.log("upstream_error", { kind: err.kind, status: err.status ?? 0 });
      if (err.kind === "timeout") return fail(504, "upstream_timeout");
      if (err.kind === "busy") return fail(503, "upstream_busy", { "retry-after": "5" });
      return fail(502, "upstream_failed");
    }
    await d.usage.addTokens(usage, up.usage.input, up.usage.output);
    reply = buildReply(up.content, r.world, r.input, { sensitive, distress, played: r.played, gameTooEarly: gameTooEarly(r) });
    if (reply?.early) { d.log("game_too_early", { count: reply.early }); dropGameIntro(reply); } // a count only
    if (reply?.repeats) {
      d.log("game_repeat_dropped", { count: reply.repeats, attempt: attempt + 1 }); // a count only
      // The game was refused but its "Quick game!" line would stay (tester, 12 Dec 2026): ask once more, then drop that line.
      if (attempt === 0) { reply = null; remind = REPEAT_GAME; continue; }
      dropGameIntro(reply);
    }
    if (reply && !farewell && choicesLackQuestion(reply)) {
      d.log("choices_no_question", { attempt: attempt + 1 }); // a count only
      if (attempt === 0) { reply = null; remind = ASK_FIRST; continue; } // one more try (the loop is capped at two calls)
      dropChoices(reply); // still nothing asked: keep the words, never show mystery buttons
    }
    // Never a dead end: a reply that asks nothing and gives nothing to do is asked for once more; if it still ends on nothing, one short
    // question is added in code. Not for the mid-trip line (one line by design), nor a sensitive topic or an upset child (words first).
    if (reply && !farewell && !sensitive && !distress && !reply.careful && !reply.moderated && r.input.kind !== "transit_cruise" && lacksNextStep(reply) && !(storyOffered && Array.isArray(up.content) && up.content.some((b) => (b as { type?: unknown; name?: unknown })?.type === "tool_use" && (b as { name?: unknown }).name === STORY_TOOL.name))) { // a story card is its own next step
      d.log("no_next_step", { attempt: attempt + 1 }); // a count only
      if (attempt === 0) { reply = null; remind = NEXT_STEP; continue; }
      reply.segments.push({ say: NEXT_STEP_FALLBACK });
    }
    if (reply && storyOffered) {
      const hasScene = reply.segments.some((s) => s.actions?.some((a) => a.name === "showScene"));
      const x = extractLearnStory(up.content, { part, hasScene, question: qText });
      // A story whose spoken answer touches a war, disputed place, religion or politics is never played (the words alone still are).
      if (x.story && !reply.segments.some((s) => spokenSensitive(s.say, r.input.kind === "more" ? undefined : qText))) { story = x.story; storyScene = hasScene && x.story.beats.some((b) => b.visual === "scene"); }
      else { story = undefined; storyScene = false; if (x.refused || x.story) d.log("story_refused", { part }); }
      // Story observability, counts and enums only (never text): expected by the topic classifier, made, skipped by the model, or dropped by validation.
      const expected = r.input.kind === "more" || (qText !== undefined && r.input.kind === "text" && storyExpected(qText));
      if (expected) d.log("story_expected", { part });
      if (story) { d.log("story_made", { part, out: up.usage.output }); if (x.miss) d.log("era_miss", { ...x.miss }); if (x.miss) recordEraMiss(x.miss); }
      else if (x.called) d.log("story_dropped_invalid", { part, why: up.stopReason === "max_tokens" ? "cut_off_max_tokens" : (x.why ?? (x.story ? "spoken_answer_sensitive" : "unknown")), out: up.usage.output });
      else if (expected) d.log("story_expected_plain", { part, out: up.usage.output });
      // No story for a benign history or "how does it work" question: one tappable offer (never for a hard topic: `sensitive` already covers the question and the last 3 lines).
      if (!story && !sensitive && qText !== undefined && r.input.kind !== "more" && offerEligible(qText, reply.segments.map((s) => s.say).join(" ")) && !reply.segments.some((s) => s.actions?.some((a) => a.name === "offerChoices" || a.name === "askQuestion" || a.name === "showWidget" || a.name === "showThings" || a.name === "openWorld"))) {
        const seg = reply.segments[reply.segments.length - 1];
        seg.actions = [...(seg.actions ?? []), { name: "offerChoices", args: { choices: [{ id: "story_offer", label: OFFER_LABEL }] } }];
      }
    }
    if (!reply) {
      // Shape only (block types, stop reason, token count), never the child's words or the model's.
      const types = Array.isArray(up.content) ? up.content.slice(0, 8).map((x) => String((x as { type?: unknown })?.type ?? "?").slice(0, 16)).join(",") : "none";
      d.log("bad_model_output", { attempt: attempt + 1, model: hard ? 1 : 0, blocks: types, stop: up.stopReason ?? "?", out: up.usage.output });
    }
  }
  if (!reply) return fail(502, "bad_model_output");
  if (progressSaved && !(await progressSaved)) d.log("progress_not_saved", { kind: 1 }); // a count only; settled while the model was answering
  else if (mark) {
    const extra = progressExtra(r);
    if ((extra.answer || extra.game) && !(await bounded(d.progress!(mark, extra)))) d.log("progress_not_saved", { kind: 2 });
  }
  if (parentUsage && d.countTurn) { try { await d.countTurn(parentUsage); } catch { d.log("billing_count_error", { kind: 1 }); } }
  if (farewell && !reply.careful && !reply.moderated) { story = undefined; const cut = closeFarewell(reply, farewellLine(child?.name)); d.log("farewell", { cut }); } // a count only
  // If the shortening below takes away the reply's only next step, one short question is put back (the reply had one before, so no
  // new rule is applied to replies that were allowed to end without a question).
  const hadNext = !lacksNextStep(reply);
  // Shortening keeps the honest-AI and safety sentences by matching English words, so a lesson in another language is never shortened here.
  const english = !child?.language || child.language === "en";
  if (english && !sensitive && !distress && !story && !reply.careful && !reply.moderated) { const cut = trimReply(reply); if (cut) d.log("reply_trimmed", { count: cut }); } // the tutor talks less: a count only
  if (hadNext && lacksNextStep(reply) && !farewell && !sensitive && !distress && !story && !reply.careful && !reply.moderated) reply.segments.push({ say: NEXT_STEP_FALLBACK });
  if (reply.dropped) d.log("dropped_parts", { count: reply.dropped });
  if (reply.moderated) d.log("moderated", { count: reply.moderated }); // a count only, never the text
  if (story) {
    // The story is the question: no second question, widget or trip beside it, and no picture unless a beat uses it.
    const keep = (a: { name: string }) => !(a.name === "askQuestion" || a.name === "offerChoices" || a.name === "showWidget" || a.name === "showThings" || a.name === "setWeather" || a.name === "playGame" || a.name === "openWorld" || (a.name === "showScene" && !storyScene));
    for (const s of reply.segments) if (s.actions) { s.actions = s.actions.filter(keep); if (!s.actions.length) delete s.actions; }
    d.log("story", { part, beats: story.beats.length, pause: story.pause ? 1 : 0, check: story.check ? 1 : 0 }); // counts only
  }
  // The show table: which things had no picture (object names the tutor chose; the names of this parent's children are skipped). After the story filter, so a dropped table is not counted. Counted for /admin.
  try {
    const gaps: string[] = [];
    for (const s of reply.segments) for (const a of s.actions ?? []) if (a.name === "showThings") { const k = parseKit(a.args); if (k.ok) gaps.push(...kitGaps(k.spec)); }
    if (gaps.length) { d.log("kit_gap", { count: gaps.length }); d.noteGaps?.(gaps, (kids ? await kids : []).flatMap((c) => c.name.split(" "))); }
    // Worlds to build next: a topic the tutor said no world shows yet (wishWorld, never sent to the browser). Not on sensitive turns.
    if (reply.wishes.length && !sensitive) { d.log("world_gap", { count: reply.wishes.length }); d.noteWorldGaps?.(reply.wishes, (kids ? await kids : []).flatMap((c) => c.name.split(" "))); }
  } catch { /* never breaks a lesson */ }
  const body: BrainResponse = { segments: reply.segments, ...(story ? { story } : {}), model: hard ? "hard" : "default" };
  if (activeNoted) await activeNoted; // already settled in practice; bounded by its own short deadline
  return new Response(JSON.stringify(body), { status: 200, headers: HEADERS });
}


/**
 * Explain first, then quiz (founder, 12 Dec 2026): a quick game only after the tutor has explained the idea in at least two replies
 * since the child last asked something NEW, unless the child asked to play. Counted from the turns the app sends (the history).
 * "What is it again?", "huh?" and "not sure" are not new questions (practice, 12 Dec: they kept resetting the count, so no game ever came).
 */
/** A whole line that only asks the tutor to say it again, or says the child is unsure. A line that goes on to ask something real is a new question. */
const ASKS_AGAIN = /^\W*(sorry\W+|um+\W+|uh+\W+)?(what|huh|pardon|come again|again( please)?|(can|could) you (say|repeat) (that|it)( again)?|say (that|it) again|repeat( that| it)?( please)?|what did you say|what (is|was) (it|that)( again)?|i (didn'?t|did not) (hear|get|understand|catch)( (that|it|you))?|(i'?m |i am )?not sure( really)?|i (don'?t|do not) know)\W*$/i;
/** "I'm not sure", "I don't know", "no idea", a shrug: the child is stuck on the lesson (English and Filipino; short lines only). */
const NOT_SURE = /^\W*(um+\W+|uh+\W+|hmm+\W+|sorry\W+)*(i('?m| am)? ?(still )?(not (so |too |really )?sure|unsure|confused)|(i )?(really )?(do ?n'?t|dont|do not) (know|get it|understand)( it| that| this)?|dunno|idk|no idea|not sure|no clue|hindi ko alam|di ko alam|ewan( ko)?|hindi ko gets)\W*(leo|mia|sorry|po)?\W*$/i;
export const notSure = (t: string) => t.length <= 60 && NOT_SURE.test(t.trim());
/**
 * Words that mean this may NOT be about the lesson (reviewer, 12 Dec 2026: after "my uncle touches me" a child who then says
 * "I don't know" twice must never be offered a game). The sensitive and distress gates do not cover these. A brake, not a classifier:
 * any of these anywhere in the child's recent lines, or a tutor line that sent the child to a grown-up, switches the stuck rule off.
 */
const DANGER_WORDS = /\b(hurt\w*|kill\w*|die|dying|died|dead|death|suicid\w*|touch\w*|hit|hits|hitting|beat\w*|punch\w*|kick\w*|slap\w*|follow\w*|stranger\w*|secret\w*|pills?|medicine|bleed\w*|blood|lost|run(ning)? away|ran away|hate myself|hate my life|not be here|unsafe|danger\w*|emergency|police|knife|gun|abus\w*|bull(y|ied|ies|ying)|scared|afraid|alone|hungry|no food|naked|photos?|pictures? of me|online|meet (me|him|her|them)|cry\w*|sad|sakit|masakit|takot|natatakot|patay|mamatay|sinaktan|sinasaktan|hinipuan|hinahawakan)\b/i;
const SENT_TO_GROWN_UP = /grown-?up/i;
const lessonOnly = (r: { input: { kind: string; text?: string }; history: { role: string; text: string }[] }): boolean => {
  const kid = r.history.filter((h) => h.role === "child").map((h) => h.text);
  if (r.input.kind === "text") kid.push(r.input.text ?? "");
  if (kid.some((t) => DANGER_WORDS.test(t))) return false;
  const tutor = r.history.filter((h) => h.role === "teacher");
  return !tutor.slice(-2).some((h) => SENT_TO_GROWN_UP.test(h.text));
};
/**
 * Stuck twice in a row (founder, 12 Dec 2026: "answering him I'm not sure, Leo should've suggested already okay let's play a game
 * to make this easier"): this turn and the child's line before it are both "not sure", and nothing in the recent lines suggests
 * the child is in trouble. A rule in code, so it does not hang on the model remembering.
 */
export function stuckTwice(r: { input: { kind: string; text?: string }; history: { role: string; text: string }[] }): boolean {
  if (r.input.kind !== "text" || !notSure(r.input.text ?? "")) return false;
  const kid = r.history.filter((h) => h.role === "child");
  return kid.length > 0 && notSure(kid[kid.length - 1].text) && lessonOnly(r);
}
export const STUCK_HINT = "\n\nSTUCK (turn note): only if this is about the lesson. If the child told you about DANGER or is upset, ignore this note and follow the DANGER or HURT FEELINGS rule. Otherwise: the child has said they are not sure twice in a row. Do NOT give another hint and do NOT ask the same question again. Say one warm sentence like \"That's okay! Let's make this easier with a quick game.\" and start ONE quick game (playGame) with 3 very easy questions on the same idea, the first one answering the thing they were stuck on. If no game fits, show it with something to tap or see instead, and tell them the answer plainly first.";
export const asksAgain = (t: string) => t.length <= 60 && ASKS_AGAIN.test(t);
const newQuestion = (t: string) => /\?\s*$/.test(t) && !asksAgain(t);
export function gameTooEarly(r: { input: { kind: string; text?: string }; history: { role: string; text: string }[] }): boolean {
  const said = r.input.kind === "text" ? r.input.text ?? "" : "";
  if (/\b(game|games|quiz|play|test me)\b/i.test(said)) return false;
  if (stuckTwice(r)) return false; // stuck twice: the game IS the help
  if (r.input.kind === "text" && newQuestion(said)) return true; // a new question right now: explain it first
  let tutor = 0;
  for (let i = r.history.length - 1; i >= 0; i--) {
    const h = r.history[i];
    if (h.role === "child" && newQuestion(h.text)) break;
    if (h.role === "teacher") tutor++;
  }
  return tutor < 2;
}

/**
 * What this turn adds to the child's record. Right or wrong is judged on the server from our own question bank (never from the
 * model). The app (the browser) reports which card was tapped, how many misses came before (`hintsUsed`) and a game's score, so
 * those are the family's own device's word, not proof: a first miss is a hint and a retry (not recorded); a hit or a second miss
 * is recorded. A card answered again in the same lesson is not saved twice (record.ts).
 */
/** The longest a reply may wait for one progress write. The lesson row is written while the model answers; an answer or a game score is written after the reply exists, so those turns can wait this long once more. */
export const PROGRESS_WAIT_MS = 3000;

export function progressExtra(r: { world: string; hintsUsed: number; input: { kind: string; questionId?: string; optionId?: string; game?: string; score?: number; total?: number } }): { answer?: { skill: string; questionId: string; answerId: string; correct: boolean; hintsUsed: number }; game?: { kind: "quiz" | "true_false" | "odd_one_out" | "match"; score: number; total: number } } {
  const i = r.input;
  if (i.kind === "answer" && r.world !== "transit" && typeof i.questionId === "string" && typeof i.optionId === "string") {
    const bank = WORLDS[r.world as WorldId]?.questions ?? {};
    const q = Object.hasOwn(bank, i.questionId) ? bank[i.questionId] : undefined;
    const opt = q?.options.find((o) => o.id === i.optionId);
    if (!q || !opt || (!opt.correct && r.hintsUsed === 0)) return {};
    return { answer: { skill: q.skill, questionId: q.id, answerId: opt.id, correct: opt.correct, hintsUsed: r.hintsUsed } };
  }
  if (i.kind === "game" && typeof i.score === "number" && typeof i.total === "number" && typeof i.game === "string") {
    return { game: { kind: i.game as "quiz", score: i.score, total: i.total } };
  }
  return {};
}
