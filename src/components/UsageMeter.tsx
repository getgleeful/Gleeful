import type { UsageLevel } from "@/lib/billing/usage";

/**
 * A plain usage bar: a track, a fill, and the words. The words always say what the colour says ("About ... left",
 * plus a status), so colour is never the only signal. No script: safe in server and client components.
 */
export default function UsageMeter({ fraction, level, label, status, compact = false, testId }: { fraction: number; level: UsageLevel; label: string; status?: string; compact?: boolean; testId?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return (
    <div className={`usage ${compact ? "compact" : ""}`} data-level={level} data-testid={testId}>
      <div className="usage-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct}% used. ${label}`} aria-label="Lesson time used (estimate)">
        <div className="usage-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="usage-label">{label}{status ? <> · <b>{status}</b></> : null}</p>
    </div>
  );
}
