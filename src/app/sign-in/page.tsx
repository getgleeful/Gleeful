import { redirect } from "next/navigation";
import { isAdminSession } from "@/lib/admin/guard";
import { accountsAvailable } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParentId } from "@/lib/auth/parent";
import { safeNext } from "@/lib/auth/safeNext";
import { MESSAGES } from "@/lib/auth/signin";
import SignUpFlow from "./SignUpFlow";
import AppHeader from "@/components/app/AppHeader";
import { SETUP_LEAD, SETUP_STEPS as SETUP } from "@/lib/onboarding/step";


/**
 * Fonts, tokens and the main button come from the landing styles (loaded by this segment's layout) plus app.css; behaviour of the
 * sign-in route is unchanged. Look (10 Dec 2026): split screen. Wide screens: a child at a laptop in a reading nook whose round window
 * looks out on faraway places (ElevenLabs image, ASSET_LICENSES.md "Sign-in picture"), with the four set-up steps for a new parent; the
 * form on paper on the right. Phones: the window and child as a short banner over the form.
 * The picture is decorative (alt=""); the steps are real text.
 */
function Shell({ children, steps = false }: { children: React.ReactNode; steps?: boolean }) {
  return (
    <div className="lp lp-v2 ap ap-auth">
      <a className="lp-skip" href="#main">Skip to content</a>
      <aside className="ap-auth-art" aria-label={steps ? "How setting up works" : undefined} aria-hidden={steps ? undefined : true}>
        <picture>
          <img src="/assets/app/signin-nook-1280.webp" srcSet="/assets/app/signin-nook-800.webp 800w, /assets/app/signin-nook-1280.webp 1280w" sizes="(max-width: 959px) 100vw, 56vw" alt="" width={1280} height={720} decoding="async" fetchPriority="high" />
        </picture>
        <AppHeader light />
        {steps && (
          <div className="ap-auth-steps">
            <p className="ap-auth-steps-h">{SETUP_LEAD}</p>
            <ol>{SETUP.map((t, i) => <li key={t} data-now={i === 0 ? "true" : undefined}><span aria-hidden="true">{i + 1}</span>{t}</li>)}</ol>
          </div>
        )}
      </aside>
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
  if (supabase && (await currentParentId(supabase))) redirect((await isAdminSession()) ? "/admin" : next); // the admin account only uses /admin (Kiko, 12 Dec 2026)

  return (
    <Shell steps={first(sp.mode) !== "signin" && !linkProblem}>
      {linkProblem && <p className="ap-note" data-bad="true" role="alert">That sign-in link didn&apos;t work. It may have expired, been used already, or been opened in a different browser. Ask for a new code below.</p>}
      {googleProblem && <p className="ap-note" data-bad="true" role="alert">Google sign-in didn&apos;t work this time. Please try again, or use your email instead.</p>}
      <SignUpFlow next={next} back={first(sp.mode) === "signin" || linkProblem} />
    </Shell>
  );
}
