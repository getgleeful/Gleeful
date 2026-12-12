import type { ChildUsage, UsageLevel } from "./usage";

const LEVELS: ReadonlySet<UsageLevel> = new Set(["calm", "amber", "red"]);
const SAFE = /^[A-Za-z0-9 .,'—-]{1,120}$/; // plain words only: no price symbol, no link, no markup

/** Reads /api/billing/usage for the lesson menu. Anything unexpected is null (no bar). Never throws. */
export async function fetchChildUsage(fetchImpl: typeof fetch = fetch): Promise<ChildUsage | null> {
  try {
    const r = await fetchImpl("/api/billing/usage", { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) return null;
    return parseChildUsage(((await r.json()) as { usage?: unknown })?.usage);
  } catch { return null; }
}

export function parseChildUsage(u: unknown): ChildUsage | null {
  if (!u || typeof u !== "object") return null;
  const o = u as Record<string, unknown>;
  if (typeof o.fraction !== "number" || !Number.isFinite(o.fraction) || typeof o.level !== "string" || !LEVELS.has(o.level as UsageLevel)) return null;
  if (typeof o.label !== "string" || !SAFE.test(o.label)) return null;
  const note = typeof o.note === "string" && SAFE.test(o.note) ? o.note : null;
  return { fraction: Math.min(1, Math.max(0, o.fraction)), level: o.level as UsageLevel, label: o.label, note };
}

/** For /pricing: may this signed-in family buy extra hours right now? Anything unexpected is false (no buttons). Never throws. */
export async function fetchCanTopUp(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await fetchImpl("/api/billing/usage", { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) return false;
    return ((await r.json()) as { canTopUp?: unknown })?.canTopUp === true;
  } catch { return false; }
}
