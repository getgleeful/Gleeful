/**
 * Which set-up screen a signed-in parent sees next. Derived from what is already saved (consent, children), never stored
 * separately, so any device resumes at the right place and nothing can drift out of step with the real data.
 *
 *   consent  no permission recorded for the CURRENT wording   (step 2 of 4)
 *   child    permission given, no child added yet             (step 3 of 4)
 *   done     account, permission and a child exist            (the card step, waiting screen and picker are built in later slices)
 */
export type OnboardingStep = "consent" | "child" | "done";

export function onboardingStep(s: { consented: boolean; learners: number }): OnboardingStep {
  if (!s.consented) return "consent";
  if (s.learners < 1) return "child";
  return "done";
}

/** "Step N of 4" shown above each screen. Step 1 is the account; step 4 is the card. */
export const STEP_NUMBER: Record<Exclude<OnboardingStep, "done">, number> = { consent: 2, child: 3 };
export const STEP_TOTAL = 4;
