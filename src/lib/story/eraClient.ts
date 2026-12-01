"use client";
/**
 * Browser-side switchboard for the 3D era scene, shared by the landing hero and /learn: may this page try it at all (opt-in, kill switch,
 * WebGL, Save-Data, device), and the lazily loaded era files module. Nothing here draws; it only decides and starts loads.
 */
import { eraSceneVerdict, readEraEnv } from "./eraGate";
import { TEST_HOOKS } from "@/components/scene/shared";
import type * as EraLoad from "@/components/scene/eraLoad";

function hasWebgl() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
let verdict: boolean | null = null;
export function eraAllowed(): boolean {
  if (typeof window === "undefined") return false;
  if (verdict === null) verdict = eraSceneVerdict(readEraEnv(hasWebgl(), TEST_HOOKS)).ok;
  return verdict;
}
let mod: typeof EraLoad | null = null;
export const eraModule = () => mod;
/** Starts loading an era's files; never rejects. */
export async function prepareEraFiles(eraId: string): Promise<void> {
  try { mod = await import("@/components/scene/eraLoad"); if (!mod.eraBlocked()) await mod.preloadEra(eraId); } catch { verdict = false; }
}
/** True when a scene for this era may start right now: allowed, not blocked this session, files READY (never waits). */
export const eraReady = (eraId: string): boolean => eraAllowed() && !!mod && !mod.eraBlocked() && mod.eraStatus(eraId) === "ready";
