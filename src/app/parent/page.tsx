import { redirect } from "next/navigation";
import { languageInfo, languageOf } from "@/lib/learner/languages";
import { isAdminSession } from "@/lib/admin/guard";
import { accountsAvailable } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParent } from "@/lib/auth/parent";
import { loadParentData } from "@/lib/auth/parentData";
import { MAX_LEARNERS_PER_PARENT } from "@/lib/auth/validate";
import { gradeLabel } from "@/lib/learner/grades";
import { interestLabel } from "@/lib/learner/interests";
import LocalHistory from "./LocalHistory";
import Progress from "./Progress";
import { loadProgress } from "@/lib/progress/server/load";
import BillingSection from "./BillingSection";
import { isCheckoutReturn } from "@/lib/billing/links";
import { AddLearnerForm, ConsentForm, LearnerCard, WithdrawForm } from "./ParentForms";
import AppHeader from "@/components/app/AppHeader";

export const dynamic = "force-dynamic";

/**
 * Parent area. Accounts off (no Supabase settings): the same device-only history as before, with an honest
 * note. Accounts on: sign-in is required, then permission (consent), then the children's profiles.
 */
export default async function ParentPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  if (!accountsAvailable()) return <LocalHistory standalone />;

  const supabase = await createServerSupabase();
  const who = supabase ? await currentParent(supabase) : null;
  if (!supabase || !who) redirect("/sign-in?next=/parent");
  // The admin account (ADMIN_EMAILS) only ever uses /admin (Kiko, 12 Dec 2026).
  if (await isAdminSession()) redirect("/admin");
  const parentId = who.id;

  const data = await loadParentData(supabase, parentId);
  const sp = await searchParams;
  // Progress saved to the account (12 Dec 2026): only for a family with permission on file and at least one child.
  const kids = data.ok && data.consent ? data.learners.map((l) => ({ id: l.id, name: l.nickname, avatar: l.avatar ?? null })) : [];
  const progress = kids.length ? await loadProgress(supabase, parentId, kids.map((k) => k.id)) : null;
  // Look (8 Dec 2026): the app shell and tokens (wordmark, Fraunces headings, paper cards, one pink button). Same forms, same
  // actions, same test ids as before; the plan comes first because it is the one thing a new parent still has to do.
  return (
    <div className="lp lp-v2 ap">
      <a className="lp-skip" href="#main">Skip to content</a>
      <AppHeader signOut />
      <main id="main" className="parent pa">
        <a className="pa-back" href="/learn">← Back to the classroom</a>
        <h1>Parent area</h1>
        {who.email ? <p className="pa-who">Signed in as <b>{who.email}</b></p> : null}

        {kids.length > 0 && <div className="pa-card"><Progress kids={kids} data={progress} /></div>}

        <div className="pa-card">
          <BillingSection email={who.email} justReturned={isCheckoutReturn(sp?.billing)} topupReturned={sp?.billing === "topup"} interval={sp?.interval === "year" ? "year" : "month"} startNote={sp?.billing === "starting" ? "starting" : sp?.billing === "start-failed" ? "failed" : sp?.billing === "start-unknown" ? "unknown" : null} />
        </div>

        {!data.ok ? (
          <p className="warn" role="alert" data-testid="parent-not-ready">Accounts are switched on, but the family database isn&apos;t ready yet, so children and permission can&apos;t be saved. Nothing is wrong with your account. Please try again later.</p>
        ) : (
          <>
            <section className="pa-card" aria-labelledby="kids-h">
              <h2 id="kids-h">Your children</h2>
              {data.learners.length === 0 && <p>No children added yet.</p>}
              {data.learners.map((l) => (
                <div key={l.id} className="pa-kid">
                  <h3><span className="pa-initial" aria-hidden="true">{l.nickname.slice(0, 1).toUpperCase()}</span>{l.nickname} · {gradeLabel(l.grade)}</h3>
                  <p className="fine" data-testid="learner-summary">
                    {l.name_say ? <>Said as <b>{l.name_say}</b>. </> : null}
                    {l.interests.length > 0 ? <>Interests: {l.interests.map(interestLabel).join(", ")}.</> : "No interests chosen yet."}{languageOf(l.language) !== "en" ? <> Lessons in <b>{languageInfo(languageOf(l.language)).inEnglish}</b>.</> : null}
                  </p>
                  <details className="pa-more">
                    <summary>Edit {l.nickname}&apos;s details</summary>
                    <LearnerCard id={l.id} nickname={l.nickname} grade={l.grade} teacher={l.preferred_teacher} interests={l.interests} nameSay={l.name_say} language={l.language ?? "en"} />
                  </details>
                </div>
              ))}
              {data.learners.length < MAX_LEARNERS_PER_PARENT && (
                <details className="pa-more" open={data.learners.length === 0}>
                  <summary>Add a child</summary>
                  <AddLearnerForm canAdd={data.consent !== null} />
                </details>
              )}
            </section>

            <section className="pa-card" aria-labelledby="perm-h">
              <h2 id="perm-h">Permission</h2>
              {data.consent ? (
                <>
                  <p data-testid="consent-given">You gave permission on <b>{new Date(data.consent.acceptedAt).toLocaleDateString()}</b>. The AI tutor can answer your children&apos;s messages while you are signed in on this device.</p>
                  <WithdrawForm />
                </>
              ) : (
                <ConsentForm />
              )}
            </section>
          </>
        )}

        {/* Before 12 Dec 2026 lessons were kept only in the browser; that older history stays reachable (and deletable) here. */}
        <details className="pa-card pa-old">
          <summary>Older history saved in this browser</summary>
          <LocalHistory standalone={false} />
        </details>

        <p className="pa-foot"><a href="/feedback">Send us feedback</a></p>
      </main>
    </div>
  );
}
