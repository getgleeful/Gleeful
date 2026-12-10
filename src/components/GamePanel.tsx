"use client";
import { useEffect, useRef } from "react";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { LOOKS } from "@/lib/teacher/rig";
import { describeGame, GAME_LABEL, gameStars, gameTotal } from "@/lib/game/spec";

/**
 * A quick game (src/lib/game/spec.ts): quiz, true or false, odd one out, or match the pairs. The tutor supplied only the content,
 * validated twice (server and browser); this component draws it as plain text and big buttons. The app marks every tap from the
 * tutor's own spec, a miss is never a dead end (try another one), and the score goes to the tutor once, at the end.
 */
export default function GamePanel() {
  const game = useSession((s) => s.game);
  const teacher = useSession((s) => s.teacher);
  const state = useSession((s) => s.conv.state);
  // Keyboard and screen-reader users: a tapped answer becomes disabled and a new round or the result replaces the buttons, which would
  // drop focus to the page. When that happens, focus moves to the game card itself.
  const card = useRef<HTMLElement>(null);
  const step = game ? `${game.id}:${game.play.round}:${game.play.wrong.length}:${game.play.solved}:${game.play.done}:${game.play.joined.join("")}` : "";
  useEffect(() => { const el = card.current; if (el && step && (!document.activeElement || document.activeElement === document.body)) el.focus({ preventScroll: true }); }, [step]);
  if (!game) return null;
  const name = teacher ? LOOKS[teacher].name : "your tutor";
  const { spec, play } = game;
  const total = gameTotal(spec);
  const close = (
    <button className="ghost icon widget-close" aria-label="Close the game" onClick={() => session.closeGame()}>
      <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" fill="none" /></svg>
    </button>
  );
  if (play.done) {
    const stars = gameStars(play.score, total);
    return (
      <section ref={card} tabIndex={-1} className="widget game game-done" data-testid="game" data-kind={spec.kind} data-done="1" aria-label={`Game finished: ${spec.title}`}>
        {close}
        <p className="game-head"><b>{GAME_LABEL[spec.kind]}</b><span className="game-title">{spec.title}</span></p>
        <p className="game-stars" data-testid="game-stars" data-stars={stars} role="img" aria-label={`${stars} of 3 stars`}>
          {[1, 2, 3].map((i) => <span key={i} className={i <= stars ? "on" : "off"} aria-hidden>{i <= stars ? "★" : "☆"}</span>)}
        </p>
        <p className="game-result" data-testid="game-result" aria-live="polite">
          {play.score >= total ? "You got every one right first time!" : `You finished! ${play.score} of ${total} right first time.`}
        </p>
        {!game.told && (
          <div className="widget-actions">
            <button className="primary" data-testid="game-tell" disabled={state === "thinking"} onClick={() => session.gameTell()}>Tell {name}</button>
          </div>
        )}
      </section>
    );
  }
  if (spec.kind === "match") {
    const left = play.joined.filter((j) => !j).length;
    return (
      <section ref={card} tabIndex={-1} className="widget game" data-testid="game" data-kind="match" data-nudge={play.nudge} aria-label={describeGame(spec)}>
        {close}
        <p className="game-head"><b>{GAME_LABEL.match}</b><span className="game-title">{spec.title}</span><span className="game-step">{total - left} of {total}</span></p>
        <p className="game-q" aria-live="polite">{play.held === null ? "Tap one on the left, then its partner on the right." : <>Now tap the partner of <b>{spec.pairs[play.held].a}</b>.</>}</p>
        <div className="game-match" key={play.nudge /* a wrong join replays the shake */}>
          <div className="game-col" role="group" aria-label="Left side">
            {spec.pairs.map((p, i) => (
              <button key={i} data-testid={`game-a-${i}`} className={`game-opt${play.joined[i] ? " right" : ""}${play.held === i ? " held" : ""}`} disabled={play.joined[i]} aria-pressed={play.held === i} aria-label={play.joined[i] ? `${p.a}, matched` : undefined} onClick={() => session.gameHold(i)}>
                {play.joined[i] && <span className="game-mark" aria-hidden>✓</span>}{p.a}
              </button>
            ))}
          </div>
          <div className="game-col" role="group" aria-label="Right side">
            {play.order.map((i) => (
              <button key={i} data-testid={`game-b-${i}`} className={`game-opt${play.joined[i] ? " right" : ""}`} disabled={play.joined[i] || play.held === null} aria-label={play.joined[i] ? `${spec.pairs[i].b}, matched` : undefined} onClick={() => session.gameJoin(i)}>
                {play.joined[i] && <span className="game-mark" aria-hidden>✓</span>}{spec.pairs[i].b}
              </button>
            ))}
          </div>
        </div>
        <p className="game-note" data-testid="game-note" aria-live="polite">{play.miss ? "Not a pair. Try another one." : " "}</p>
      </section>
    );
  }
  const r = spec.rounds[play.round];
  return (
    <section ref={card} tabIndex={-1} className="widget game" data-testid="game" data-kind={spec.kind} data-round={play.round} aria-label={describeGame(spec)}>
      {close}
      <p className="game-head"><b>{GAME_LABEL[spec.kind]}</b><span className="game-title">{spec.title}</span><span className="game-step">{play.round + 1} of {total}</span></p>
      <p className="game-q" data-testid="game-q" aria-live="polite">{r.q}</p>
      <div className={`game-opts${r.options.length === 2 ? " two" : ""}`} key={`${play.round}-${play.nudge}`}>
        {r.options.map((o, i) => {
          const tried = play.wrong.includes(i), right = play.solved && i === r.answer;
          return (
            <button key={i} data-testid={`game-opt-${i}`} className={`game-opt${tried ? " tried" : ""}${right ? " right" : ""}`} disabled={tried || play.solved} aria-label={tried ? `${o}, tried` : right ? `${o}, correct` : undefined} onClick={() => session.gamePick(i)}>
              {right && <span className="game-mark" aria-hidden>✓</span>}{o}
            </button>
          );
        })}
      </div>
      <p className="game-note" data-testid="game-note" aria-live="polite">{play.solved ? (play.wrong.length ? "That's it!" : "Yes! First try.") : play.wrong.length ? "Not quite. Try another one." : " "}</p>
    </section>
  );
}
