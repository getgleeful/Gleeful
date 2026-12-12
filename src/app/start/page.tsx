import { redirect } from "next/navigation";
import { accountsAvailable } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "@/lib/auth/parent";
import { loadParentData } from "@/lib/auth/parentData";
import { onboardingStep, STEP_NUMBER } from "@/lib/onboarding/step";
import { Shell } from "./StartShell";
import { isAdminSession } from "@/lib/admin/guard";
import { ChildStep, ConsentStep } from "./StartForms";

export const dynamic = "force-dynamic";

/**
 * Parent set-up. One address, one screen at a time: which screen is decided here from what is saved (consent, children), so a parent
 * who leaves and comes back, on any device, lands on the step they have not finished. The card step, the "getting the classroom
 * ready" screen and the "Who's using Gleeful?" picker arrive in later slices; until then a finished set-up goes to the parent area.
 */
export default async function StartPage() {
  if (!accountsAvailable()) redirect("/sign-in");
  const supabase = await createServerSupabase();
  const who = supabase ? await currentParent(supabase) : null;
  if (!supabase || !who) redirect("/sign-in?next=/start");

  const data = await loadParentData(supabase, who.id);
  if (!data.ok) {
    return (
      <Shell>
        <h1>One moment</h1>
        <p className="ap-note" role="alert" data-testid="start-not-ready">We can&apos;t save your set-up right now. Nothing is wrong with your account. Please try again in a little while.</p>
        <a className="ap-btn" href="/start">Try again</a>
      </Shell>
    );
  }

  // An admin (ADMIN_EMAILS) who has no family set up goes to the dashboard, not the parent set-up (Kiko, 12 Dec 2026).
  // An admin who does have a family (consent or children) still uses /start as a parent, e.g. to re-agree to new wording.
  if (data.consent === null && data.learners.length === 0 && (await isAdminSession())) redirect("/admin");

  const step = onboardingStep({ consented: data.consent !== null, learners: data.learners.length });
  if (step === "done") redirect("/parent");

  if (step === "consent") {
    // A family that already has children agreed to an older wording: say plainly what changed, and go back to the classroom after.
    const returning = data.learners.length > 0;
    return (
      <Shell step={returning ? undefined : STEP_NUMBER.consent}>
        <h1>{returning ? "We updated our permission wording" : <>A quick <span className="ap-nb">grown-up</span> check</>}</h1>
        <p className="ap-lede" data-testid="consent-lede">{returning
          ? "Your child can now pick a profile picture from our own set of pictures, and we store which one they pick. Because that is new, we need your OK again before the AI tutor carries on. Here is the full wording."
          : "Gleeful is for children, so we need your permission first. This is what you agree to."}</p>
        <ConsentStep then={returning ? "learn" : undefined} />
        <p className="ap-fine">You can change or withdraw this any time in the parent area. <a href="/privacy">Privacy Notice</a> · <a href="/terms">Terms</a></p>
      </Shell>
    );
  }

  return (
    <Shell step={STEP_NUMBER.child}>
      <h1>Who is learning?</h1>
      <p className="ap-lede">A first name is enough. No photos, no last names.</p>
      <ChildStep />
      <p className="ap-fine">You can add another child later in the parent area.</p>
    </Shell>
  );
}
