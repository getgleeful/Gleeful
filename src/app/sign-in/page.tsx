import { redirect } from "next/navigation";
import { accountsAvailable } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParentId } from "@/lib/auth/parent";
import { safeNext } from "@/lib/auth/safeNext";
import { MESSAGES } from "@/lib/auth/signin";
import SignUpFlow from "./SignUpFlow";
import AppHeader from "@/components/app/AppHeader";

/** Fonts, tokens and the main button come from the landing styles (loaded by this segment's layout) plus app.css; behaviour of the sign-in route is unchanged. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="lp lp-v2 ap">
      <a className="lp-skip" href="#main">Skip to content</a>
      <AppHeader />
      <main id="main" className="ap-main">{children}</main>
    </div>
  );
}

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  // A parent who just signed in or signed up goes to the set-up router, which sends finished parents on to the parent area.
  const next = safeNext(first(sp.next), "/start");
  const linkProblem = first(sp.error) === "link";
  const googleProblem = first(sp.error) === "google";

  if (!accountsAvailable()) {
    return (
      <Shell>
        <h1>Parent sign-in</h1>
        <p className="ap-note" role="status" data-testid="signin-unavailable">{MESSAGES.unavailable}</p>
        <a className="ap-btn" href="/learn">Try the classroom demo</a>
      </Shell>
    );
  }

  const supabase = await createServerSupabase();
  if (supabase && (await currentParentId(supabase))) redirect(next);

  return (
    <Shell>
      {linkProblem && <p className="ap-note" data-bad="true" role="alert">That sign-in link didn&apos;t work. It may have expired, been used already, or been opened in a different browser. Ask for a new code below.</p>}
      {googleProblem && <p className="ap-note" data-bad="true" role="alert">Google sign-in didn&apos;t work this time. Please try again, or use your email instead.</p>}
      <SignUpFlow next={next} back={first(sp.mode) === "signin" || linkProblem} />
    </Shell>
  );
}
