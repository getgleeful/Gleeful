"use client";
import { useActionState } from "react";
import { addChildAndContinue, agreeAndContinue } from "./actions";
import type { ActionResult } from "@/app/parent/actions";
import { CONSENT_CHECKBOX, CONSENT_POINTS } from "@/lib/consent/text";
import { GRADES, gradeLabel } from "@/lib/learner/grades";
import { NICKNAME_MAX } from "@/lib/auth/validate";

type Act = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

function Problem({ r }: { r: ActionResult | null }) {
  if (!r || r.ok) return null;
  return <p className="ap-note" data-bad="true" role="alert" data-testid="start-error">{r.message}</p>;
}

/** Step 2: the recorded permission wording, exactly as stored under CONSENT_VERSION, one box, one button. */
export function ConsentStep({ then }: { then?: "learn" }) {
  const [res, act, pending] = useActionState<ActionResult | null, FormData>(agreeAndContinue as Act, null);
  return (
    <form action={act} className="ap-form" data-testid="consent-form">
      {then === "learn" && <input type="hidden" name="then" value="learn" />}
      <ul className="ap-points">{CONSENT_POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
      <label className="ap-check">
        <input type="checkbox" name="agree" required data-testid="consent-agree" />
        <span>{CONSENT_CHECKBOX}</span>
      </label>
      <Problem r={res} />
      <button className="ap-btn" type="submit" disabled={pending} data-testid="consent-continue">{pending ? "One moment…" : then === "learn" ? "I agree, back to the classroom" : "I agree, continue"}</button>
    </form>
  );
}

/** Step 3: a first name and a grade. Nothing else is asked here. */
export function ChildStep() {
  const [res, act, pending] = useActionState<ActionResult | null, FormData>(addChildAndContinue as Act, null);
  return (
    <form action={act} className="ap-form" data-testid="child-form">
      <label className="ap-label" htmlFor="child-name">First name or nickname</label>
      <input id="child-name" name="nickname" className="ap-input" data-testid="child-name" maxLength={NICKNAME_MAX} autoComplete="off" required />
      <label className="ap-label" htmlFor="child-grade">Grade</label>
      <select id="child-grade" name="grade" className="ap-input" data-testid="child-grade" defaultValue="" required>
        <option value="" disabled>Choose a grade</option>
        {GRADES.map((g) => <option key={g} value={g}>{gradeLabel(g)}</option>)}
      </select>
      <Problem r={res} />
      <button className="ap-btn" type="submit" disabled={pending} data-testid="child-continue">{pending ? "One moment…" : "Continue"}</button>
    </form>
  );
}
