"use client";
import { useEffect, useState } from "react";

/**
 * Sign in / Parent area / Sign out in the public top bar (Kiko, 8 Dec 2026: no way to sign out, and "Sign in" was hidden in the menu).
 * Public pages are static, so whether a parent is signed in is read in the browser: the Supabase session cookie (sb-<project>-auth-token,
 * readable by script by design of @supabase/ssr). Server HTML always says "Sign in"; signed-in parents see "Parent area" a moment after
 * load. A session cookie that has expired still reads as signed in; the parent area then sends them to sign in, which is fine.
 */
const SESSION = /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.0)?=/;
function useSignedIn() {
  const [signedIn, set] = useState(false);
  useEffect(() => { try { set(SESSION.test(document.cookie)); } catch { /* no cookies: stay signed out */ } }, []);
  return signedIn;
}

export function TopAccountLink() {
  const signedIn = useSignedIn();
  return signedIn
    ? <a className="lp-top-acct" href="/parent" data-testid="nav-parent">Parent area</a>
    : <a className="lp-top-acct" href="/sign-in" data-testid="nav-signin-top">Sign in</a>;
}

export function MenuAccountLinks() {
  const signedIn = useSignedIn();
  if (!signedIn) return <a href="/sign-in" data-testid="nav-signin">Sign in</a>;
  return (
    <>
      <a href="/parent" data-testid="nav-parent-menu">Parent area</a>
      <form action="/auth/sign-out" method="post" className="lp-menu-out"><button type="submit" data-testid="nav-signout">Sign out</button></form>
    </>
  );
}
