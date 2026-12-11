import { gameSig, parseGame, PLAYED_LIMITS } from "./spec";

/**
 * Quick games already played, remembered on this device per child (founder, 11 Dec 2026: the same quiz twice). Only the short
 * plain signature (title and first question) is kept, the newest 8, in this browser's storage; nothing goes to our database.
 * Storage can be missing or full: every read and write is guarded, and a miss only means a game might repeat.
 */
const KEY = "gleeful.games.v1";
type Store = Record<string, string[]>;

function read(): Store {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}") as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Store) : {};
  } catch { return {}; }
}

export function playedGames(who: string): string[] {
  const list = read()[who];
  return Array.isArray(list) ? list.filter((x) => typeof x === "string").slice(-PLAYED_LIMITS.count) : [];
}

/** Remember every game in a reply's playGame actions (args as sent on the wire). */
export function rememberGames(who: string, actions: { name: string; args: unknown }[]): void {
  const sigs = actions.filter((a) => a.name === "playGame").map((a) => parseGame(a.args)).flatMap((p) => (p.ok ? [gameSig(p.spec)] : []));
  if (!sigs.length) return;
  try {
    const all = read();
    const list = [...(Array.isArray(all[who]) ? all[who] : []).filter((x) => !sigs.includes(x)), ...sigs].slice(-PLAYED_LIMITS.count);
    // Keep at most 6 profiles on one device, so the key cannot grow without bound.
    const next: Store = Object.fromEntries([...Object.entries(all).filter(([k]) => k !== who).slice(-5), [who, list]]);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch { /* storage unavailable: a game may repeat, nothing breaks */ }
}
