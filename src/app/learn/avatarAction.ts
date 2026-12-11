"use server";
/**
 * Save the profile picture a child picked on the lesson's start screen. Like the parent-area writes: the signed-in parent is
 * re-checked from the verified session (never from the arguments), the write runs AS that parent so row-level security is the real
 * gate (a forged child id can only ever touch the caller's own rows), the value must be on the fixed list (the database checks it
 * again), and the parent's current permission must be on file. Returns only true or false. Nothing is logged.
 */
import { createServerSupabase } from "@/lib/supabase/server";
import { currentParentId, hasCurrentConsent } from "@/lib/auth/parent";
import { forgetChildren } from "@/lib/auth/children";
import { isAvatarId } from "@/lib/learner/avatars";
import { CHILD_ID_RE } from "@/lib/learner/child";

export async function saveAvatar(childId: unknown, avatar: unknown): Promise<boolean> {
  if (typeof childId !== "string" || !CHILD_ID_RE.test(childId) || !isAvatarId(avatar)) return false;
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return false;
    const parentId = await currentParentId(supabase);
    if (!parentId || !(await hasCurrentConsent(supabase, parentId))) return false;
    const { data, error } = await supabase.from("learners").update({ avatar }).eq("id", childId).eq("parent_id", parentId).select("id");
    if (error || !data || data.length === 0) return false;
    forgetChildren(parentId);
    return true;
  } catch { return false; }
}
