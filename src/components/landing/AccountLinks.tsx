"use client";
import { useEffect, useState } from "react";

/**
 * Sign in / Parent area / Sign out in the public top bar (Kiko, 8 Dec 2026: no way to sign out, and "Sign in" was hidden in the menu).
 * Public pages are static, so whether a parent is signed in is read in the browser: the Supabase session cookie (sb-<project>-auth-token,
 * readable by script by design of @supabase/ssr). Server HTML always says "Log in"; signed-in parents see "Parent area" a moment after
 * load. A session cookie that has expired still reads as signed in; the parent area then sends them to sign in, which is fine.
 */
const SESSION = /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.0)?=/;
export function useSignedIn() {
  const [signedIn, set] = useState(false);
  useEffect(() => { try { set(SESSION.test(document.cookie)); } catch { /* no cookies: stay signed out */ } }, []);
  return signedIn;
}

/**
 * Kiko, 11 Dec 2026: "This is still confusing bro for returning parent/child people are used to a login button". Signed out: a clear
 * outlined "Log in" button beside Try free. Signed in: "Parent area" and a "Back to classroom" button; "Try free" is hidden for them
 * (landing.css, with :has), because a family that already has an account is not trying anything.
 */
export function TopAccountLink() {
  const signedIn = useSignedIn();
  return signedIn
    ? <>
        <a className="lp-top-acct" href="/parent" data-testid="nav-parent">Parent area</a>
        <a className="lp-pill-cta lp-cta" href="/learn" data-testid="nav-classroom" aria-label="Back to classroom"><span className="lp-wide" aria-hidden>Back to classroom</span><span className="lp-narrow" aria-hidden>Classroom</span></a>
      </>
    : <a className="lp-top-acct lp-top-login" href="/sign-in" data-testid="nav-signin-top">Log in</a>;
}

export function MenuAccountLinks() {
  const signedIn = useSignedIn();
  if (!signedIn) return <a href="/sign-in" data-testid="nav-signin">Log in</a>;
  return (
    <>
      <a href="/learn" data-testid="nav-classroom-menu">Back to classroom</a>
      <a href="/parent" data-testid="nav-parent-menu">Parent area</a>
      <form action="/auth/sign-out" method="post" className="lp-menu-out"><button type="submit" data-testid="nav-signout">Sign out</button></form>
    </>
  );
}

/**
 * The "Start 7-day free trial" buttons on public pages. A family that is already signed in (on a trial or a plan) is not starting a
 * trial (Kiko, 11 Dec 2026: "Try free should be gone already once they're in free trial or are logged in"): for them the same
 * button says "Back to classroom" and opens the lesson.
 */
export function TrialCta({ className, testid, children }: { className: string; testid: string; children?: React.ReactNode }) {
  const signedIn = useSignedIn();
  return signedIn
    ? <a className={className} href="/learn" data-testid={testid} data-signed-in="1">Back to classroom{children}</a>
    : <a className={className} href="/sign-in" data-testid={testid}>Start 7-day free trial{children}</a>;
}
