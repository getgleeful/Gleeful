import "server-only";
import { handleSignIn, makeSignInDeps, type AuthPort } from "@/lib/auth/signin";
import { createServerSupabase } from "@/lib/supabase/server";
import { normaliseSiteUrl } from "@/lib/seo/site";
import { cookies } from "next/headers";
import { CAMPAIGN_COOKIE, decodeCampaign } from "@/lib/events/campaign";
import { isFreshAccount } from "@/lib/events/signup";
import { recordEvent } from "@/lib/events/record";
import { later } from "@/lib/events/later";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

// One brake table per warm instance (see signin.ts for the honest status).
const shared = makeSignInDeps({ port: null, siteUrl: "" });

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const port: AuthPort | null = supabase && {
    async signInWithPassword(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return !error;
    },
    async signInWithOtp(email, redirectTo) {
      await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: true } });
    },
    async signUp(email, password, redirectTo) {
      await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
    },
    async verifyCode(email, code) {
      // type "email" covers both a first sign-in (creates the account) and a returning one.
      const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
      if (error || !data?.user) return false;
      const u = data.user;
      // Same "new account" count the emailed link records in /auth/callback: the id and where they came from, nothing else.
      if (!u.is_anonymous && isFreshAccount(u.created_at, Date.now())) {
        const c = decodeCampaign((await cookies()).get(CAMPAIGN_COOKIE)?.value);
        later(() => recordEvent("signup", { parentId: u.id, utmSource: c.source, utmMedium: c.medium, utmCampaign: c.campaign, referrerHost: c.refHost }));
      }
      return true;
    },
  };
  // The link in the email points at our own site and is NEVER built from the request (a forged Host header must not steer it):
  // the configured site, else the fixed fallback inside normaliseSiteUrl.
  const siteUrl = normaliseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
  return handleSignIn(req, { ...shared, port, siteUrl });
}
