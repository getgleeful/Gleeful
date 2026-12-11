"use server";
/**
 * Set-up screens: the same checked actions as the parent area (verified session, current consent, row-level security),
 * then back to /start, which decides the next screen from the saved data. Nothing new is stored or trusted here.
 */
import { redirect } from "next/navigation";
import { addLearner, giveConsent, type ActionResult } from "@/app/parent/actions";

export async function agreeAndContinue(prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const r = await giveConsent(prev, fd);
  // A returning family goes back to the classroom; the only accepted value is the fixed word "learn" (never a path from the form).
  if (r.ok) redirect(fd.get("then") === "learn" ? "/learn" : "/start");
  return r;
}

export async function addChildAndContinue(prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  // The child picks Leo or Mia at the start of every session, so there is no tutor question here. The profile still needs a
  // value, so it starts at leo; the live session never reads it as the child's choice.
  fd.set("preferred_teacher", "leo");
  const r = await addLearner(prev, fd);
  if (r.ok) redirect("/start");
  return r;
}
