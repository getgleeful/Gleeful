import { create } from "zustand";
import { languageOf, type LanguageId } from "@/lib/learner/languages";
import { MODEL_BUILD } from "./mode";
import { getTesterCode } from "./tester";
import { BRAIN_ENDPOINT } from "./protocol";
import { CHILD_ID_RE, childDisplayName } from "@/lib/learner/child";
import { isValidGrade } from "@/lib/learner/grades";
import { isAvatarId, type AvatarId } from "@/lib/learner/avatars";

/**
 * Can THIS visitor actually reach the AI right now? Honesty copy ("AI teacher",
 * "answers come from an AI") must follow this, never the build flag alone: a model
 * build behind the tester gate gives every visitor without the code the script,
 * and they must not be told they are talking to an AI.
 *
 * `configured` is from GET /api/brain (key present, not disabled, gate not
 * misconfigured). Undefined = not asked yet or could not tell → treated as NO.
 */
export interface Reach {
  configured: boolean | undefined;
  /** A private-test passcode is accepted by this deployment. */
  testerRequired: boolean;
  /** This tab holds a passcode. */
  hasCode: boolean;
  /** This browser has a verified parent session, and that parent's consent for the current wording is on file. */
  signedIn?: boolean;
  consented?: boolean;
  /** Billing: this parent has a trial or plan with allowance left (true while payments are off). Undefined = unknown, treated as yes; the server still decides. */
  entitled?: boolean;
}

/**
 * Nobody reaches the model anonymously: they need a signed-in parent WITH consent,
 * or a private-test passcode. Anything else gets the script, and the copy says so.
 */
export function aiReachable(modelBuild: boolean, r: Reach): boolean {
  const asParent = r.signedIn === true && r.consented === true && r.entitled !== false;
  const asTester = r.testerRequired && r.hasCode;
  return modelBuild && r.configured === true && (asParent || asTester);
}

/** What the screen shows. Starts false: the scripted (non-AI) copy until the probe says otherwise. */
/** `renew`: a signed-in parent whose permission is not on file for the CURRENT wording (the wording changed): ask a grown-up to agree again. */
export const useReach = create<{ ai: boolean; renew?: boolean }>(() => ({ ai: false }));

/** A child as the lesson screen knows them: the parent's own saved first name and grade, sent by our server to the signed-in parent's browser. */
export interface LessonChild { id: string; name: string; grade: number; avatar?: AvatarId | null; /** Lesson language (languages.ts); the microphone listens in it. */ language?: LanguageId }
const CHILD_KEY = "gleeful.child";
/**
 * Who is learning. `children` is the signed-in parent's list (empty for a visitor); `child` is the one picked:
 * the only child, or the one tapped under "Who's learning?" (remembered for this tab). Null = nobody named, and the
 * tutor then uses no name.
 */
export const useChild = create<{ children: LessonChild[]; child: LessonChild | null }>(() => ({ children: [], child: null }));
export const currentChild = (): LessonChild | null => useChild.getState().child;
export function chooseChild(id: string) {
  const c = useChild.getState().children.find((x) => x.id === id);
  if (!c) return;
  useChild.setState({ child: c });
  try { sessionStorage.setItem(CHILD_KEY, c.id); } catch { /* private mode: the pick lasts for this page */ }
}
/** The picture a child just picked, shown at once (the server saves it separately; see src/app/learn/avatarAction.ts). */
export function setChildAvatar(id: string, avatar: AvatarId | null) {
  const st = useChild.getState();
  const children = st.children.map((c) => (c.id === id ? { ...c, avatar } : c));
  useChild.setState({ children, child: st.child?.id === id ? { ...st.child, avatar } : st.child });
}
/** The server's list, checked again here (a name is drawn on screen and spoken): anything odd is dropped. */
export function parseChildren(v: unknown): LessonChild[] {
  if (!Array.isArray(v)) return [];
  const out: LessonChild[] = [];
  for (const x of v.slice(0, 8)) {
    const o = x as { id?: unknown; name?: unknown; grade?: unknown; avatar?: unknown; language?: unknown } | null;
    const name = childDisplayName(o?.name);
    if (!o || typeof o.id !== "string" || !CHILD_ID_RE.test(o.id) || !name || !isValidGrade(o.grade)) continue;
    out.push({ id: o.id.toLowerCase(), name, grade: o.grade, avatar: isAvatarId(o.avatar) ? o.avatar : null, language: languageOf(o.language) });
  }
  return out;
}
function setChildren(children: LessonChild[]) {
  let remembered: string | null = null;
  try { remembered = sessionStorage.getItem(CHILD_KEY); } catch { /* none */ }
  const child = children.find((c) => c.id === remembered) ?? (children.length === 1 ? children[0] : null);
  useChild.setState({ children, child });
}

/** Probe result shared with ClaudeBrain so the page asks the server once. */
const probe: { configured: boolean | undefined; testerRequired: boolean; signedIn: boolean; consented: boolean; entitled: boolean; asked: Promise<void> | null } =
  { configured: undefined, testerRequired: false, signedIn: false, consented: false, entitled: true, asked: null };

export function probeState() { return { configured: probe.configured, testerRequired: probe.testerRequired, signedIn: probe.signedIn, consented: probe.consented, entitled: probe.entitled }; }
export function resetReach() { probe.configured = undefined; probe.testerRequired = false; probe.signedIn = false; probe.consented = false; probe.entitled = true; probe.asked = null; useReach.setState({ ai: false }); useChild.setState({ children: [], child: null }); }
/** The server said this visitor has no access after all (signed out, consent withdrawn): stop claiming an AI teacher. */
export function noteAccessLost() { probe.signedIn = false; probe.consented = false; useChild.setState({ children: [], child: null }); }

/** The server said this parent has no trial/plan (or used the allowance): stop claiming an AI teacher. */
export function noteEntitlementLost() { probe.entitled = false; }

/** Recompute what the screen may claim (call after the probe, or after the tester code changes). */
export function refreshReach(modelBuild = MODEL_BUILD) {
  const ai = aiReachable(modelBuild, { configured: probe.configured, testerRequired: probe.testerRequired, hasCode: !!getTesterCode(), signedIn: probe.signedIn, consented: probe.consented, entitled: probe.entitled });
  const renew = probe.signedIn && !probe.consented && probe.configured === true;
  const st = useReach.getState();
  if (st.ai !== ai || !!st.renew !== renew) useReach.setState({ ai, renew });
}

/**
 * One GET per page. A 200 {configured:boolean} is believed; anything else (network,
 * 404, odd body) leaves `configured` undefined, so the copy stays non-AI and the POST
 * path still decides.
 */
export function probeBrain(f: typeof fetch = (...a) => fetch(...a), endpoint = BRAIN_ENDPOINT, modelBuild = MODEL_BUILD): Promise<void> {
  if (!probe.asked) {
    probe.asked = (async () => {
      try {
        const res = await f(endpoint, { method: "GET", credentials: "same-origin", cache: "no-store" });
        if (res.ok) {
          const j = (await res.json()) as { configured?: unknown; testerRequired?: unknown; signedIn?: unknown; consented?: unknown; entitled?: unknown; children?: unknown };
          if (typeof j.configured === "boolean") probe.configured = j.configured;
          probe.testerRequired = j.testerRequired === true;
          probe.signedIn = j.signedIn === true;
          probe.consented = j.consented === true;
          probe.entitled = j.entitled !== false;
          setChildren(probe.signedIn && probe.consented ? parseChildren(j.children) : []);
        }
      } catch { /* cannot tell */ }
    })();
  }
  return probe.asked.then(() => refreshReach(modelBuild));
}
