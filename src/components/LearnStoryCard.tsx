"use client";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { drawVisual } from "@/lib/story/drawVisual";
import { visualById } from "@/lib/story/visuals";
import { LEARN_STORY } from "@/lib/learn/story";
import { eraAllowed, eraReady, prepareEraFiles } from "@/lib/story/eraClient";
import { fx } from "@/components/scene/shared";

/** The stage stays in the scene this long after the card goes (a story step, a new turn): then the warp brings the classroom back. */
const ERA_LEAVE_MS = 2600;

/**
 * The /learn story card: the picture for the beat being told (a flag or a card drawn in code from the fixed table, nothing
 * fetched), the "Would you like to know more?" pause, and the one check question. Everything it shows passed
 * src/lib/learn/story.ts in the browser. Honest labels sit with every picture. Design laws: one picture and one thing to do
 * at a time; Yes / Not now are real buttons (44px) and Escape means Not now; focus never moves on a timer; reduced motion
 * turns the entrance and the pulse into nothing.
 */
/** Resolves once the display face can be used on a canvas (or at once where the Font Loading API is missing). Never rejects. */
function fontsReady(): Promise<void> {
  try {
    const f = typeof document !== "undefined" ? document.fonts : undefined;
    if (!f?.load) return Promise.resolve();
    return f.load(`800 48px "Unbounded Variable"`).then(() => undefined, () => undefined);
  } catch { return Promise.resolve(); }
}

function Pic({ visual, card }: { visual: string; card: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [font, setFont] = useState(0);
  useEffect(() => { let on = true; void fontsReady().then(() => { if (on) setFont(1); }); return () => { on = false; }; }, []);
  useEffect(() => {
    const c = ref.current, ctx = c?.getContext("2d");
    if (c && ctx) drawVisual(ctx, c.width, c.height, visual, card);
  }, [visual, card, font]);
  return <canvas ref={ref} width={600} height={400} className="ls-pic" data-testid="learn-pic" data-visual={visual} aria-hidden />;
}

export default function LearnStoryCard() {
  const L = useSession((s) => s.learn);
  const teacher = useSession((s) => s.teacher);
  const phaseRef = useRef<string | null>(null);
  phaseRef.current = L?.phase ?? null;
  const idle = useSession((s) => s.conv.state === "idle");
  // Escape at the pause means "Not now" (never from inside a text field, which has its own Escape).
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (phaseRef.current !== "pause" && phaseRef.current !== "choose")) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (phaseRef.current === "choose") session.storyChoose("quick"); // Escape at the chooser = the quick version; nothing ever auto-advances
      else session.storyNotNow();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);
  // ---- 3D era scene (same stage and rules as the landing; opt-in + device gate in eraClient). The picture beat falls back to the card whenever the scene is not on.
  const eraOn = useSession((s) => !!s.eraStage);
  const shot = L?.eraShot ?? null, next = L?.eraNext ?? null, key = L?.key ?? -1, count = L?.count ?? 0, has = !!L;
  useEffect(() => { if (next && eraAllowed()) void prepareEraFiles(next); }, [next]); // files load while the chooser is on screen
  useEffect(() => {
    if (shot && eraReady(shot.era)) { session.tasteEra({ ...shot, quick: count === 1 }); return; }
    if (shot && eraAllowed()) { // another era than the one on stage (part 2) and its files are not here yet: load them, drop the old scene (cards meanwhile; the next step may warp in)
      const on = useSession.getState().eraStage;
      if (on && on.era !== shot.era) { void prepareEraFiles(shot.era); session.tasteEra(null); }
      return;
    }
    if (has) return;
    const t = setTimeout(() => { if (!useSession.getState().learn) session.tasteEra(null); }, ERA_LEAVE_MS);
    return () => clearTimeout(t);
  }, [shot, key, count, has]);
  useEffect(() => () => { session.tasteEra(null); fx.eraInset = 0; fx.eraTop = 0; }, []);
  // The footer (caption, card, choices) covers the bottom of the canvas: tell the camera so Leo is framed above it.
  useEffect(() => {
    if (!eraOn) { fx.eraInset = 0; fx.eraTop = 0; return; }
    const upd = () => {
      const foot = document.querySelector("footer.bottom"), cv = document.querySelector("canvas");
      if (!foot || !cv) { fx.eraInset = 0; return; }
      const f = foot.getBoundingClientRect(), v = cv.getBoundingClientRect();
      fx.eraInset = v.height > 0 ? Math.min(0.6, Math.max(0, (v.bottom - f.top + 14) / v.height)) : 0;
      const tg = document.querySelector('[data-testid="era-label"]')?.getBoundingClientRect();
      fx.eraTop = v.height > 0 && tg ? Math.min(0.3, Math.max(0, (tg.bottom + 8 - v.top) / v.height)) : 0.1;
    };
    upd();
    const t = setInterval(upd, 250);
    window.addEventListener("resize", upd);
    return () => { clearInterval(t); window.removeEventListener("resize", upd); fx.eraInset = 0; fx.eraTop = 0; };
  }, [eraOn]);
  if (!L) return null;
  const name = teacher === "mia" ? "Mia" : "Leo";
  // The picture belongs to the beat being told. At the pause and the check the question is the one thing on the card (one thing to do).
  const showPic = L.beat && L.beat.visual !== "scene" && L.phase === "beat" && !eraOn; // the 3D scene replaces the card picture while it is on
  const def = L.beat ? visualById(L.beat.visual) : undefined;
  const card = L.beat?.card ?? null;
  return (
    <section className={`lstory ${L.phase}${L.sober ? " sober" : ""}${eraOn ? " era" : ""}`} data-testid="learn-story" data-phase={L.phase} data-part={L.part} aria-label={L.phase === "check" ? "A question about the story" : "The story"} data-sober={L.sober ? "1" : "0"}>
      <button className="ghost icon widget-close" aria-label="Close the story card" onClick={() => session.storyClose()}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" fill="none" /></svg>
      </button>
      {showPic && L.beat && (
        <figure className="ls-fig" key={L.phase === "beat" ? L.key : "held"}>
          <Pic visual={L.beat.visual} card={card} />
          <figcaption className="ls-label" data-testid="learn-label">{def ? `${def.name[0].toUpperCase()}${def.name.slice(1)}. ${def.label}` : "A simple card made by the app."}</figcaption>
        </figure>
      )}
      {(L.phase === "beat" || L.phase === "pause" || L.phase === "waiting") && (
        <div className="ls-progress" data-testid="learn-progress" role="img" aria-label={`Part ${L.part}, step ${Math.min(L.idx + 1, L.count)} of ${L.count}`}>
          {Array.from({ length: L.count }, (_, i) => <i key={i} className={i <= L.idx ? "on" : ""} />)}
          <span aria-hidden>Part {L.part}</span>
        </div>
      )}

      {L.phase === "choose" && (
        <div className="ls-ask" role="group" aria-label="How much would you like to hear?" data-testid="learn-choose">
          <p className="ls-q">{L.sober ? "This is a serious part of history. How much would you like to hear?" : "How much would you like to hear?"}</p>
          <div className="ls-btns">
            <button className="primary small" data-testid="learn-full" disabled={!idle} onClick={() => session.storyChoose("full")}>{LEARN_STORY.fullLabel}</button>
            <button className="ghost" data-testid="learn-quick" disabled={!idle} onClick={() => session.storyChoose("quick")}>{LEARN_STORY.quickLabel}</button>
          </div>
          <p className="ls-note ls-hint">Esc picks the quick version.</p>
        </div>
      )}

      {(L.phase === "pause" || L.phase === "waiting") && L.pause && (
        <div className="ls-ask" role="group" aria-label="Want to know more?" data-testid="learn-pause">
          <p className="ls-q">{L.pause.question}</p>
          {L.failed && <p className="ls-note" data-testid="learn-failed">That part didn&apos;t come through, and that&apos;s on us. Tap Yes to try again, or Not now.</p>}
          <div className="ls-btns">
            <button className="primary small" data-testid="learn-yes" disabled={L.phase === "waiting"} onClick={() => session.storyMore()}>
              {L.phase === "waiting" ? `${name} is getting the next part…` : LEARN_STORY.yesLabel}
            </button>
            <button className="ghost" data-testid="learn-notnow" disabled={L.phase === "waiting"} onClick={() => session.storyNotNow()}>{LEARN_STORY.notNowLabel}</button>
          </div>
        </div>
      )}

      {L.phase === "check" && L.check && (
        <div className="ls-ask" role="group" aria-label={L.check.question} data-testid="learn-check">
          <p className="ls-q">{L.check.question}</p>
          <div className="ls-opts">
            {L.check.options.map((o, i) => {
              const done = L.picked !== null;
              const right = done && i === L.check!.correctIndex;
              const wrong = done && i === L.picked && !right;
              return (
                <button key={i} data-testid={`learn-opt-${i}`} className={`${right ? "right" : ""} ${wrong ? "wrong" : ""} ${done && L.picked === i ? "picked" : ""}`} disabled={done} aria-disabled={done}
                  onClick={() => session.storyAnswer(i)}>
                  <span>{o}</span>
                  {right && <b className="ls-mark"> Right answer</b>}
                  {wrong && <b className="ls-mark"> Your pick</b>}
                </button>
              );
            })}
          </div>
          {L.result && (
            <p className={`ls-result ${L.result.correct ? "yes" : "no"}`} data-testid="learn-result">{L.result.show}</p>
          )}
        </div>
      )}
    </section>
  );
}
