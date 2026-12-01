"use client";
import { useSession } from "@/lib/session/store";
import { eraById } from "@/lib/story/eras";

/** The era in our words plus the pretend line, always visible while a 3D era scene is on. Shared by the landing hero and /learn. */
export default function EraTag({ className }: { className: string }) {
  const label = useSession((s) => (s.eraStage ? eraById(s.eraStage.era)?.label ?? null : null));
  if (!label) return null;
  return (
    <div className={className} data-testid="era-label" role="note">
      <b>{label}</b>
      <span>A pretend picture to help us imagine, not the real thing.</span>
    </div>
  );
}
