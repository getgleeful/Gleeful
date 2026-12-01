/**
 * When may the stage draw a story as a 3D era scene? Pure function of facts about the device (time-travel scenes, step 3/4).
 * Anything that says no means today's cards, which always work. The fps check (below 22) and a failed or late asset load are
 * decided later, at the moment they happen (EraScene / eraLoad); this is the "before we even try" gate.
 */
export const ERA_MIN_FPS = 22;
export const ERA_MIN_CORES = 4;
export const ERA_MIN_MEMORY_GB = 3;

export interface EraEnv {
  /** Staged rollout (1 Dec 2026): the 3D scene is OFF unless this browser opted in with ?era=on (sticky for the browser session; ?era=off clears it). See resolveEraOptIn. */
  optIn: boolean;
  webgl: boolean;
  /** navigator.connection.saveData */
  saveData: boolean;
  /** navigator.hardwareConcurrency (0 or undefined = unknown) */
  cores?: number;
  /** navigator.deviceMemory in GB (undefined = unknown, e.g. Safari, Firefox) */
  memoryGb?: number;
  /** NEXT_PUBLIC_ERA_SCENE value; "0", "false" or "off" is the kill switch */
  killSwitch?: string;
  /** Test builds only (?test=1&era=on): skip the device checks so software GL on a 2-core box can run the scene. */
  force?: boolean;
}
export type EraNo = "not_enabled" | "no_webgl" | "save_data" | "low_end" | "kill_switch";

export function eraSceneVerdict(e: EraEnv): { ok: true } | { ok: false; why: EraNo } {
  if (["0", "false", "off"].includes((e.killSwitch ?? "").trim().toLowerCase())) return { ok: false, why: "kill_switch" };
  if (!e.optIn) return { ok: false, why: "not_enabled" };
  if (!e.webgl) return { ok: false, why: "no_webgl" };
  if (e.force) return { ok: true };
  if (e.saveData) return { ok: false, why: "save_data" };
  if (typeof e.cores === "number" && e.cores > 0 && e.cores < ERA_MIN_CORES) return { ok: false, why: "low_end" };
  if (typeof e.memoryGb === "number" && e.memoryGb > 0 && e.memoryGb < ERA_MIN_MEMORY_GB) return { ok: false, why: "low_end" };
  return { ok: true };
}

export const ERA_STORAGE_KEY = "gleeful.era";
export interface EraStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export type EraParam = "on" | "off" | "try" | null;
/** The exact `era` query word: on, off, or (test builds only, decided by the caller) try. Anything else is ignored (allow-list). */
export function parseEraParam(search: string | undefined | null): EraParam {
  if (!search || typeof search !== "string") return null;
  let v: string | null;
  try { v = new URLSearchParams(search).get("era"); } catch { return null; }
  return v === "on" || v === "off" || v === "try" ? v : null;
}
/**
 * Has this browser opted in to the 3D scene? Default NO. `?era=on` opts in and is remembered for the browser session
 * (sessionStorage, in try/catch: private mode or blocked storage just means the URL alone decides); `?era=off` forgets it.
 * `?era=try` (test builds only) opts in for this page view without remembering and WITHOUT skipping the device checks.
 * Only the exact word "on" is ever believed from storage.
 */
export function resolveEraOptIn(search: string | undefined | null, store: EraStore | null, testHooks = false): boolean {
  const p = parseEraParam(search);
  try {
    if (p === "on") { store?.setItem(ERA_STORAGE_KEY, "on"); return true; }
    if (p === "off") { store?.removeItem(ERA_STORAGE_KEY); return false; }
    if (p === "try") return testHooks;
    return store?.getItem(ERA_STORAGE_KEY) === "on";
  } catch { return p === "on" || (p === "try" && testHooks); }
}

/** Reads the real browser. Server render: never allowed (the hero decides in an effect). */
export function readEraEnv(webgl: boolean, testHooks: boolean): EraEnv {
  const kill = process.env.NEXT_PUBLIC_ERA_SCENE;
  if (typeof navigator === "undefined" || typeof window === "undefined") return { optIn: false, webgl: false, saveData: false, killSwitch: kill };
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  let store: EraStore | null = null;
  try { store = window.sessionStorage; } catch { store = null; }
  const optIn = resolveEraOptIn(window.location.search, store, testHooks);
  // Only a TEST build skips the device checks and the fps check, and only with ?era=on.
  const force = testHooks && parseEraParam(window.location.search) === "on";
  return { optIn, webgl, saveData: nav.connection?.saveData === true, cores: nav.hardwareConcurrency, memoryGb: nav.deviceMemory, killSwitch: kill, force };
}
