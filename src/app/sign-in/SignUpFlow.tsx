"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type View = "start" | "code" | "password";
const RESEND_SECONDS = 30;

const genericError = "Something went wrong. Please try again.";
const offlineError = "We couldn't reach the server. Check your connection and try again.";

async function post(body: Record<string, unknown>): Promise<{ ok: boolean; message?: string; next?: string }> {
  try {
    const res = await fetch("/auth/sign-in", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; next?: string };
    return { ok: res.ok && j.ok === true, message: j.message ?? (res.ok ? undefined : genericError), next: j.next };
  } catch {
    return { ok: false, message: offlineError };
  }
}

/**
 * Step 1 of the parent set-up: Google first, or an email and a 6-digit code. Everything goes through POST /auth/sign-in on our own
 * server (this page holds no Supabase key). The same screen creates a new account or signs a returning parent in, so the answers
 * never say whether an address already has an account. A small password option stays for parents who already use one.
 */
export default function SignUpFlow({ next, back = false }: { next: string; back?: boolean }) {
  const [returning, setReturning] = useState(back);
  const [view, setView] = useState<View>("start");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (view === "code") codeRef.current?.focus();
    if (view === "start") emailRef.current?.focus({ preventScroll: true });
  }, [view]);

  const cleanEmailText = email.trim();
  const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmailText);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy || !looksLikeEmail) return;
    setBusy(true); setError(null);
    const r = await post({ mode: "magic", email: cleanEmailText, next });
    setBusy(false);
    if (!r.ok) { setError(r.message ?? genericError); return; }
    setCode(""); setWait(RESEND_SECONDS); setView("code");
  }

  const verify = useCallback(async (digits: string) => {
    if (busy) return;
    setBusy(true); setError(null);
    const r = await post({ mode: "verify", email: cleanEmailText, code: digits, next });
    if (r.ok) { window.location.assign(typeof r.next === "string" ? r.next : next); return; }
    setBusy(false);
    setCode("");
    setError(r.message ?? genericError);
    codeRef.current?.focus();
  }, [busy, cleanEmailText, next]);

  function onCode(v: string) {
    const digits = v.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    if (digits.length === 6) void verify(digits);
  }

  async function resend() {
    if (busy || wait > 0) return;
    setBusy(true); setError(null);
    const r = await post({ mode: "magic", email: cleanEmailText, next });
    setBusy(false);
    if (!r.ok) { setError(r.message ?? genericError); return; }
    setCode(""); setWait(RESEND_SECONDS);
    codeRef.current?.focus();
  }

  async function passwordSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !looksLikeEmail || !password) return;
    setBusy(true); setError(null);
    const r = await post({ mode: "password", email: cleanEmailText, password, next });
    if (r.ok) { window.location.assign(typeof r.next === "string" ? r.next : next); return; }
    setBusy(false); setPassword("");
    setError(r.message ?? genericError);
  }

  const goStart = () => { setView("start"); setError(null); setCode(""); };
  const isGmail = /@(gmail|googlemail)\.com$/i.test(cleanEmailText);

  if (view === "code") {
    return (
      <>
        <h1>Check your email</h1>
        <p className="ap-lede">We sent a 6-digit code to <strong data-testid="ap-sent-to">{cleanEmailText}</strong>.</p>
        <form className="ap-form" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) void verify(code); }} noValidate>
          <label className="ap-label" htmlFor="ap-code">Your code</label>
          <input id="ap-code" ref={codeRef} className="ap-input ap-code" data-testid="ap-code" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => onCode(e.target.value)} disabled={busy} aria-invalid={error ? true : undefined} aria-describedby={error ? "ap-err" : undefined} />
          {error && <p id="ap-err" className="ap-note" data-bad="true" role="alert" data-testid="ap-error">{error}</p>}
          <button className="ap-btn" type="submit" disabled={busy || code.length !== 6} data-testid="ap-verify">{busy ? "One moment…" : "Continue"}</button>
        </form>
        <p className="ap-fine">You can also tap the link in the email, in this same browser.</p>
        <div className="ap-row">
          {isGmail && <a className="ap-link" href="https://mail.google.com/" target="_blank" rel="noopener noreferrer" data-testid="ap-open-gmail">Open Gmail</a>}
          <button type="button" className="ap-ghost" onClick={goStart} data-testid="ap-change-email">Wrong email? Change it</button>
          <button type="button" className="ap-ghost" onClick={resend} disabled={busy || wait > 0} data-testid="ap-resend">
            {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
          </button>
        </div>
      </>
    );
  }

  const heading = returning ? "Welcome back" : "Create your parent account";
  const lede = returning ? "Sign in to your parent account." : "You set it up. Your child learns with Leo or Mia.";

  return (
    <>
      {!returning && <p className="ap-step" data-testid="ap-step">Step 1 of 4</p>}
      <h1>{heading}</h1>
      <p className="ap-lede">{lede}</p>
      <a className="ap-google" href={`/auth/google?next=${encodeURIComponent(next)}`} data-testid="auth-google">
        <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        <span>Continue with Google</span>
      </a>
      <p className="ap-or" aria-hidden="true">or</p>
      {view === "password" ? (
        <form className="ap-form" onSubmit={passwordSignIn} noValidate>
          <label className="ap-label" htmlFor="ap-email">Email</label>
          <input id="ap-email" ref={emailRef} className="ap-input" data-testid="auth-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} required />
          <label className="ap-label" htmlFor="ap-password">Password</label>
          <input id="ap-password" className="ap-input" data-testid="auth-password" type="password" autoComplete="current-password" maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} required />
          {error && <p className="ap-note" data-bad="true" role="alert" data-testid="auth-note">{error}</p>}
          <button className="ap-btn" type="submit" disabled={busy || !looksLikeEmail || !password} data-testid="auth-submit">{busy ? "One moment…" : "Sign in"}</button>
          <button type="button" className="ap-ghost" onClick={() => { setView("start"); setError(null); }}>Use an email code instead</button>
        </form>
      ) : (
        <form className="ap-form" onSubmit={sendCode} noValidate>
          <label className="ap-label" htmlFor="ap-email">Email</label>
          <input id="ap-email" ref={emailRef} className="ap-input" data-testid="auth-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? "ap-err0" : undefined} required />
          {error && <p id="ap-err0" className="ap-note" data-bad="true" role="alert" data-testid="auth-note">{error}</p>}
          <button className="ap-btn" type="submit" disabled={busy || !looksLikeEmail} data-testid="auth-submit">{busy ? "One moment…" : "Continue with email"}</button>
        </form>
      )}
      <div className="ap-row">
        <button type="button" className="ap-ghost" onClick={() => { setReturning(!returning); setError(null); }} data-testid="ap-toggle">
          {returning ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
        {view !== "password" && returning && <button type="button" className="ap-ghost" onClick={() => { setView("password"); setError(null); }}>Use a password</button>}
      </div>
      <p className="ap-fine">Kids never need an account. By continuing you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy Notice</a>.</p>
    </>
  );
}
