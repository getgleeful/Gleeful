"use client";
import { useEffect, useMemo, useState } from "react";
import { avatarSrc, isAvatarId } from "@/lib/learner/avatars";
import { minutesText, summarize, type ChildProgress, type Summary, type TopicStage } from "@/lib/progress/summary";

/**
 * A child's progress, from what lessons saved to the family's account (founder, 12 Dec 2026). Runs in the parent's
 * browser so "today" and the days of the week are theirs. Charts are plain SVG and CSS: no library, nothing remote.
 * Every chart has its numbers in words next to it, so colour is never the only way to read it.
 */
export interface ProgressKid { id: string; name: string; avatar: string | null }

const ANSWER_PARTS = [
  { key: "first", label: "Right on the first try", color: "#0E9F8E" },
  { key: "hint", label: "Right after a hint", color: "#BF8A0C" },
  { key: "notYet", label: "Not yet", color: "#5566A8" },
] as const;

function Face({ kid, size = 44 }: { kid: ProgressKid; size?: number }) {
  return isAvatarId(kid.avatar)
    // eslint-disable-next-line @next/next/no-img-element
    ? <img className="pg-face" src={avatarSrc(kid.avatar)} alt="" width={size} height={size} />
    : <span className="pg-face pg-letter" aria-hidden="true" style={{ width: size, height: size }}>{kid.name.slice(0, 1).toUpperCase()}</span>;
}

function WeekBars({ s }: { s: Summary }) {
  const max = Math.max(10, ...s.days.map((d) => d.minutes));
  return (
    <figure className="pg-fig" data-testid="pg-week">
      <figcaption className="pg-cap">Minutes of learning, last 7 days</figcaption>
      <div className="pg-bars" role="img" aria-label={`Minutes of learning each day: ${s.days.map((d) => `${d.label} ${d.minutes}`).join(", ")}.`}>
        {s.days.map((d) => (
          <div key={d.key} className={`pg-bar${d.today ? " today" : ""}${d.minutes ? "" : " zero"}`} data-tip={`${d.label}${d.today ? " (today)" : ""}: ${d.minutes ? minutesText(d.minutes) : "no lesson"}`}>
            <span className="pg-bar-n" aria-hidden="true">{d.minutes || ""}</span>
            <span className="pg-bar-fill" style={{ height: `${d.minutes ? Math.max(6, (d.minutes / max) * 100) : 0}%` }} />
            <span className="pg-bar-day" aria-hidden="true">{d.today ? "Today" : d.label}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

function AnswerRing({ s }: { s: Summary }) {
  const a = s.answers;
  const R = 42, C = 2 * Math.PI * R, GAP = a.total > 1 ? 3 : 0;
  let at = 0;
  const parts = ANSWER_PARTS.map((p) => ({ ...p, n: a[p.key] })).filter((p) => p.n > 0);
  return (
    <div className="pg-ring" data-testid="pg-answers">
      <svg viewBox="0 0 110 110" width="132" height="132" role="img" aria-label={`${a.total} answers: ${ANSWER_PARTS.map((p) => `${a[p.key]} ${p.label.toLowerCase()}`).join(", ")}.`}>
        <circle cx="55" cy="55" r={R} fill="none" stroke="#F1E8D4" strokeWidth="14" />
        {parts.map((p) => {
          const len = (p.n / a.total) * C;
          const seg = <circle key={p.key} cx="55" cy="55" r={R} fill="none" stroke={p.color} strokeWidth="14" strokeLinecap="butt" strokeDasharray={`${Math.max(0.5, len - (parts.length > 1 ? GAP : 0))} ${C}`} strokeDashoffset={-at} transform="rotate(-90 55 55)" />;
          at += len;
          return seg;
        })}
        <text x="55" y="53" textAnchor="middle" className="pg-ring-n">{a.total}</text>
        <text x="55" y="68" textAnchor="middle" className="pg-ring-l">{a.total === 1 ? "answer" : "answers"}</text>
      </svg>
      <ul className="pg-legend">
        {ANSWER_PARTS.map((p) => (
          <li key={p.key}><span className="pg-dot" style={{ background: p.color }} aria-hidden="true" /><b>{a[p.key]}</b> {p.label}</li>
        ))}
      </ul>
    </div>
  );
}

function StageBar({ stage }: { stage: TopicStage }) {
  return <span className={`pg-stage s${stage}`} aria-hidden="true"><i /><i /><i /></span>;
}

function ChildView({ kid, data }: { kid: ProgressKid; data: ChildProgress }) {
  // Days of the week are the parent's own, so the numbers are worked out in the browser, after the page has loaded
  // (on the server "today" could be a different day).
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const s = useMemo(() => summarize(data), [data]);
  if (!ready) return <div className="pg-wait" aria-hidden="true" />;
  if (s.empty) return (
    <div className="pg-empty" data-testid="pg-empty">
      <p><b>No lessons saved for {kid.name} yet.</b></p>
      <p className="fine">After {kid.name}&apos;s next lesson, you will see here how long they learned, what they explored and how their answers went, on any device you sign in on.</p>
      <a className="ap-btn pg-go" href="/learn">Start a lesson</a>
    </div>
  );
  return (
    <div className="pg-body">
      <div className="pg-tiles">
        <div className="pg-tile"><span className="pg-big" data-testid="pg-week-min">{minutesText(s.weekMinutes)}</span><span className="pg-small">learning this week</span></div>
        <div className="pg-tile"><span className="pg-big">{s.weekLessons}</span><span className="pg-small">{s.weekLessons === 1 ? "lesson" : "lessons"} this week</span></div>
        <div className="pg-tile"><span className="pg-big">{s.daysActive}<span className="pg-of"> of 7</span></span><span className="pg-small">days with a lesson</span></div>
      </div>

      <WeekBars s={s} />

      <section className="pg-sec" aria-labelledby={`pg-topics-${kid.id}`}>
        <h3 id={`pg-topics-${kid.id}`}>Topics checked so far</h3>
        {s.topics.length > 0 && <p className="pg-key fine">Each bar has 3 steps: still learning, got it in the lesson, remembered on another day with no hints.</p>}
        {s.topics.length === 0 ? <p className="fine">No check questions answered yet. When the tutor asks one of our prepared questions, the topic shows here.</p> : (
          <ul className="pg-topics" data-testid="pg-topics">
            {s.topics.map((t) => (
              <li key={t.skill}>
                <div className="pg-topic-top"><b>{t.label}</b><span className={`pg-chip s${t.stage}`}>{t.stage === 3 ? "✓ " : ""}{t.status}</span></div>
                <StageBar stage={t.stage} />
                <p className="fine">{t.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="pg-two">
        <section className="pg-sec" aria-labelledby={`pg-ans-${kid.id}`}>
          <h3 id={`pg-ans-${kid.id}`}>How answers went</h3>
          {s.answers.total === 0 ? <p className="fine">No answers saved yet.</p> : <AnswerRing s={s} />}
        </section>
        <section className="pg-sec" aria-labelledby={`pg-games-${kid.id}`}>
          <h3 id={`pg-games-${kid.id}`}>Quick games</h3>
          {s.games.played === 0 ? <p className="fine">No games played yet. {kid.name} can ask the tutor “can we play a game?”</p> : (
            <>
              <p data-testid="pg-games"><b className="pg-mid">{s.games.right} of {s.games.asked}</b> right on the first try, in {s.games.played} {s.games.played === 1 ? "game" : "games"}.</p>
              <ul className="pg-games">
                {s.games.recent.map((g, i) => (
                  <li key={i}><span>{g.what} <span className="pg-where">in {g.where}</span></span><b>{g.score}/{g.total}</b></li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="pg-sec" aria-labelledby={`pg-places-${kid.id}`}>
        <h3 id={`pg-places-${kid.id}`}>Places explored</h3>
        {s.places.length === 0 ? <p className="fine">Only the classroom so far.</p> : (
          <ul className="pg-places" data-testid="pg-places">
            {s.places.map((p) => <li key={p.id}>{p.title}{p.visits > 1 ? <span className="pg-x"> ×{p.visits}</span> : null}</li>)}
          </ul>
        )}
      </section>

      {s.ideas.length > 0 && (
        <section className="pg-sec pg-next" aria-labelledby={`pg-next-${kid.id}`}>
          <h3 id={`pg-next-${kid.id}`}>Things to try next</h3>
          <ul>{s.ideas.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
      )}

      <p className="fine pg-foot">{s.allLessons} {s.allLessons === 1 ? "lesson" : "lessons"} and about {minutesText(s.allMinutes)} in the last 90 days. A visit counts as a lesson after a minute of activity. Time is counted from one message to the next, so it is about right, not exact. We save answers, scores, places and times; never what your child types or says.</p>
    </div>
  );
}

export default function Progress({ kids, data }: { kids: ProgressKid[]; data: Record<string, ChildProgress> | null }) {
  const [pick, setPick] = useState(kids[0]?.id ?? "");
  if (!kids.length) return null;
  const kid = kids.find((k) => k.id === pick) ?? kids[0];
  return (
    <section className="pg" aria-labelledby="pg-h" data-testid="progress">
      <div className="pg-head">
        {kids.length === 1 && <Face kid={kid} />}
        <div>
          <h2 id="pg-h">{kid.name}&apos;s progress</h2>
          {data !== null && <p className="fine">Saved to your account, so you can see it on any device.</p>}
        </div>
      </div>
      {kids.length > 1 && (
        <div className="pg-tabs" role="group" aria-label="Choose a child">
          {kids.map((k) => (
            <button key={k.id} type="button" className={k.id === kid.id ? "on" : ""} aria-pressed={k.id === kid.id} onClick={() => setPick(k.id)}>
              <Face kid={k} size={28} />{k.name}
            </button>
          ))}
        </div>
      )}
      {data === null
        ? <p className="warn" role="status" data-testid="pg-not-ready">Progress can&apos;t be shown right now. Lessons still work. Please try again in a little while.</p>
        : <ChildView key={kid.id} kid={kid} data={data[kid.id] ?? { sessions: [], attempts: [], games: [] }} />}
    </section>
  );
}
