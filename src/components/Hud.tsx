"use client";
import { cameBack, clearLesson, savedLesson, type SavedLesson } from "@/lib/session/resume";
import WeatherVeil from "./WeatherVeil";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { LOOKS, type TeacherId } from "@/lib/teacher/rig";
import { WORLDS } from "@/lib/worlds/registry";
import { MODEL_BUILD } from "@/lib/brain/mode";
import { chooseChild, probeBrain, setChildAvatar, useChild, useReach, type LessonChild } from "@/lib/brain/reach";
import { AVATARS, avatarLabel, avatarSrc, type AvatarId } from "@/lib/learner/avatars";
import { saveAvatar } from "@/app/learn/avatarAction";
import { probeVoice } from "@/lib/voice/elevenSpeak";
import { PERSONA } from "@/lib/teacher/persona";
import KitPanel from "./KitPanel";
import GamePanel from "./GamePanel";
import { playPreview, stopPreview } from "@/lib/voice/preview";
import { actors } from "./scene/TeacherActor";
import WidgetPanel from "./WidgetPanel";
import StoryPanel from "./StoryPanel";
import LearnStoryCard from "./LearnStoryCard";
import UsageMeter from "./UsageMeter";
import { fetchChildUsage } from "@/lib/billing/usageClient";
import type { ChildUsage } from "@/lib/billing/usage";

const TEACHERS: TeacherId[] = ["leo", "mia"];
/** One-line personality for the picker. Flavour only: it makes no claim about what the teacher can do. */
/** What each tutor says about themselves on the start screen (src/lib/teacher/persona.ts). */
const TAGLINE: Record<TeacherId, string> = { leo: PERSONA.leo.card, mia: PERSONA.mia.card };

/**
 * The tutor's picture on the start screen: a head-and-shoulders render of the SAME 3D model the child meets in the
 * classroom (scripts/teacher-cutouts/encode-faces.mjs; ASSET_LICENSES.md). Decorative: the button carries the name.
 */
function Portrait({ id }: { id: TeacherId }) {
  return (
    <picture>
      <source type="image/avif" srcSet={`/assets/app/${id}-face-200.avif 1x, /assets/app/${id}-face-400.avif 2x`} />
      <img className="face" src={`/assets/app/${id}-face-200.webp`} srcSet={`/assets/app/${id}-face-200.webp 1x, /assets/app/${id}-face-400.webp 2x`} width={200} height={200} alt="" decoding="async" draggable={false} />
    </picture>
  );
}

/* Icons are inline SVG (not emoji) so they look the same on every phone. */
const Icon = {
  mic: <svg viewBox="0 0 24 24" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7" fill="none" /></svg>,
  send: <svg viewBox="0 0 24 24" aria-hidden><rect x="6.5" y="6.5" width="11" height="11" rx="2.5" /></svg>,
  keys: <svg viewBox="0 0 24 24" aria-hidden><rect x="3" y="6" width="18" height="12" rx="3" fill="none" /><path d="M7 10h.01M10.5 10h.01M14 10h.01M17.5 10h.01M8 14h8" fill="none" /></svg>,
  again: <svg viewBox="0 0 24 24" aria-hidden><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5" fill="none" /></svg>,
  hand: <svg viewBox="0 0 24 24" aria-hidden><rect x="6" y="6" width="12" height="12" rx="2.5" /></svg>,
  words: <svg viewBox="0 0 24 24" aria-hidden><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4 3.5V16h0a2 2 0 0 1-2-2z" fill="none" /><path d="M8 9h8M8 12h5" fill="none" /></svg>,
  close: <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" fill="none" /></svg>,
  info: <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="8.5" fill="none" /><path d="M12 11v5M12 8h.01" fill="none" /></svg>,
};

/** What a grown-up needs to know about the mic. A privacy fact: it stays readable on the start screen and in the lesson's info panel. */
export const MIC_FACT = "Gleeful does not record voice. When the mic is on, your browser sends your speech to its own service (Google, Microsoft or Apple) to turn it into text.";

/**
 * Start screen. AI wording follows `useReach().ai` (can THIS visitor reach the AI:
 * key + switched on + a signed-in parent with permission, or a tester code), never the build flag alone.
 */
function Onboarding() {
  const ai = useReach((s) => s.ai);
  const renew = useReach((s) => !!s.renew);
  const child = useChild((s) => s.child);
  const kids = useChild((s) => s.children);
  useEffect(() => { if (MODEL_BUILD) void probeBrain(); void probeVoice(); }, []); // the voice is asked early, so the first hello is not spoken before we know which voice may speak
  if (renew) return (
    // The permission wording changed since this parent agreed: no AI and no child names until a grown-up agrees again.
    <div className="start" data-testid="renew-consent">
      <h1 data-testid="start-title">Grown-up check</h1>
      <p className="lead">To use Gleeful fully, a grown-up needs to read how it works and say yes. It takes about a minute, then the AI tutor can teach.</p>
      <a className="primary start-renew" href="/start" data-testid="renew-go">Read and agree</a>
      <nav className="start-links" aria-label="For grown-ups">
        <a href="/parent">For parents</a>
        <a href="/privacy">Privacy</a>
        <SignOutLink />
      </nav>
    </div>
  );
  return <OnboardingView ai={ai} child={child} kids={kids} />;
}

/** The family already picked who is learning on this page load (module-level, so it survives the start screen coming back after a lesson). */
let profileChosen = false;

/** The start screen itself; `ai` = can this visitor reach the AI (see reach.ts). Exported for the honesty test. */
export function OnboardingView({ ai, child = null, kids = [] }: { ai: boolean; child?: LessonChild | null; kids?: LessonChild[] }) {
  const teacher = useSession((s) => s.teacher);
  const previewing = useSession((s) => s.previewing);
  const status = useSession((s) => s.status);
  const pick = (id: TeacherId) => {
    session.chooseTeacher(id);
    void playPreview(id, () => actors[id]?.animator.gestureNow("wave"));
  };
  // Family plan (more than one child): first a profile screen, like the ones families know from TV apps (Kiko, 11 Dec 2026:
  // "that netflix profiles would be nice for those on family plan"). Asked once per page load; "Not <name>? Switch" brings it back.
  const [profiles, setProfiles] = useState(() => kids.length > 1 && !profileChosen);
  // A lesson this tab was in before a refresh (read after mount: the server never knows about it).
  const [saved, setSaved] = useState<SavedLesson | null>(null);
  useEffect(() => {
    // The child list arrives after the first paint. A family with several children normally picks a profile first; after a
    // refresh in the middle of a lesson, the child who was learning is chosen again so the lesson can carry on.
    if (!cameBack()) clearLesson(); // a fresh visit is a new lesson; only a refresh (or Back) carries one on
    const any = savedLesson();
    if (any?.child && !profileChosen && kids.some((k) => k.id === any.child)) { chooseChild(any.child); profileChosen = true; setProfiles(false); }
    else if (kids.length > 1 && !profileChosen) setProfiles(true);
    setSaved(savedLesson(child?.id ?? null));
  }, [kids.length, child?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The child's own picture (11 Dec 2026): picked from our fixed set, saved on the account so it follows them to any device.
  const [picking, setPicking] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const saveSeq = useRef(0);
  // Keyboard and screen readers: each of the three start screens announces itself when it appears.
  const title = useRef<HTMLHeadingElement>(null);
  const screen = picking ? "avatars" : profiles && kids.length > 1 ? "profiles" : "tutors";
  const firstScreen = useRef(true);
  useEffect(() => { if (firstScreen.current) { firstScreen.current = false; return; } title.current?.focus({ preventScroll: true }); }, [screen]);
  const pickAvatar = (id: AvatarId) => {
    if (!child) return;
    setChildAvatar(child.id, id); // shown at once
    setPicking(false); setSaveNote("");
    const n = ++saveSeq.current; // only the latest pick may report (two quick picks can answer out of order)
    const failed = () => { if (n === saveSeq.current) setSaveNote("We couldn't save your picture just now. It will show here until you leave."); };
    void saveAvatar(child.id, id).then((ok) => { if (!ok) failed(); }).catch(failed);
  };
  if (picking && child) return (
    <div className="start profiles avatars" data-testid="avatars">
      <h1 data-testid="start-title" ref={title} tabIndex={-1}>Pick your picture, {child.name}!</h1>
      <div className="avatar-grid" role="group" aria-label="Choose a picture">
        {AVATARS.map((a) => (
          <button key={a.id} type="button" className={`avatar-opt${child.avatar === a.id ? " on" : ""}`} data-testid={`avatar-${a.id}`} aria-label={a.label} aria-pressed={child.avatar === a.id} onClick={() => pickAvatar(a.id)}>
            <img src={avatarSrc(a.id)} alt="" width={96} height={96} draggable={false} />
          </button>
        ))}
      </div>
      <button type="button" className="switch-child" data-testid="avatar-skip" onClick={() => setPicking(false)}>{child.avatar ? "Keep my picture" : "Not now"}</button>
    </div>
  );
  if (profiles && kids.length > 1) return (
    <div className="start profiles" data-testid="profiles">
      <h1 data-testid="start-title" ref={title} tabIndex={-1}>Who&rsquo;s learning today?</h1>
      <div className="profile-grid" role="group" aria-label="Choose who is learning">
        {kids.map((k, i) => (
          <button key={k.id} type="button" className="profile" data-testid={`profile-${i}`} onClick={() => { chooseChild(k.id); profileChosen = true; setProfiles(false); if (!k.avatar) setPicking(true); /* first time: pick a picture */ }}>
            <Face child={k} i={i} />
            <b>{k.name}</b>
            {k.grade >= 1 && <small>Grade {k.grade}</small>}
          </button>
        ))}
      </div>
      <nav className="start-links" aria-label="For grown-ups">
        <a href="/parent">For parents</a>
        <a href="/privacy">Privacy</a>
        <SignOutLink />
      </nav>
    </div>
  );
  if (saved) {
    const who = LOOKS[saved.teacher].name;
    return (
      <div className={`start resume ${saved.teacher}`} data-testid="resume">
        <h1 data-testid="start-title" ref={title} tabIndex={-1}>{child ? `Welcome back, ${child.name}!` : "Welcome back!"}</h1>
        <p className="lead">{saved.world === "classroom" ? `You were learning with ${who}.` : `You were in ${WORLDS[saved.world].title} with ${who}.`}</p>
        <span className="resume-face" aria-hidden><Portrait id={saved.teacher} /></span>
        <button className="go" data-testid="resume-go" disabled={status === "connecting"} onClick={() => { stopPreview(); void session.start(saved); }}>
          {status === "connecting" ? "Getting ready…" : `Continue with ${who}`}
        </button>
        <button type="button" className="switch-child" data-testid="resume-over" onClick={() => { clearLesson(); setSaved(null); }}>Start a new lesson</button>
        <small className="fine">{ai ? "Leo and Mia are AI tutors and can make mistakes." : "This sample lesson uses prepared answers, not AI."}</small>
        <nav className="start-links" aria-label="For grown-ups">
          <a href="/parent">For parents</a>
          <a href="/privacy">Privacy</a>
          {child && <SignOutLink />}
        </nav>
      </div>
    );
  }
  const lead = child
    ? "Who would you like to learn with today?"
    : "Tap Leo or Mia to hear them say hi."; // whether they are AI is said in the small print below, where it is always true for this visitor
  return (
    <div className="start" data-testid="onboarding">
      <h1 data-testid="start-title" ref={title} tabIndex={-1}>{child ? `Hi, ${child.name}!` : "Choose your tutor"}</h1>
      <p className="lead">{lead}</p>
      {child && (
        <div className="me" data-testid="me">
          <Face child={child} i={Math.max(0, kids.findIndex((k) => k.id === child.id))} small />
          <button type="button" className="switch-child" data-testid="change-avatar" onClick={() => { stopPreview(); setPicking(true); }}>{child.avatar ? "Change picture" : "Pick your picture"}</button>
          {kids.length > 1 && <button type="button" className="switch-child" data-testid="switch-child" onClick={() => { stopPreview(); setProfiles(true); }}>Not {child.name}? Switch</button>}
        </div>
      )}
      {saveNote && <p className="save-note" role="status" data-testid="avatar-note">{saveNote}</p>}
      <div className="pick">
        {TEACHERS.map((id) => (
          <button key={id} type="button" className={`teacher-card ${id} ${teacher === id ? "on" : ""}`} data-testid={`pick-${id}`} onClick={() => pick(id)} aria-pressed={teacher === id} aria-label={`${LOOKS[id].name}. ${TAGLINE[id]}`}>
            <span className="portrait" aria-hidden><Portrait id={id} /></span>
            <span className="meta" aria-hidden>
              <b>{LOOKS[id].name}</b>
              <span className="blurb">{TAGLINE[id]}</span>
              <small>{previewing === id ? "Saying hi…" : teacher === id ? "Picked" : "Tap to hear"}</small>
            </span>
          </button>
        ))}
      </div>
      <button className="go" data-testid="start" disabled={!teacher || status === "connecting"} onClick={() => { stopPreview(); void session.start(); }}>
        {status === "connecting" ? "Getting ready…" : teacher ? `Start with ${LOOKS[teacher].name}` : "Pick a tutor"}
      </button>
      <small className="fine">
        {/* One line here (founder, 12 Dec 2026); what the mic does is in the lesson's info panel and the Privacy Notice. */}
        {ai ? "Leo and Mia are AI tutors and can make mistakes." : "This sample lesson uses prepared answers, not AI."}
      </small>
      <nav className="start-links" aria-label="For grown-ups">
        <a href="/parent">For parents</a>
        <a href="/privacy">Privacy</a>
        {child && <SignOutLink />}
      </nav>
      {/* A visitor gets the short prepared lesson; the full AI tutor needs a grown-up (founder, 12 Dec 2026). */}
      {!ai && !child && (
        <p className="start-trial fine" data-testid="start-trial">
          This is a short sample. For the full AI tutor, a grown-up can <a href="/sign-in">start the 7-day free trial</a>.
        </p>
      )}
    </div>
  );
}

/**
 * The line shown above answer buttons: the tutor's last question (its final sentence ending in "?"), or, when the tutor
 * did not ask one, its last sentence, so the buttons always have their context. Words are the tutor's own, already said.
 */
export function askLine(text: string): string {
  // A sentence ends at . ! ? (or the full-width ？) followed by a space, so "3.5" and "3.25?" stay whole.
  const parts = text.replace(/\s+/g, " ").trim().split(/(?<=[.!?\uFF1F]["'\u201D\u2019]?)\s+/).filter(Boolean);
  if (!parts.length) return "";
  const q = [...parts].reverse().find((p) => /[?\uFF1F]["'\u201D\u2019]?$/.test(p));
  return q ?? parts[parts.length - 1];
}

function QuestionCard() {
  const q = useSession((s) => s.question);
  if (!q) return null;
  const def = WORLDS[q.world].questions[q.id];
  if (!def) return null;
  return (
    <div className="question" data-testid="question" role="group" aria-label={def.prompt}>
      <p>{def.prompt}</p>
      <div className="opts">
        {def.options.map((o) => (
          <button key={o.id} data-testid={`answer-${o.id}`} onClick={() => session.answer(o.id)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

function InspectCard() {
  const inspecting = useSession((s) => s.inspecting);
  const world = useSession((s) => s.world);
  const w = WORLDS[world];
  const item = inspecting ? w.interactive[inspecting] : null;
  if (!item) return null;
  const src = w.sources.find((x) => item.inspect.factIds.some((f) => w.facts.find((ff) => ff.id === f)?.sourceId === x.id));
  return (
    <aside className="inspect" data-testid="inspect">
      <small>Look closer</small>
      <b>{item.inspect.title}</b>
      <p>{item.inspect.body}</p>
      {item.inspect.hint && <p className="hint">{item.inspect.hint}</p>}
      {src && <a href={src.url} target="_blank" rel="noreferrer">Source: {src.title}</a>}
      <button className="ghost small inspect-close" onClick={() => session.closeInspect()} aria-label={item.inspect.closeLabel ?? "Put it back"}>{item.inspect.closeLabel ?? "Put it back"}</button>
    </aside>
  );
}

function SourcesButton() {
  const world = useSession((s) => s.world);
  const [open, setOpen] = useState(false);
  const w = WORLDS[world];
  if (!w.sources.length) return null;
  return (
    <>
      <button className="ghost icon" aria-label="Where these facts come from" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{Icon.info}</button>
      {open && (
        <div className="sources" role="dialog" aria-label="Sources">
          <b>Where these facts come from</b>
          {w.sources.map((s) => <a key={s.id} href={s.url} target="_blank" rel="noreferrer">{s.title}</a>)}
          <small>Fact check status: {w.reviewStatus}.</small>
          <button className="ghost small" onClick={() => setOpen(false)}>Close</button>
        </div>
      )}
    </>
  );
}

/** The mic's glow follows the child's voice while listening (a CSS variable, no re-renders). */
function useVoiceGlow(listening: boolean) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!listening) { el.style.setProperty("--lvl", "0"); return; }
    let raf = 0, lvl = 0;
    const tick = () => {
      const target = Math.min(1, session.inputLevel() * 8);
      lvl += (target - lvl) * 0.25;
      el.style.setProperty("--lvl", lvl.toFixed(3));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [listening]);
  return ref;
}

const STATE_LABEL: Record<string, string> = { offline: "", idle: "", listening: "Listening", thinking: "Thinking", speaking: "Speaking" };

export default function Hud() {
  const brainKind = useSession((s) => s.brainKind);
  const brainHello = useSession((s) => s.brainHello);
  const status = useSession((s) => s.status);
  const conv = useSession((s) => s.conv);
  const banner = useSession((s) => s.banner);
  const micAvailable = useSession((s) => s.micAvailable);
  const listening = useSession((s) => s.listening);
  const interim = useSession((s) => s.interim);
  const transcript = useSession((s) => s.transcript);
  const caption = useSession((s) => s.caption);
  const choices = useSession((s) => s.choices);
  const choicesTurn = useSession((s) => s.choicesTurn);
  const world = useSession((s) => s.world);
  const transit = useSession((s) => s.transit);
  const teacher = useSession((s) => s.teacher);
  // While a story beat shows its own card, the old pretend picture steps aside (one picture at a time); a "scene" beat brings it back.
  const hidePanel = useSession((s) => !!s.learn && s.learn.phase !== "check" && !!s.learn.beat && s.learn.beat.visual !== "scene");
  const [typing, setTyping] = useState(false);
  const [showWords, setShowWords] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const signedIn = useChild((s) => !!s.child); // a parent account with a child is signed in; a visitor has nothing to sign out of
  // Lesson time left, for the grown-up: read when the lesson menu opens. No price, date or button reaches the child.
  const [usage, setUsage] = useState<ChildUsage | null>(null);
  useEffect(() => {
    if (!infoOpen) return;
    let alive = true;
    void fetchChildUsage().then((u) => { if (alive) setUsage(u); });
    return () => { alive = false; };
  }, [infoOpen]);
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const micRef = useVoiceGlow(listening);
  const live = status === "connected";
  const name = teacher ? LOOKS[teacher].name : "Teacher";
  const notice = transit ? WORLDS[transit.to].simulationNotice : WORLDS[world].simulationNotice;

  useEffect(() => { if (typing) inputRef.current?.focus(); }, [typing]);
  useEffect(() => {
    if (banner?.kind !== "info") return;
    const t = setTimeout(() => useSession.setState((s) => (s.banner === banner ? { banner: null } : {})), 6000);
    return () => clearTimeout(t);
  }, [banner]);
  // Model builds: say so, once, when the AI could not answer and the script took over.
  const aiReach = useReach((s) => s.ai);
  const toldFallback = useRef(false);
  // The opening hello is a fixed line by design: it is not a failed AI answer, so it never raises this note.
  useEffect(() => {
    if (aiReach && live && brainKind === "scripted" && !brainHello && !toldFallback.current) {
      toldFallback.current = true;
      useSession.setState({ banner: { kind: "info", text: `${name} can't connect right now, so this part is a prepared lesson. You can keep going.` } });
    }
  }, [brainKind, brainHello, live, name, aiReach]);
  useEffect(() => { if (!live) { setTyping(false); setShowWords(false); setInfoOpen(false); toldFallback.current = false; } }, [live]);

  const lastTeacher = [...transcript].reverse().find((l) => l.role === "teacher");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    session.sendText(text);
    setText("");
    setTyping(false); // give the screen back to the teacher
  };
  const busy = conv.state === "speaking" || conv.state === "thinking";
  const thinking = conv.state === "thinking";
  const showCaption = !showWords && !!caption && conv.state === "speaking" && lastTeacher?.turnId === conv.turnId;
  // Buttons never stand alone: while answer buttons are up and the tutor has stopped talking, the question they answer stays on screen (founder, 9 Dec 2026).
  // It is the question from the turn that OFFERED these buttons (choicesTurn), so buttons restored after a Stop never sit under a newer, cut-off line.
  const asked = choices.length > 0 && !busy && !showWords && !listening ? [...transcript].reverse().find((l) => l.role === "teacher" && l.turnId === choicesTurn) : undefined;
  const ask = asked ? askLine(asked.text) : "";

  return (
    <div className={`hud ${teacher ?? ""}`}>
      <span id="tap-tag" className="tag" style={{ display: "none" }} aria-hidden>Tap to look closer</span>
      <header className="top">
        {live && (
          <button
            className={`chip badge ${brainKind === "model" ? "ai" : "demo"}`} data-testid="demo-badge" aria-expanded={infoOpen} aria-controls="badge-info"
            aria-label={`${name}: ${brainKind === "model" ? "AI tutor" : "prepared lesson, not AI"}${notice ? ", simulation" : ""}. Tap for details.`}
            onClick={() => setInfoOpen((v) => !v)}
          >
            {/* Just the tutor's name on screen (founder, 10 Dec 2026: "Just leave it as Leo", no "AI tutor" or "Simulation" tags). What answered
                (AI, prepared lesson, sample) and the world's simulation notice stay one tap away in the panel below, and in the button's name. */}
            <span>{name}</span>
            <span className="i" aria-hidden>i</span>
          </button>
        )}
        <span className="grow" />
        {live && (
          <>
            <SourcesButton />
            <button className="ghost icon" onClick={() => setShowWords((v) => !v)} aria-pressed={showWords} aria-label={showWords ? "Hide the words" : "Show the words"}>{Icon.words}</button>
            <button className="ghost icon" onClick={() => session.end()} aria-label="End lesson">{Icon.close}</button>
          </>
        )}
      </header>

      {banner && (
        <div className={`banner ${banner.kind}`} role="status">
          {banner.text}
          <button aria-label="Dismiss" onClick={() => useSession.setState({ banner: null })}>{Icon.close}</button>
        </div>
      )}

      {live && <WeatherVeil />}

      {live && infoOpen && (
        <div className="badge-info" id="badge-info" role="region" aria-label="About this lesson" data-testid="badge-info">
          <p>{brainKind === "model"
            ? `${name} is an AI tutor. AI can make mistakes, and if ${name} can't connect, a prepared lesson answers instead.`
            : aiReach
              ? brainHello
                ? `${name}'s hello is a prepared line. From the first question, ${name} answers with AI, and AI can make mistakes.`
                : `${name} can't connect right now, so this part is a prepared lesson, not AI. You can keep going.`
              : `This sample lesson uses prepared answers, not AI. ${name} understands a set of words here.`}</p>
          <p className="fine">{MIC_FACT}</p>
          {notice && <p>{notice}</p>}
          {usage && <UsageMeter compact fraction={usage.fraction} level={usage.level} label={usage.label} testId="hud-usage" />}
          {usage?.note && <p className="fine" data-testid="hud-usage-note">{usage.note}</p>}
          {signedIn && <nav className="start-links info-links" aria-label="For grown-ups"><a href="/parent">For parents</a><SignOutLink /></nav>}
          <button className="ghost small" onClick={() => setInfoOpen(false)}>Close</button>
        </div>
      )}

      {!live && <Onboarding />}
      {live && <InspectCard />}

      {live && (
        <footer className="bottom">
          {showWords && (
            <div className="words" aria-live="polite">
              {transcript.length === 0 && <p>Your conversation with {name} shows here.</p>}
              {transcript.slice(-6).map((l) => (
                <p key={l.id} className={l.role}><b>{l.role === "child" ? "You" : name}</b> {l.text}</p>
              ))}
            </div>
          )}
          {showCaption && <div className="caption" aria-live="polite" data-testid="caption"><b className="who">{name}</b><span className="say">{caption}</span></div>}
          {!showWords && thinking && !listening && (
            <div className="caption thinking" data-testid="thinking" aria-label={`${name} is thinking`}><b className="who">{name}</b><span className="dots" aria-hidden><i /><i /><i /></span></div>
          )}
          {listening && <div className="caption you" data-testid="interim"><b className="who">You</b><span className="say">{interim || "I'm listening. Tap the mic when you're done."}</span></div>}
          {!hidePanel && <StoryPanel />}
          <LearnStoryCard />
          <WidgetPanel />
          <KitPanel />
          <GamePanel />
          <QuestionCard />
          {ask && <div className="caption ask" data-testid="ask"><b className="who">{name}</b><span className="say">{ask}</span></div>}
          {choices.length > 0 && !busy && (
            <div className="choices" data-testid="choices">
              {choices.map((c) => <button key={c.id} data-testid={`choice-${c.id}`} onClick={() => session.choose(c.id)}>{c.label}</button>)}
            </div>
          )}
          <div className="state" data-testid="state" data-state={conv.state} data-world={world} data-transit={transit ? "1" : "0"} role="status">{STATE_LABEL[conv.state]}</div>
          {typing && (
            <form className="type" onSubmit={submit}>
              <input
                ref={inputRef} data-testid="text-input" value={text} maxLength={500} enterKeyHint="send"
                onChange={(e) => setText(e.target.value)}
                onBlur={() => { if (!text.trim()) setTimeout(() => setTyping(false), 120); }}
                onKeyDown={(e) => { if (e.key === "Escape") setTyping(false); }}
                placeholder={`Type to ${name}…`} aria-label={`Type a message to ${name}`}
              />
              <button className="primary small" type="submit" disabled={!text.trim()}>Send</button>
            </form>
          )}
          <div className="controls">
            <div className="slot left">
              {busy && <button className="stop" data-testid="interrupt" onClick={() => session.interrupt()} aria-label={`Stop ${name}`}>{Icon.hand}<span>Stop</span></button>}
              {!busy && conv.state === "idle" && session.canRepeat() && (
                <button className="ghost againbtn" data-testid="repeat" onClick={() => session.repeat()} aria-label={`Ask ${name} to say that again`}>{Icon.again}<span>Again</span></button>
              )}
            </div>
            <button
              ref={micRef}
              className={`mic ${listening ? "listening" : ""} ${thinking ? "thinking" : ""}`}
              data-testid="mic"
              disabled={!micAvailable}
              onClick={() => session.talk()}
              aria-pressed={listening}
              aria-label={listening ? "Done talking" : micAvailable ? `Tap and talk to ${name}` : "Voice input not available"}
            >
              {micAvailable ? (listening ? Icon.send : Icon.mic) : <span className="nomic" aria-hidden>{Icon.mic}</span>}
            </button>
            <div className="slot right">
              <button className="ghost typebtn" data-testid="type-toggle" onClick={() => setTyping((v) => !v)} aria-pressed={typing} aria-label={typing ? "Close the keyboard" : `Type to ${name} instead`}>{Icon.keys}<span>Type</span></button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

/**
 * Sign out from the lesson (Kiko, 10 Dec 2026: "inside /learn I can't find a way how to sign out"). The same POST form as the
 * parent area (/auth/sign-out: POST only, same-origin only, goes home). Shown only to a signed-in parent, in the grown-up links.
 */
function SignOutLink() {
  return (
    <form action="/auth/sign-out" method="post" className="signout-form">
      <button type="submit" className="link-btn" data-testid="learn-signout">Sign out</button>
    </form>
  );
}

/** A child's face on the start screen: the picture they picked (one of ours), or the first letter of their name in a coloured circle. */
function Face({ child, i, small = false }: { child: LessonChild; i: number; small?: boolean }) {
  return child.avatar
    ? <span className={`profile-face pic${small ? " small" : ""}`}><img src={avatarSrc(child.avatar)} alt={small ? `${child.name}'s picture: ${avatarLabel(child.avatar)}` : ""} width={small ? 56 : 96} height={small ? 56 : 96} draggable={false} /></span>
    : <span className={`profile-face c${i % 4}${small ? " small" : ""}`} aria-hidden>{Array.from(child.name.trim())[0]?.toUpperCase() ?? "?"}</span>;
}
