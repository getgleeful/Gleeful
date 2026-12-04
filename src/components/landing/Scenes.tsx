import ScenePoster from "./ScenePosters";
import { Icon, type IconName } from "./icons";
import { FAQ } from "./content";
import PlanPicker from "./PlanPicker";
import {
  COST_H2, PAYMENTS_OFF_LINE, PRETEND_LABEL, SAFETY, SAFETY_H2, SHOWCASE, SHOWCASE_H2, SHOWCASE_LINE, TRIAL_LINE, TRIES_LIVE, TRIES_OFF,
} from "./scenes";

const SAFETY_ICONS: readonly IconName[] = ["lock", "check", "gradCap"];

/**
 * Questions 3 to 6 of the landing (scenes.ts header) as plain server-rendered HTML: works with no JavaScript, and it is what
 * crawlers read. One h2 per question. Every poster says it is a pretend picture; scenes with no 3D files say "Coming soon".
 */
export default function Sections() {
  return (
    <div className="lp-qs" data-testid="sections">
      <section className="lp-q lp-q-show" aria-labelledby="q-show" data-testid="q-show">
        <div className="lp-q-wrap">
          <h2 id="q-show" className="lp-q-h">{SHOWCASE_H2}</h2>
          <p className="lp-q-line">{SHOWCASE_LINE}</p>
          <ul className="lp-show" role="list">
            {SHOWCASE.map((s) => (
              <li key={s.id} className={s.soon ? "lp-show-i lp-show-soon" : "lp-show-i"} data-testid={`show-${s.id}`}>
                <figure className="lp-show-fig">
                  <ScenePoster id={s.id} title={s.alt} />
                  <figcaption className="lp-show-cap">{PRETEND_LABEL}</figcaption>
                </figure>
                <p className="lp-show-place">{s.place}{s.soon && <span className="lp-chip-tag" data-testid="show-soon">Coming soon</span>}</p>
                <p className="lp-show-ask">&ldquo;{s.ask}&rdquo;</p>
                {!s.soon && <a className="lp-link lp-show-try" href="#main">Ask it now <Icon name="arrowDown" size={16} className="lp-up" /></a>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="lp-q lp-q-safe" aria-labelledby="q-safe" data-testid="q-safe">
        <div className="lp-q-wrap">
          <h2 id="q-safe" className="lp-q-h">{SAFETY_H2}</h2>
          <ul className="lp-safe" role="list">
            {SAFETY.map((s, i) => (
              <li key={s.title}>
                <Icon name={SAFETY_ICONS[i]} size={26} />
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ul>
          <p className="lp-q-more"><a href="/privacy">Read the privacy notice</a></p>
        </div>
      </section>

      <section className="lp-q lp-q-cost" aria-labelledby="q-cost" data-testid="q-cost">
        <div className="lp-q-wrap">
          <h2 id="q-cost" className="lp-q-h">{COST_H2}</h2>
          <p className="lp-q-line"><span className="lp-when-live">{TRIES_LIVE}</span><span className="lp-when-off">{TRIES_OFF}</span></p>
          <PlanPicker />
          <div className="lp-trial2" data-testid="trial-box">
            <a className="lp-btn lp-btn-ink" href="/sign-in" data-testid="scene-trial">Start 7-day free trial</a>
            <p className="lp-trial-note" data-testid="trial-note"><Icon name="lock" size={16} /> {TRIAL_LINE}</p>
            <p className="lp-trial-fine">{PAYMENTS_OFF_LINE} <a href="/pricing">Full pricing</a></p>
          </div>
        </div>
      </section>

      <section className="lp-q lp-q-faq" id="faq" aria-labelledby="q-faq" data-testid="q-faq">
        <div className="lp-q-wrap lp-q-narrow">
          <h2 id="q-faq" className="lp-q-h">Questions?</h2>
          <div className="lp-faq2">
            {FAQ.map((f) => <details key={f.q}><summary>{f.q}<Icon name="caretDown" size={18} /></summary><p>{f.a}</p></details>)}
          </div>
          <p className="lp-q-more"><a href="/faq">All questions</a></p>
        </div>
      </section>
    </div>
  );
}
