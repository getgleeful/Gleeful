"use client";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { LOOKS } from "@/lib/teacher/rig";
import { describeKit, kitShareEach } from "@/lib/kit/spec";

/**
 * The controls for the show table (the things themselves stand on the 3D table: src/components/scene/KitTable.tsx).
 * Plain HTML on top of the scene: big buttons a child can read and a screen reader can use, so every move can be done
 * without tapping the 3D picture. "Tell <tutor>" sends what the child found as a normal turn.
 */
export default function KitPanel() {
  const kit = useSession((s) => s.kit);
  const teacher = useSession((s) => s.teacher);
  const busy = useSession((s) => s.conv.state === "speaking" || s.conv.state === "thinking");
  if (!kit) return null;
  const name = teacher ? LOOKS[teacher].name : "your tutor";
  const s = kit.spec;
  return (
    <section className="widget kit" data-testid="kit" data-move={s.move} aria-label={`Show table: ${describeKit(s)}`}>
      <button className="ghost icon widget-close" aria-label="Clear the table" onClick={() => session.closeKit()}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" fill="none" /></svg>
      </button>
      {kit.demo && <p className="kit-demo" data-testid="kit-demo">{name} did the first one. Your turn!</p>}
      {s.move === "count" && (
        <div className="widget-body">
          <p className="kit-say">Tap each one to count the {s.item.label}. <b data-testid="kit-count" aria-live="polite">{kit.counted}</b></p>
          <div className="widget-actions">
            <button className="ghost" data-testid="kit-tap" disabled={kit.counted >= s.n} onClick={() => session.kitTap()}>Count one more</button>
            <button className="primary" data-testid="kit-tell" disabled={kit.counted === 0 || busy} onClick={() => session.kitTell()}>Tell {name}: <span className="kit-num">{kit.counted}</span></button>
          </div>
        </div>
      )}
      {s.move === "share" && (
        <div className="widget-body">
          <p className="kit-say">{s.n} {s.item.label} for {s.groups} {s.groupName}. <span aria-live="polite">Left in the pile: <b data-testid="kit-left">{s.n - kit.dealt * s.groups}</b></span></p>
          <div className="widget-actions">
            <button className="ghost" data-testid="kit-deal" disabled={kit.dealt >= kitShareEach(s)} onClick={() => session.kitDeal()}>Give one to each</button>
            <button className="primary" data-testid="kit-tell" disabled={kit.dealt === 0 || busy} onClick={() => session.kitTell()}>Tell {name}: <span className="kit-num">{kit.dealt}</span> each</button>
          </div>
        </div>
      )}
      {s.move === "sort" && (() => {
        const i = kit.placed.indexOf(-1), done = kit.placed.length - kit.placed.filter((p) => p < 0).length;
        return (
          <div className="widget-body">
            <p className="kit-say" aria-live="polite">{i < 0 ? "All sorted!" : <>Where does the <b data-testid="kit-current">{s.items[i].label}</b> go? <span className="kit-step">{done + 1} of {s.items.length}</span></>}</p>
            {i >= 0 && (
              <div className="widget-actions kit-bins">
                {s.bins.map((b, k) => <button key={b} className="ghost" data-testid={`kit-bin-${k}`} onClick={() => session.kitPlace(k)}>{b}</button>)}
              </div>
            )}
          </div>
        );
      })()}
    </section>
  );
}
