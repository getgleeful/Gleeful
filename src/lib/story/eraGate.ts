/**
 * When may the stage draw a story as a 3D era scene? Pure function of facts about the device (time-travel scenes, step 3/4).
 * Anything that says no means today's cards, which always work. The fps check (below 22) and a failed or late asset load are
 * decided later, at the moment they happen (EraScene / eraLoad); this is the "before we even try" gate.
 */
export const ERA_MIN_FPS = 22;
export const ERA_MIN_CORES = 4;
export const ERA_MIN_MEMORY_GB = 3;

export interface EraEnv {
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
export type EraNo = "no_webgl" | "save_data" | "low_end" | "kill_switch";

export function eraSceneVerdict(e: EraEnv): { ok: true } | { ok: false; why: EraNo } {
  if (["0", "false", "off"].includes((e.killSwitch ?? "").trim().toLowerCase())) return { ok: false, why: "kill_switch" };
  if (!e.webgl) return { ok: false, why: "no_webgl" };
  if (e.force) return { ok: true };
  if (e.saveData) return { ok: false, why: "save_data" };
  if (typeof e.cores === "number" && e.cores > 0 && e.cores < ERA_MIN_CORES) return { ok: false, why: "low_end" };
  if (typeof e.memoryGb === "number" && e.memoryGb > 0 && e.memoryGb < ERA_MIN_MEMORY_GB) return { ok: false, why: "low_end" };
  return { ok: true };
}

/** Reads the real browser. Server render: never allowed (the hero decides in an effect). */
export function readEraEnv(webgl: boolean, testHooks: boolean): EraEnv {
  if (typeof navigator === "undefined") return { webgl: false, saveData: false, killSwitch: process.env.NEXT_PUBLIC_ERA_SCENE };
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  let force = false;
  if (testHooks) { try { force = new URLSearchParams(window.location.search).get("era") === "on"; } catch { /* ignore */ } }
  return { webgl, saveData: nav.connection?.saveData === true, cores: nav.hardwareConcurrency, memoryGb: nav.deviceMemory, killSwitch: process.env.NEXT_PUBLIC_ERA_SCENE, force };
}
