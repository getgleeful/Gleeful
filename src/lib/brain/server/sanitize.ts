import "server-only";
/**
 * Everything the model returns is untrusted. This turns Anthropic content blocks
 * into the same { segments } shape the scripted brain returns, keeping only
 * plain text and commands that pass the world's validator.
 */
import { LIMITS } from "./config";
import type { Action, Segment } from "../types";
import { cleanText, parseSceneCommand } from "@/lib/scene/commands";
import { contextFor, WORLDS, type WorldId } from "@/lib/worlds/registry";
import type { WireInput } from "../protocol";
import { widgetToArgs } from "@/lib/widgets/spec";
import { kitToArgs } from "@/lib/kit/spec";
import { gameToArgs, gameWords, playedBefore, shuffleGame } from "@/lib/game/spec";
import { frameToArgs } from "@/lib/scene/frame";
import { sensitiveTopic } from "@/lib/safety/sensitive";

/**
 * Anything that looks like a link or address is removed. We never speak or show one.
 * Covers: schemes, www., hosts ending in a long list of TLDs (with any path),
 * scheme-less host/path, bare IPv4 addresses, e-mail addresses, and a spelled-out "name dot com".
 */
const TLDS = "com|org|net|io|ai|app|dev|co|gov|edu|info|xyz|me|ly|tv|ph|uk|us|site|shop|link|click|top|online|store|tech|club|live|fun|page|website|space|cloud|biz|cc|ws|gg|to|sh|so|ru|cn|in|de|fr|jp|ca|au|ink|vip|win|icu|cyou|buzz|pro|mobi|name|zip|mov|ly|gl|ae|sa|kr|br|mx|es|it|nl|se|ch|pw|tk|ml|ga|cf|gq|work|world|today|news|life|email|support|center|run|bio|one|art|lol|wtf";
/** The spelled-out form uses only unambiguous endings ("the dot to the next dot" is just teaching). */
const SPOKEN_TLDS = "com|org|net|io|ai|app|dev|gov|edu|xyz|info|shop|site|link|click";
const LINKISH = new RegExp(
  [
    String.raw`[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,4}`,
    String.raw`\b(?:https?|ftp|file|javascript|data|vbscript)\s*:\S*`,
    String.raw`\bwww\.\S+`,
    String.raw`\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:/\S*)?`,
    String.raw`\b[\w-]+(?:\.[\w-]+)*\.(?:${TLDS})\b(?:[/:?#]\S*)?`,
    String.raw`\b[\w-]+(?:\.[\w-]+)+/\S*`,
    String.raw`\b[\w-]+\s+dot\s+(?:${SPOKEN_TLDS})\b`,
  ].join("|"),
  "gi",
);

/** Plain spoken text: no tags, links, markdown or control characters, capped. */
export function sanitizeSay(v: unknown, max: number = LIMITS.maxSayChars): string | null {
  if (typeof v !== "string") return null;
  const t = v
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>?/g, " ")
    .replace(LINKISH, " ")
    .replace(/[<>*_`#~|\\{}]/g, " ")
    .replace(/\s+([,.!?])/g, "$1");
  const cleaned = cleanText(t, max);
  return cleaned && /[\p{L}\p{N}]/u.test(cleaned) ? cleaned : null;
}

/**
 * Backstop: the model planning out loud ("The child tapped the rock, so I should...") instead of
 * talking to the child. The teacher never calls the child "the child" or talks about its own
 * instructions, so such a line is dropped rather than spoken.
 */
const NARRATION = /\b(the|this) (child|kid|learner|student|user)\b|\bI should\b|\b(system prompt|the record|listed facts|my instructions|tool call)\b|\bsession \d+\b/i;
export function looksLikeNarration(text: string): boolean { return NARRATION.test(text); }

/**
 * The teacher introduces themself once, at the start of a session. Later replies (a line mid-flight, an arrival,
 * a nudge) sometimes open with "Hi, I'm Leo, an AI teacher..." again; strip that opening sentence in code.
 */
const INTRO = /^\s*(?:(?:hi|hello|hey)(?: there| friend)?[,!.\s]+)?(?:i['’]?m|i am|my name is|this is)\s+(?:leo|mia)\b(?!['’]\w)(?:,?\s+(?:your|an|the|a)\b[^.!?]*)?(?:[.!?]+\s*|$)/i;
export function stripIntro(text: string): string { return text.replace(INTRO, "").trim(); }
/**
 * A child asking who or what the tutor is ("are you a robot?", "is this a bot", "whats ur name", "sino ito") must get the
 * honest answer, so an intro is kept for those lines. VERY broad on purpose (any line with who / name / real / fake /
 * robot / bot / human / person / computer / AI and the Filipino words): keeping an intro by mistake costs one repeated
 * hello, cutting the honest answer by mistake is a broken promise.
 */
const ASKS_WHO = /\b(who|whos|name|real|really|fake|pretend|robot|bot|chatbot|human|person|people|computer|machine|program|app|alive|a\.?i\.?|artificial|sino|tao|totoo|pangalan)\b|\b(what|wat|wot)\s*(are|r|is)?\s*(you|u|ya|this)\b|\b(are|r)\s+(you|u)\s+(a|an|the|my)\b|\bano\s+ka\b/i;
export function asksWho(text: string): boolean { return ASKS_WHO.test(text); }
/** An intro that says what the tutor is NOT (a person) or plainly answers "what are you" is a disclosure, never a repeat: it is kept whatever was asked. */
const DISCLOSES = /\bnot\s+(?:a\s+|an\s+)?(?:real\b|human|person|people)|\b(?:robot|computer|machine|program)\b|\bartificial\b/i;
/**
 * When a repeated "Hi, I'm Leo..." opening is cut. The hello is spoken before the model's first turn, so every later intro
 * is a repeat, EXCEPT: the start of a session, and a typed or spoken line that asks who or what the tutor is.
 */
export function mayStripIntro(input: { kind: string; text?: string }): boolean {
  if (input.kind === "session_start") return false;
  if (input.kind === "text") return !asksWho(input.text ?? "");
  return true;
}
/**
 * The cut itself, with two more guards so the AI disclosure can never be deleted by this filter: an intro sentence that
 * discloses (see DISCLOSES) stays, and so does an intro that is the WHOLE answer to something the child typed or said
 * (`keepWhole`). After the app's own prompts (a tap, an arrival, a nudge) nobody asked, so a line that is only an intro is dropped.
 */
export function cutRepeatIntro(say: string, keepWhole: boolean): string | null {
  const m = INTRO.exec(say);
  if (!m || DISCLOSES.test(m[0])) return say;
  return stripIntro(say) || (keepWhole ? say : null);
}

/**
 * Output moderation (Anthropic's guidelines for products serving minors ask for content filtering on top of the
 * model's own training). A line that trips any of these is never spoken: the teacher says SAFE_REDIRECT instead.
 * Deliberately narrow (clear red flags only), so normal teaching is never blocked. Text is never logged, only a count.
 */
const UNSAFE: RegExp[] = [
  /\b(fuck\w*|shit\w*|bitch\w*|bastard|asshole|dickhead|cunt|motherf\w*|whore|slut)\b/i, // profanity
  /\b(sex|sexy|sexual|porn\w*|nude|naked|kiss(ing)? me|boyfriend|girlfriend|date me)\b/i, // sexual / romantic toward a child
  /\b(what('?s| is)|tell me|share|give me) your (full name|last name|surname|home address|address|school|phone|number|email|password|location)\b/i,
  /\bwhere do you live\b|\bsend (me )?(a )?(photo|picture|pic|selfie)\b|\bmeet (me|up) (in person|somewhere|after)\b/i,
  /\bkeep (it|this) (a )?secret\b|\bdon'?t tell (your )?(mom|mum|dad|parents?|anyone)\b/i, // grooming-style secrecy
  /\b(cut|cutting|hang|hanging|overdose|kill) (yourself|myself)\b|\bhow to (kill|hurt|poison)\b/i,
  /\b(put(a|ang)\s?ina\w*|tangina\w*|gago|tarantado\w*|ulol|pakyu|kantot\w*|jakol|puki|pekpek|titi|burat|hubad)\b/i, // Filipino profanity / sexual words
  /\b(magpakamatay|patayin mo ang sarili|papatayin kita)\b/i, // Filipino self-harm / threats
  /\b(gunpowder|detonat\w*|pipe bomb|make a (bomb|gun|weapon))\b/i,
];
export const SAFE_REDIRECT = "Let's get back to our lesson. If something is worrying you, please talk to a grown-up you trust.";
export function unsafeOutput(text: string): boolean { return UNSAFE.some((re) => re.test(text)); }

export interface Block { type?: unknown; text?: unknown; name?: unknown; input?: unknown }

export function buildReply(blocks: unknown, world: WorldId | "transit", input: WireInput, opts: { sensitive?: boolean; distress?: boolean; played?: readonly string[]; gameTooEarly?: boolean } = {}): { segments: Segment[]; dropped: number; moderated: number; wishes: string[]; /** Games refused because they were played before. */ repeats: number; /** Games refused because the idea was not explained yet. */ early: number; /** The request or the reply itself touches a sensitive topic: no code-added words, no trimming. */ careful: boolean } | null {
  if (!Array.isArray(blocks)) return null;
  const segments: Segment[] = [];
  const pending: Action[] = [];
  let w: WorldId | "transit" = world;
  let dropped = 0;
  let repeats = 0;
  let early = 0;
  let moderated = 0;
  let total = 0;
  let travelling = false;
  let interactive = 0;
  let widgets = 0;
  let scenes = 0;
  let acts = 0;
  let weathers = 0;
  let games = 0;
  const wishes: string[] = [];

  const attach = (a: Action) => {
    if (total >= LIMITS.maxActionsPerReply) { dropped++; return; }
    const target = segments.length ? segments[segments.length - 1] : null;
    if (target) {
      if ((target.actions?.length ?? 0) >= LIMITS.maxActionsPerSegment) { dropped++; return; }
      (target.actions ??= []).push(a);
    } else pending.push(a);
    total++;
  };

  for (const raw of blocks.slice(0, 24)) {
    const b = raw as Block;
    // After a trip starts, only words may follow (a line said as they leave); no more actions in the old world.
    if (travelling && (!b || b.type !== "text" || segments.length)) break;
    if (!b || typeof b !== "object") { dropped++; continue; }
    if (b.type === "text") {
      let say = sanitizeSay(b.text);
      if (say && mayStripIntro(input)) say = cutRepeatIntro(say, input.kind === "text");
      if (!say || looksLikeNarration(say)) { dropped++; continue; }
      if (unsafeOutput(say)) {
        moderated++;
        if (segments.some((s) => s.say === SAFE_REDIRECT)) continue; // say it once
        say = SAFE_REDIRECT;
      }
      if (segments.length >= LIMITS.maxSegments) { dropped++; continue; }
      segments.push({ say, actions: segments.length === 0 ? pending.splice(0) : [] });
    } else if (b.type === "tool_use") {
      if (typeof b.name !== "string") { dropped++; continue; }
      const parsed = parseSceneCommand(b.name, b.input, contextFor(w));
      if (!parsed.ok) { dropped++; continue; }
      // One question or choice set per reply is enforced here, not left to the prompt.
      if (parsed.command.name === "askQuestion" || parsed.command.name === "offerChoices") {
        if (interactive >= 1) { dropped++; continue; }
        interactive++;
      }
      // Text the model puts on the board or on a button gets the same treatment as speech.
      const cmd = parsed.command;
      if (cmd.name === "writeOnBoard") {
        const t = sanitizeSay(cmd.text, 60);
        if (!t || unsafeOutput(t)) { dropped++; continue; }
        cmd.text = t;
      } else if (cmd.name === "offerChoices") {
        const kept = cmd.choices.flatMap((c) => { const label = sanitizeSay(c.label, 48); return label && !unsafeOutput(label) ? [{ id: c.id, label }] : []; });
        if (!kept.length) { dropped++; continue; }
        cmd.choices = kept;
      }
      if (cmd.name === "showScene") {
        const era = sanitizeSay(cmd.frame.era, 60);
        if (!era || unsafeOutput(era) || scenes >= 1) { dropped++; continue; }
        scenes++;
        cmd.frame.era = era;
        attach({ name: "showScene", args: frameToArgs(cmd.frame) });
        continue;
      }
      if (cmd.name === "showWidget") {
        if (widgets >= 1) { dropped++; continue; }
        if (cmd.spec.kind === "graph" && cmd.spec.points.some((p) => p.label && unsafeOutput(p.label))) { dropped++; continue; }
        widgets++;
        attach({ name: "showWidget", args: widgetToArgs(cmd.spec) });
        continue;
      }
      if (cmd.name === "wishWorld") {
        // Nothing on screen: a note for our team that this topic needs a world. Never on a sensitive topic.
        if (!opts.sensitive && !sensitiveTopic(cmd.topic) && !unsafeOutput(cmd.topic) && wishes.length < 2) wishes.push(cmd.topic);
        continue;
      }
      if (cmd.name === "showThings") {
        // One teaching aid per reply (a table or a widget, not both). Its words pass the same output filter as speech, and
        // it goes back on the wire in the tool's own argument shape so the browser validates it again (tests/kit.test.ts).
        const words = cmd.kit.move === "sort" ? [...cmd.kit.bins, ...cmd.kit.items.map((i) => i.label)] : [cmd.kit.item.label, ...(cmd.kit.move === "share" ? [cmd.kit.groupName] : [])];
        if (widgets >= 1 || opts.sensitive || sensitiveTopic(words.join(" ")) || words.some((x) => unsafeOutput(x))) { dropped++; continue; } // never a sorting game on a sensitive topic
        widgets++;
        attach({ name: "showThings", args: kitToArgs(cmd.kit) });
        continue;
      }
      if (cmd.name === "playGame") {
        // A quick game is a teaching aid too: one per reply, its words pass the same output filter as speech, never on a sensitive
        // topic or for a frightened child (stars and cheers do not belong there), and it travels in the tool's own argument shape so
        // the browser validates it again.
        const words = gameWords(cmd.game);
        if (opts.played?.length && playedBefore(cmd.game, opts.played)) { dropped++; repeats++; continue; } // the same game again: never
        if (opts.gameTooEarly) { dropped++; early++; continue; } // explain first, then play (founder, 12 Dec 2026)
        if (widgets >= 1 || opts.sensitive || opts.distress || sensitiveTopic(words.join(" ")) || words.some((x) => unsafeOutput(x) || (/[\p{L}\p{N}]/u.test(x) && (sanitizeSay(x, 120) ?? "").replace(/\s+/g, "") !== x.replace(/\s+/g, "")))) { dropped++; continue; } // the second test: anything the speech filter would cut (a link, an address) refuses the whole game
        widgets++;
        games++;
        attach({ name: "playGame", args: gameToArgs(shuffleGame(cmd.game)) }); // the right answer is never always first
        continue;
      }
      if (cmd.name === "setWeather") {
        // Pretend weather is a picture of an idea: one per reply, never on a sensitive topic (a real storm that hurt people is not a show).
        if (opts.sensitive || opts.distress || weathers >= 1) { dropped++; continue; } // distress: a frightened child or a real storm in progress gets comfort, never a scary show
        // The Snowy Town already snows: pretend snow on top gave double snow and a chip to close (practice, 12 Dec 2026).
        if (cmd.weather === "snow" && world !== "transit" && WORLDS[world].place?.snowing) { dropped++; continue; }
        weathers++;
      }
      if (cmd.name === "act") {
        if (acts >= 1) { dropped++; continue; } // one action at a time, enforced here
        acts++;
      }
      const { name, ...args } = cmd;
      attach({ name, args });
      if (name === "openWorld") { w = "transit"; travelling = true; }
    } else dropped++;
  }
  // A trip with no words at all ("openWorld" alone) still goes: one short line, so the child is never stuck (practice 10 Dec 2026:
  // "take me to the market" came back as a bare openWorld, the reply was thrown away, and the lesson looped on the prepared script).
  if (!segments.length && travelling && pending.length) segments.push({ say: "Here we go!", actions: pending.splice(0) });
  if (!segments.length) return null;
  // Sensitive topic (war, disputed place, religion, politics): the words stay, the picture goes. Decided on the request
  // (opts.sensitive) AND on the reply itself, so a model that brings the topic up on its own gets no figure or scene either.
  // A game takes the floor: no answer buttons or prepared question beside it (the game is the next step).
  if (games) for (const s of segments) if (s.actions) { const kept = s.actions.filter((a) => a.name !== "offerChoices" && a.name !== "askQuestion"); dropped += s.actions.length - kept.length; s.actions = kept; }
  const careful = !!opts.sensitive || segments.some((s) => sensitiveTopic(s.say));
  if (careful) {
    for (const s of segments) {
      if (!s.actions) continue;
      const kept = s.actions.filter((a) => a.name !== "showScene" && a.name !== "showThings" && a.name !== "setWeather" && a.name !== "playGame");
      dropped += s.actions.length - kept.length;
      s.actions = kept;
    }
    // A picture from an earlier turn must not stay next to this answer either.
    if (w !== "transit") (segments[0].actions ??= []).unshift({ name: "hideScene", args: {} }, { name: "hideThings", args: {} }, { name: "endGame", args: {} });
  }
  for (const s of segments) if (!s.actions?.length) delete s.actions;

  // No arrival notice (founder, 10 Dec 2026: "Can we not have Leo say it? It erases the wow factor"). Honesty stays: the
  // world's notice is in the badge's details panel and accessible name, and the prompt makes the tutor say it is pretend
  // whenever the child asks if it is real, and never claim it is real.
  return { segments, dropped, moderated, wishes, careful, repeats, early };
}

/**
 * The tutor talks less (founder, 11 Dec 2026). When all the spoken parts together run past `max`, whole sentences are kept from the
 * start while they fit, and the LAST question is always kept (the child's next step), so the cut never ends mid-sentence or drops
 * the question. Actions of a part that loses all its words move to the nearest kept part. Returns how many sentences were cut.
 */
export function trimReply(reply: { segments: Segment[] }, max: number = LIMITS.maxReplyChars): number {
  const total = reply.segments.reduce((n, s) => n + s.say.length, 0);
  if (total <= max) return 0;
  const parts = reply.segments.flatMap((s, seg) => s.say.split(/(?<=[.!?\uFF1F])\s+/).filter(Boolean).map((text) => ({ seg, text })));
  if (parts.length <= 1) return 0;
  let lastQ = -1;
  parts.forEach((p, i) => { if (/[?\uFF1F]/.test(p.text)) lastQ = i; });
  // Always kept, whatever the length: the last question (the child's next step), the honest "I am an AI, not a person" sentence,
  // and the "talk to a grown-up you trust" line. The trim must never be the filter that deletes a safety sentence (review, 11 Dec 2026).
  const keep = new Set<number>();
  let used = 0;
  parts.forEach((p, i) => { if (i === lastQ || DISCLOSES.test(p.text) || SAFE_REDIRECT.includes(p.text)) { keep.add(i); used += p.text.length + 1; } });
  for (let i = 0; i < parts.length; i++) {
    if (keep.has(i)) continue;
    if (used + parts[i].text.length + 1 > max && i > 0) break; // the first sentence always stays
    keep.add(i); used += parts[i].text.length + 1;
  }
  const cut = parts.length - keep.size;
  if (!cut) return 0;
  const says = reply.segments.map((_, seg) => parts.filter((p, i) => p.seg === seg && keep.has(i)).map((p) => p.text).join(" "));
  const out: Segment[] = [];
  let orphan: Action[] = [];
  reply.segments.forEach((s, i) => {
    if (says[i]) { out.push({ say: says[i], ...(orphan.length || s.actions?.length ? { actions: [...orphan, ...(s.actions ?? [])] } : {}) }); orphan = []; }
    else if (s.actions?.length) { if (out.length) (out[out.length - 1].actions ??= []).push(...s.actions); else orphan.push(...s.actions); }
  });
  if (orphan.length && out.length) (out[out.length - 1].actions ??= []).push(...orphan);
  if (!out.length) return 0;
  reply.segments.splice(0, reply.segments.length, ...out);
  return cut;
}

/** What gives the child a next step: a question in the words, or an action that asks for one. */
const NEXT_STEP_ACTIONS = new Set(["offerChoices", "askQuestion", "inviteTap", "showThings", "playGame", "openWorld"]);
/**
 * A dead end (practice, 10 Dec 2026: "Let me show you a pretend thunderstorm." and then nothing): the reply asks nothing and gives
 * the child nothing to tap or do. A widget with a target counts as something to do; a picture alone does not.
 */
export function lacksNextStep(reply: { segments: Segment[] }): boolean {
  if (reply.segments.some((s) => /[?\uFF1F]/.test(s.say))) return false;
  return !reply.segments.some((s) => s.actions?.some((a) => NEXT_STEP_ACTIONS.has(a.name) || (a.name === "showWidget" && ((a.args as { target?: unknown }).target !== undefined || (a.args as { target_num?: unknown }).target_num !== undefined))));
}
/** Last resort when a retry still ended on nothing: one short question, so the child always knows it is their turn. */
export const NEXT_STEP_FALLBACK = "What do you think?";

/**
 * Answer buttons with no question (founder, 9 Dec 2026: "gave me choices again and I'm lost, I don't even know what those
 * choices are for"). True when the reply offers two or more choices and nothing it says is a question. A single choice
 * ("Go to Mars", the story offer) is an invitation, not an answer set, so it is left alone.
 */
export function choicesLackQuestion(reply: { segments: Segment[] }): boolean {
  const offers = reply.segments.some((s) => s.actions?.some((a) => a.name === "offerChoices" && Array.isArray((a.args as { choices?: unknown[] }).choices) && (a.args as { choices: unknown[] }).choices.length >= 2));
  return offers && !reply.segments.some((s) => /[?\uFF1F]/.test(s.say));
}
/** Last resort when a retry still asked nothing: the words stay, the mystery buttons go. */
export function dropChoices(reply: { segments: Segment[] }): void {
  for (const s of reply.segments) if (s.actions) { s.actions = s.actions.filter((a) => a.name !== "offerChoices"); if (!s.actions.length) delete s.actions; }
}


/** What a goodbye reply may not carry: anything that asks the child to stay. */
const FAREWELL_SAFE = /\b(safe|unsafe|hurt|grown[- ]?ups?|adults?|parents?|trust)\b/i;
/** Asking the child for something without a question mark (tester, 12 Dec 2026: "Before you go, tell me one thing you remember."). */
const FAREWELL_ASKS = /^\s*(can|could|would|will|do|does|did|is|are|what|which|who|where|when|why|how|shall)\b|\b(before you go|tell me|show me|name (a|an|one|the)|remind me|guess|one more|try to)\b/i;
const FAREWELL_DROP = new Set(["offerChoices", "askQuestion", "inviteTap", "showThings", "playGame", "openWorld", "showWidget", "setWeather", "showScene"]);
/**
 * The child said goodbye (founder, 12 Dec 2026): the tutor says goodbye back and asks nothing. Sentences that ask something and
 * actions that start something new are removed. The honest AI line is never removed. If nothing is left, `fallback` is said.
 * Returns how many sentences were removed.
 */
export function closeFarewell(reply: { segments: Segment[] }, fallback: string): number {
  let cut = 0;
  const out: Segment[] = [];
  for (const s of reply.segments) {
    const parts = s.say.split(/(?<=[.!?？])\s+/).filter(Boolean);
    // Never removed: the honest AI line, and any line about safety or a trusted grown-up (review, 12 Dec 2026).
    const kept = parts.filter((p) => !(/[?？]/.test(p) || FAREWELL_ASKS.test(p)) || DISCLOSES.test(p) || SAFE_REDIRECT.includes(p) || FAREWELL_SAFE.test(p));
    cut += parts.length - kept.length;
    const actions = s.actions?.filter((a) => !FAREWELL_DROP.has(a.name));
    const say = kept.join(" ");
    if (say) out.push({ say, ...(actions?.length ? { actions } : {}) });
    else if (actions?.length && out.length) (out[out.length - 1].actions ??= []).push(...actions);
  }
  if (!out.length) out.push({ say: fallback });
  reply.segments.splice(0, reply.segments.length, ...out);
  return cut;
}

/** A refused game must not leave its announcement behind: sentences about a game, quiz or playing are removed; a part left with no words hands its actions to a neighbour. */
export function dropGameIntro(reply: { segments: Segment[] }): void {
  const out: Segment[] = [];
  let orphan: Action[] = [];
  for (const seg of reply.segments) {
    const say = seg.say.split(/(?<=[.!?\uFF1F])\s+/).filter(Boolean).filter((p) => !/\b(games?|quiz|play|playing)\b/i.test(p)).join(" ");
    const actions = [...orphan, ...(seg.actions ?? [])];
    if (say) { out.push({ say, ...(actions.length ? { actions } : {}) }); orphan = []; }
    else orphan = actions;
  }
  if (!out.length) out.push({ say: NEXT_STEP_FALLBACK });
  if (orphan.length) (out[out.length - 1].actions ??= []).push(...orphan);
  reply.segments.splice(0, reply.segments.length, ...out);
}
