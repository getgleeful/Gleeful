import AppHeader from "@/components/app/AppHeader";
import { Host, WelcomeScene } from "@/components/landing/InfoScenes";
import { SETUP_LEAD, SETUP_STEPS, STEP_TOTAL } from "@/lib/onboarding/step";

/**
 * The frame of every parent set-up screen (/start), 11 Dec 2026: the same split as sign-in so the flow feels like one thing. Left: a bright
 * drawn morning (WelcomeScene, ASSET_LICENSES.md "Info-page scenes") with Leo and Mia and, while a parent is still setting up, the four
 * steps with the current one marked. Right: the one thing to do on this screen, in a wide, calm column. Phones: the picture is a short banner.
 * The picture side is decorative (aria-hidden) and holds nothing to tap; "Step N of 4" stays as real text in <main>, so nothing is lost.
 */
export function Shell({ step, children }: { step?: number; children: React.ReactNode }) {
  return (
    <div className="lp lp-v2 ap ap-auth ap-start">
      <a className="lp-skip" href="#main">Skip to content</a>
      <AppHeader signOut />
      <aside className="ap-start-art" aria-hidden="true">
        <WelcomeScene uid="st" />
        <Host who="leoOpen" className="ap-start-host ap-start-leo" sizes="(max-width: 959px) 78px, 200px" />
        <Host who="miaStand" className="ap-start-host ap-start-mia" sizes="(max-width: 959px) 78px, 200px" />
        {step ? (
          <div className="ap-start-steps">
            <p className="ap-start-lead">{SETUP_LEAD}</p>
            <ol>
              {SETUP_STEPS.map((t, i) => {
                const state = i + 1 < step ? "done" : i + 1 === step ? "now" : "next";
                return (
                  <li key={t} data-state={state}>
                    <span>{state === "done" ? <svg viewBox="0 0 16 16" width="14" height="14" focusable="false"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg> : i + 1}</span>
                    {t}
                  </li>
                );
              })}
            </ol>
          </div>
        ) : null}
      </aside>
      <main id="main" className="ap-main">
        {step ? <p className="ap-step" data-testid="ap-step">Step {step} of {STEP_TOTAL}</p> : null}
        {children}
      </main>
    </div>
  );
}
