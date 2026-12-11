/**
 * Quick games (founder, 10 Dec 2026: "Leo/Mia creating like a quick interactive quiz/game during live sessions to keep kids engaged").
 * The tutor picks ONE of a few game types we built and tested, and fills in only the content (short plain words and which answer is
 * right) through the validated `playGame` command. Pure data and pure functions, safe on the client and the server. Nothing the
 * model writes is executed: every text is cut to a short plain string, every index is range-checked, and the app (not the model)
 * runs the game, marks each answer from the tutor's own spec and reports the score once at the end, as one normal turn.
 *
 *  - quiz:        2 to 4 questions, each with 2 to 4 answers, one right.
 *  - true_false:  3 to 5 statements, each true or false.
 *  - odd_one_out: 2 to 4 rounds, each a set of 3 or 4 things where one does not belong.
 *  - match:       3 or 4 pairs to join (word and meaning, sum and answer, animal and home).
 */
export const GAME_KINDS = ["quiz", "true_false", "odd_one_out", "match"] as const;
export type GameKind = (typeof GAME_KINDS)[number];

export const GAME_LIMITS = { title: 40, question: 90, option: 36, statement: 90, pair: 28, rounds: 4, statements: 5, options: 4, pairs: 4 } as const;

export interface GameRound { q: string; options: string[]; answer: number }
export type GameSpec =
  | { kind: "quiz" | "true_false" | "odd_one_out"; title: string; rounds: GameRound[] }
  | { kind: "match"; title: string; pairs: { a: string; b: string }[] };

export const GAME_LABEL: Record<GameKind, string> = { quiz: "Quick quiz", true_false: "True or false?", odd_one_out: "Odd one out", match: "Match the pairs" };
export const ODD_QUESTION = "Which one does not belong?";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
/** Short plain words: letters, digits, spaces and a little punctuation and maths. No tags, links, emoji or control characters. */
export function gameText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return Array.from(v.replace(/[^\p{L}\p{N} ,.()'!?+=:;×÷/%°$-]/gu, " ").replace(/\s+/g, " ").trim()).slice(0, max).join("").trim();
}
const distinct = (xs: string[]) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length;

export type GameParse = { ok: true; spec: GameSpec } | { ok: false; error: string };
const err = (error: string): GameParse => ({ ok: false, error });

/** Validate the arguments of playGame. Unknown keys are ignored; anything out of range is refused (never repaired into a different game). */
export function parseGame(args: unknown): GameParse {
  if (!isObj(args)) return err("arguments must be an object");
  const kind = args.game;
  if (typeof kind !== "string" || !(GAME_KINDS as readonly string[]).includes(kind)) return err(`game must be one of ${GAME_KINDS.join(", ")}`);
  const title = gameText(args.title, GAME_LIMITS.title) || GAME_LABEL[kind as GameKind];
  if (kind === "match") {
    if (!Array.isArray(args.pairs) || args.pairs.length < 3 || args.pairs.length > GAME_LIMITS.pairs) return err(`pairs must be 3 to ${GAME_LIMITS.pairs} items`);
    const pairs: { a: string; b: string }[] = [];
    for (const p of args.pairs) {
      if (!isObj(p)) return err("each pair must be an object");
      const a = gameText(p.a, GAME_LIMITS.pair), b = gameText(p.b, GAME_LIMITS.pair);
      if (!a || !b) return err("each pair needs two short texts, a and b");
      pairs.push({ a, b });
    }
    if (!distinct(pairs.map((p) => p.a)) || !distinct(pairs.map((p) => p.b))) return err("every a and every b must be different");
    return { ok: true, spec: { kind, title, pairs } };
  }
  if (kind === "true_false") {
    if (!Array.isArray(args.statements) || args.statements.length < 3 || args.statements.length > GAME_LIMITS.statements) return err(`statements must be 3 to ${GAME_LIMITS.statements} items`);
    const rounds: GameRound[] = [];
    for (const s of args.statements) {
      if (!isObj(s) || typeof s.true !== "boolean") return err("each statement needs text and true (a boolean)");
      const q = gameText(s.text, GAME_LIMITS.statement);
      if (!q) return err("each statement needs a short text");
      rounds.push({ q, options: ["True", "False"], answer: s.true ? 0 : 1 });
    }
    if (!distinct(rounds.map((r) => r.q))) return err("every statement must be different");
    return { ok: true, spec: { kind, title, rounds } };
  }
  const min = 2;
  if (!Array.isArray(args.questions) || args.questions.length < min || args.questions.length > GAME_LIMITS.rounds) return err(`questions must be ${min} to ${GAME_LIMITS.rounds} items`);
  const rounds: GameRound[] = [];
  for (const r of args.questions) {
    if (!isObj(r)) return err("each question must be an object");
    const q = gameText(r.q, GAME_LIMITS.question) || (kind === "odd_one_out" ? ODD_QUESTION : "");
    if (!q) return err("each question needs a short text q");
    const lo = kind === "odd_one_out" ? 3 : 2;
    if (!Array.isArray(r.options) || r.options.length < lo || r.options.length > GAME_LIMITS.options) return err(`each question needs ${lo} to ${GAME_LIMITS.options} options`);
    const options = r.options.map((o) => gameText(o, GAME_LIMITS.option));
    if (options.some((o) => !o) || !distinct(options)) return err("options must be short, non-empty and all different");
    const answer = int(r.answer, 0, options.length - 1);
    if (answer === null) return err("answer must be the position of the right option, counted from 0");
    rounds.push({ q, options, answer });
  }
  return { ok: true, spec: { kind: kind as "quiz" | "odd_one_out", title, rounds } };
}

/** The raw argument shape (what the model sends and what parseGame accepts), so a validated game can travel to the browser and be validated again. */
export function gameToArgs(spec: GameSpec): Record<string, unknown> {
  if (spec.kind === "match") return { game: "match", title: spec.title, pairs: spec.pairs.map((p) => ({ ...p })) };
  if (spec.kind === "true_false") return { game: "true_false", title: spec.title, statements: spec.rounds.map((r) => ({ text: r.q, true: r.answer === 0 })) };
  return { game: spec.kind, title: spec.title, questions: spec.rounds.map((r) => ({ q: r.q, options: [...r.options], answer: r.answer })) };
}

/**
 * Models tend to put the right answer first. The answers of a quiz or an odd-one-out round are shuffled in code (the right one is
 * tracked), with a seed taken from the words so the same game always looks the same. True or false keeps "True" first.
 */
export function shuffleGame(spec: GameSpec): GameSpec {
  if (spec.kind === "match" || spec.kind === "true_false") return spec;
  const rounds = spec.rounds.map((r, n) => {
    let seed = n + 1;
    for (const ch of r.q + r.options.join("|")) seed = (Math.imul(seed, 31) + ch.codePointAt(0)!) >>> 0;
    const order = matchOrderAny(r.options.length, seed);
    return { q: r.q, options: order.map((i) => r.options[i]), answer: order.indexOf(r.answer) };
  });
  return { ...spec, rounds };
}
/** A seeded shuffle that may leave things in place (unlike matchOrder). */
function matchOrderAny(n: number, seed: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = (seed >>> 0) || 1;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return order;
}

/** Every word the child will read, for the server's output filter. */
export function gameWords(spec: GameSpec): string[] {
  return spec.kind === "match" ? [spec.title, ...spec.pairs.flatMap((p) => [p.a, p.b])] : [spec.title, ...spec.rounds.flatMap((r) => [r.q, ...r.options])];
}
export const gameTotal = (spec: GameSpec) => (spec.kind === "match" ? spec.pairs.length : spec.rounds.length);
export function describeGame(spec: GameSpec): string {
  return `${GAME_LABEL[spec.kind]}: ${spec.title}, ${gameTotal(spec)} ${spec.kind === "match" ? "pairs" : "questions"}`;
}

// ------------------------------------------------------------------------------------------ play (pure)

/**
 * Where the child is in the game. `score` counts answers that were right on the FIRST try. A wrong pick is never a dead end: the
 * child tries again (`wrong` lists the options already tried in this round) and moves on once the right one is tapped.
 * match: `order` is the shuffled right-hand column, `joined[i]` is true once pair i is matched, `held` is the left item picked.
 */
export interface GamePlay {
  round: number;
  wrong: number[];
  /** The right answer was just tapped: show it, then `gameNext`. */
  solved: boolean;
  score: number;
  tries: number;
  done: boolean;
  order: number[];
  joined: boolean[];
  held: number | null;
  /** Changes on each wrong try, so the picture can shake. */
  nudge: number;
  /** match: the last join was not a pair (the note shows until the next tap). */
  miss: boolean;
}

/** A fixed shuffle of the right-hand column that never leaves every item beside its partner (so matching is never just "straight across"). */
export function matchOrder(n: number, seed: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = (seed >>> 0) || 1;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  if (n > 1 && order.every((v, i) => v === i)) order.push(order.shift()!);
  return order;
}

export function gameStart(spec: GameSpec, seed = 1): GamePlay {
  const n = spec.kind === "match" ? spec.pairs.length : 0;
  return { round: 0, wrong: [], solved: false, score: 0, tries: 0, done: false, order: matchOrder(n, seed), joined: Array.from({ length: n }, () => false), held: null, nudge: 0, miss: false };
}

/** The child tapped answer `i` of the current round (quiz, true or false, odd one out). */
export function gamePick(spec: GameSpec, p: GamePlay, i: number): GamePlay {
  if (spec.kind === "match" || p.done || p.solved) return p;
  const r = spec.rounds[p.round];
  if (!r || !Number.isInteger(i) || i < 0 || i >= r.options.length || p.wrong.includes(i)) return p;
  if (i !== r.answer) return { ...p, wrong: [...p.wrong, i], tries: Math.min(99, p.tries + 1), nudge: p.nudge + 1 };
  return { ...p, solved: true, score: p.score + (p.wrong.length === 0 ? 1 : 0) };
}

/** After a right answer: the next round, or the end. */
export function gameNext(spec: GameSpec, p: GamePlay): GamePlay {
  if (spec.kind === "match" || p.done || !p.solved) return p;
  const last = p.round >= spec.rounds.length - 1;
  return last ? { ...p, done: true } : { ...p, round: p.round + 1, wrong: [], solved: false };
}

/** match: pick a left item (a) ... */
export function gameHold(spec: GameSpec, p: GamePlay, a: number): GamePlay {
  if (spec.kind !== "match" || p.done || !Number.isInteger(a) || a < 0 || a >= spec.pairs.length || p.joined[a]) return p;
  return { ...p, held: p.held === a ? null : a, miss: false };
}
/** ... then a right item (b, by pair index). A wrong join bounces back and counts a try; the score is the pairs joined with no wrong try. */
export function gameJoin(spec: GameSpec, p: GamePlay, b: number): GamePlay {
  if (spec.kind !== "match" || p.done || p.held === null || !Number.isInteger(b) || b < 0 || b >= spec.pairs.length || p.joined[b]) return p;
  if (b !== p.held) return { ...p, held: null, wrong: p.wrong.includes(p.held) ? p.wrong : [...p.wrong, p.held], tries: Math.min(99, p.tries + 1), nudge: p.nudge + 1, miss: true };
  const joined = p.joined.map((j, i) => (i === b ? true : j));
  const score = p.score + (p.wrong.includes(b) ? 0 : 1);
  return { ...p, joined, held: null, score, miss: false, done: joined.every(Boolean) };
}

/** Stars at the end: always at least one (finishing counts), three for all right first time. */
export function gameStars(score: number, total: number): 1 | 2 | 3 {
  if (total > 0 && score >= total) return 3;
  return score * 2 >= total ? 2 : 1;
}

/**
 * No repeat games (founder, 11 Dec 2026: the same "12 oranges into 3 baskets" quiz twice). A short plain signature of a game:
 * its title and its first question (or first pair). Remembered on this device per child and sent back so the tutor picks
 * something new; the server also refuses a game that matches one already played.
 */
export const PLAYED_LIMITS = { count: 8, sig: 140 } as const;
export function gameSig(g: GameSpec): string {
  // Odd one out always asks the same question, so its first set of things is what tells two games apart.
  const first = g.kind === "match" ? `${g.pairs[0]?.a ?? ""} = ${g.pairs[0]?.b ?? ""}` : g.kind === "odd_one_out" ? (g.rounds[0]?.options ?? []).slice().sort().join(", ") : g.rounds[0]?.q ?? "";
  return gameText(`${g.title.replace(/:+/g, " ")} :: ${first}`, PLAYED_LIMITS.sig); // "::" survives gameText, which the server applies again
}
const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Same first question (or first set, or first pair): the same game again. A shared title alone is not (models reuse "Quick quiz"). */
export function playedBefore(g: GameSpec, played: readonly string[]): boolean {
  const f = norm(gameSig(g).split(" :: ")[1] ?? "");
  return !!f && played.some((sig) => norm(sig.split(" :: ")[1] ?? "") === f);
}
