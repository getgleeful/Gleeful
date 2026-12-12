import "server-only";
import { recordProgress } from "@/lib/progress/server/record";
import { handleBrain, makeDeps, warnTesterMisconfigured, hasTesterAccess } from "@/lib/brain/server/handler";
import { MemoryUsageStore } from "@/lib/brain/server/limits";
import { readEnv } from "@/lib/brain/server/config";
import { resolveParentAccess } from "@/lib/auth/parent";
import { accountsAvailable } from "@/lib/supabase/env";
import { pgStore } from "@/lib/billing/store";
import { paymentsMode } from "@/lib/billing/config";
import { recordActiveDay } from "@/lib/events/record";
import { loadChildren } from "@/lib/auth/children";
import { recordGaps, recordWorldGaps } from "@/lib/kit/gaps";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** Seconds. Covers the 5 s body read and 12 s model call with margin; stops a stuck call from running for the platform default. */
export const maxDuration = 20;

// One set of in-memory tables per WARM server instance: a brake, not a ceiling (see limits.ts). The Anthropic Console spend limit is the real ceiling until public.brain_usage is wired in.
const usage = new MemoryUsageStore();
// `parent` resolves the signed-in parent from the session cookie (verified with getClaims) and whether their consent is on file.
const base = makeDeps({ env: readEnv(), usage, noteActive: (id) => recordActiveDay(id), progress: (t, extra) => recordProgress(t, extra), parent: () => resolveParentAccess(), children: () => loadChildren(), noteGaps: (labels, skip) => recordGaps(labels, skip), noteWorldGaps: (labels, skip) => recordWorldGaps(labels, skip), countTurn: (u) => (paymentsMode() === "off" ? Promise.resolve() : pgStore.addTurn(u.email, u.periodEnd)) });

export async function POST(req: Request) {
  // Re-read the environment per request so the kill switch and key rotation take effect without a code change.
  return handleBrain(req, { ...base, env: readEnv() });
}

/**
 * Capability check for the client: can THIS visitor reach the model right now? A few booleans, no secrets,
 * never cached. It lets a visitor without access skip the POST (the script answers) and lets the on-screen
 * copy claim an AI teacher only when one will really answer.
 *
 * - configured: key present, not switched off, passcode (if any) long enough, and at least one way in exists
 *   (parent accounts, or a private-test passcode).
 * - testerRequired: a private-test passcode is accepted here (name kept for older clients).
 * - signedIn / consented: this browser has a verified parent session, and that parent's consent is on file.
 * - children: for a signed-in, consented parent only, their own children's first name and grade (so the start screen
 *   can greet the child and ask who is learning). Read as the parent; nobody else's rows can appear.
 */
export async function GET() {
  const env = readEnv();
  if (env.testerMisconfigured) warnTesterMisconfigured();
  let signedIn = false;
  let consented = false;
  let entitled = false;
  let children: { id: string; name: string; grade: number; avatar: string | null; language: string }[] = [];
  try {
    const p = await resolveParentAccess();
    signedIn = p !== null;
    consented = p?.consented === true;
    entitled = p?.entitled !== false;
    if (signedIn && consented) children = (await loadChildren()).map((c) => ({ id: c.id, name: c.name, grade: c.grade, avatar: c.avatar ?? null, language: c.language ?? "en" }));
  } catch { /* cannot tell: treated as not signed in */ }
  const wayIn = accountsAvailable() || hasTesterAccess(env);
  return Response.json(
    { configured: Boolean(env.apiKey) && !env.disabled && !env.testerMisconfigured && wayIn, testerRequired: hasTesterAccess(env), signedIn, consented, entitled, children },
    { headers: { "cache-control": "no-store" } },
  );
}
