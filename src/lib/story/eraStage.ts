/**
 * What the stage shows at each story beat (pure, no three.js): the cumulative props (earlier ones stay, at most 5) and the camera
 * preset. The ids were validated by staging.ts on the server and again in the browser; they are checked once more here, and
 * again by the store (`tasteEra`), so a hand-made object can never put an unknown id on the stage.
 */
import { eraById, isCamId, MAX_PROPS_ON_STAGE, propOf, type CamId } from "./eras";
import type { Story } from "./validate";

export interface EraShot { era: string; props: string[]; cam: CamId; beat: number }

/** Beat 1 arrives on a wide shot (Leo plus the backdrop); later beats are medium unless the story asks for another preset. */
export function eraShotFor(story: Pick<Story, "era" | "beats">, idx: number): EraShot | null {
  const era = eraById(story.era);
  if (!era || era.sober || idx < 0 || idx >= story.beats.length) return null;
  const props: string[] = [];
  for (let i = 0; i <= idx; i++) for (const id of story.beats[i].props ?? []) if (typeof id === "string" && propOf(era, id) && !props.includes(id) && props.length < MAX_PROPS_ON_STAGE) props.push(id);
  const asked = story.beats[idx].cam;
  return { era: era.id, props, cam: isCamId(asked) ? asked : idx === 0 ? "wide" : "medium", beat: idx };
}
