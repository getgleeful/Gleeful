import ScenePoster from "./ScenePosters";
import Cutout from "./Cutout";
import { Icon, type IconName } from "./icons";
import { faqItems } from "./content";
import PlanPicker, { NO_EXTRAS, type Catalog } from "./PlanPicker";
import PlanBackdrop from "./PlanBackdrop";
import {
  COST_H2, PRETEND_LABEL, SAFETY, SAFETY_H2, SHOWCASE, SHOWCASE_H2, SHOWCASE_CAPTION, SHOWCASE_LINE, TRIES_LIVE, TRIES_OFF,
} from "./scenes";

const SAFETY_ICONS: readonly IconName[] = ["lock", "check", "gradCap"];

/** Splits a headline at its comma: the second half is drawn in the accent colour (one line of colour, not a second font file). */
function Split({ text }: { text: string }) {
  const i = text.indexOf(", ");
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i + 1)} <span className="lp-accent">{text.slice(i + 2)}</span></>;
}

/**
 * Beats 2 to 4 of the one stage (docs/LANDING_DIRECTION.md "Step 2: one stage"), plain server-rendered HTML: it works with no
 * JavaScript and it is what crawlers read. Each beat is a <section> with an h2. With the stage pinned they scroll over the classroom;
 * without it (no JavaScript, reduced motion) they are ordinary coloured sections with their own still picture.
 * Every picture says it is pretend. Nothing here is marked "coming soon" (launch copy, founder 4 Dec 2026).
 */
export default function StageBeats({ catalog = NO_EXTRAS }: { catalog?: Catalog }) {
  return (
    <>
      <section id="beat-past" data-beat-n="2" className="lp-sec lp-b2" aria-labelledby="b-past" data-testid="beat-past">
        <figure className="lp-b2-fig">
          <div className="lp-b2-picwrap">
            <ScenePoster id={SHOWCASE.id} title={SHOWCASE.alt} className="lp-b2-pic" bare />
            <Cutout who="leo" className="lp-b2-tut lp-b2-tut-leo" />
            <Cutout who="mia" className="lp-b2-tut lp-b2-tut-mia" />
          </div>
          <figcaption className="lp-pretend" data-testid="pretend-label"><Icon name="sparkle" size={16} /> {SHOWCASE_CAPTION} {PRETEND_LABEL}</figcaption>
        </figure>
        <div className="lp-sec-in lp-b2-in">
          <p className="lp-kicker"><Icon name="globe" size={18} /> {SHOWCASE.place}</p>
          <h2 id="b-past" className="lp-sec-h"><Split text={SHOWCASE_H2} /></h2>
          <p className="lp-sec-line">{SHOWCASE_LINE}</p>
          <p className="lp-bubble" data-testid="past-ask"><span className="lp-sr">For example: </span>&ldquo;{SHOWCASE.ask}&rdquo;</p>
          <a className="lp-btn lp-btn-main lp-cta lp-b2-go" href="#beat-hello" data-testid="past-try">Ask it now <Icon name="arrowDown" size={18} className="lp-up" /></a>
        </div>
      </section>

      <section id="beat-safe" data-beat-n="3" className="lp-sec lp-b3" aria-labelledby="b-safe" data-testid="beat-safe">
        <div className="lp-sec-in lp-b3-in">
          <p className="lp-kicker"><Icon name="lock" size={18} /> For parents</p>
          <h2 id="b-safe" className="lp-sec-h">{SAFETY_H2}</h2>
          <ul className="lp-safe3" role="list">
            {SAFETY.map((s, i) => (
              <li key={s.title} className={`lp-safe3-i lp-safe3-${i + 1}`}>
                <span className="lp-badge" aria-hidden="true"><Icon name={SAFETY_ICONS[i]} size={24} /></span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ul>
          <p className="lp-b3-more"><a className="lp-textlink" href="/privacy">Read the privacy notice <Icon name="arrowRight" size={16} /></a></p>
        </div>
      </section>

      <section id="beat-cost" data-beat-n="4" className="lp-sec lp-b4" aria-labelledby="b-cost" data-testid="beat-cost">
        <PlanBackdrop className="lp-planbg lp-b4-bg" uid="pbb" />
        <div className="lp-sec-in lp-b4-in">
          <h2 id="b-cost" className="lp-plans-h">{COST_H2}</h2>
          <p className="lp-plans-sub"><span className="lp-when-live">{TRIES_LIVE}</span><span className="lp-when-off">{TRIES_OFF}</span></p>
          <PlanPicker catalog={catalog} variant="stage" />
        </div>
      </section>
    </>
  );
}

/** After the stage: a calm block, not another section. FAQ as <details> (no JavaScript needed), for parents, crawlers and the legal links. */
export function QuietFaq({ catalog = NO_EXTRAS }: { catalog?: Catalog }) {
  const items = faqItems(catalog);
  return (
    <section className="lp-calm" id="faq" aria-labelledby="q-faq" data-testid="faq">
      <div className="lp-calm-in">
        <div className="lp-calm-lead">
          <p className="lp-kicker"><Icon name="globe" size={18} /> For parents</p>
          <h2 id="q-faq" className="lp-calm-h">Questions parents ask</h2>
          <p className="lp-calm-line">Short answers in plain words. The privacy notice and the refund page have the rest.</p>
          <p className="lp-calm-more"><a className="lp-textlink" href="/faq">All questions <Icon name="arrowRight" size={16} /></a></p>
        </div>
        <div className="lp-faq2">
          {items.map((f, i) => (
            <details key={f.q} className={`lp-fq lp-fq${(i % 4) + 1}`}>
              <summary><span className="lp-fq-n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span><span className="lp-fq-t">{f.q}</span><Icon name="caretDown" size={18} /></summary>
              <p>{f.a}{f.link && <> <a href={f.link.href}>{f.link.label}</a></>}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
