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

/** The four set-up steps by name, in order. Shown beside the sign-in picture and beside the /start screens (the current one is marked). */
export const SETUP_STEPS = ["Your parent account", "A quick grown-up check", "Add your child", "Start the 7-day trial"] as const;
export const SETUP_LEAD = "Four short steps, then your child meets their tutor.";
export const STEP_TOTAL = SETUP_STEPS.length;
