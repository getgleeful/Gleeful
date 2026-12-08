import { redirect } from "next/navigation";
import { accountsAvailable } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "@/lib/auth/parent";
import { loadParentData } from "@/lib/auth/parentData";
import { onboardingStep, STEP_NUMBER, STEP_TOTAL } from "@/lib/onboarding/step";
import AppHeader from "@/components/app/AppHeader";
import { ChildStep, ConsentStep } from "./StartForms";

export const dynamic = "force-dynamic";

function Shell({ step, children }: { step?: number; children: React.ReactNode }) {
  return (
    <div className="lp lp-v2 ap">
      <a className="lp-skip" href="#main">Skip to content</a>
      <AppHeader signOut />
      <main id="main" className="ap-main">
        {step ? <p className="ap-step" data-testid="ap-step">Step {step} of {STEP_TOTAL}</p> : null}
        {children}
      </main>
    </div>
  );
}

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

  const step = onboardingStep({ consented: data.consent !== null, learners: data.learners.length });
  if (step === "done") redirect("/parent");

  if (step === "consent") {
    return (
      <Shell step={STEP_NUMBER.consent}>
        <h1>A quick grown-up check</h1>
        <p className="ap-lede">Gleeful is for children, so we need your permission first. This is what you agree to.</p>
        <ConsentStep />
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
