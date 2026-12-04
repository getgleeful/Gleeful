import ScenePoster from "./ScenePosters";
import { Icon } from "./icons";
import { PAYMENTS_OFF_LINE, SCENES, TRIAL_LINE, type Audience } from "./scenes";

/**
 * Scenes 2-6 of the landing story as plain server-rendered HTML (docs/LANDING_DIRECTION.md section 6, fallback 1). Works
 * with no JavaScript, and it is what crawlers read. Step 2 will pin the 3D stage behind these same sections.
 * Every poster says it is a pretend picture (or a simulation); scenes with no 3D files yet say "Preview".
 */
export default function Scenes({ aud }: { aud: Audience }) {
  return (
    <div className="lp-scenes" data-testid="scenes">
      {SCENES.map((s, i) => {
        const last = s.id === "evening";
        return (
          <section key={s.id} className={`lp-sc lp-sc-${s.id}`} aria-labelledby={`sc-${s.id}`} data-testid={`scene-${s.id}`}>
            <div className="lp-sc-wrap">
              <div className="lp-sc-text">
                <p className="lp-sc-n"><span aria-hidden>{String(i + 2).padStart(2, "0")}</span><span className="lp-sr">Scene {i + 2}:</span> {s.place}</p>
                <h2 id={`sc-${s.id}`} className="lp-sc-h">{s.h2[aud]}</h2>
                <p className="lp-sc-line">{s.offLine ? <><span className="lp-when-live">{s.line[aud]}</span><span className="lp-when-off">{s.offLine[aud]}</span></> : s.line[aud]}</p>
                {last && (
                  <div className="lp-sc-ask">
                    <a className="lp-btn lp-btn-main" href="#main" data-testid="scene-ask">Ask a question <Icon name="arrowDown" size={18} className="lp-up" /></a>
                    {aud === "grownups" ? (
                      <div className="lp-trial" data-testid="trial-box">
                        <p className="lp-label">For grown-ups</p>
                        <a className="lp-btn lp-btn-quiet" href="/sign-in" data-testid="scene-trial">Start 7-day free trial</a>
                        <p className="lp-trial-note" data-testid="trial-note"><Icon name="lock" size={16} /> {TRIAL_LINE}</p>
                        <p className="lp-trial-fine">{PAYMENTS_OFF_LINE} <a href="/pricing">See pricing</a></p>
                      </div>
                    ) : (
                      <p className="lp-trial-fine">Grown-ups: plans are on the <a href="/">Grown-ups</a> page.</p>
                    )}
                  </div>
                )}
              </div>
              <figure className="lp-sc-fig">
                <ScenePoster id={s.id} title={s.alt} />
                <figcaption className="lp-sc-cap">
                  {s.preview && <span className="lp-chip-tag" data-testid="scene-preview">Preview</span>}
                  {s.sim ? "A simulation to help us imagine, not the real thing." : "A pretend picture to help us imagine, not the real thing."}
                </figcaption>
              </figure>
            </div>
          </section>
        );
      })}
    </div>
  );
}
