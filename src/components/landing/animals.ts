import type { AnimalId } from "./animalFiles";

/**
 * Where each backdrop animal stands (stage E). The picture files are in animalFiles.ts (generated: swap a file there or replace the
 * image in public/assets/landing/animals/). The CSS position of each is `.lp-an-<id>` in landing-fx.css. An animal stands on the ground of its
 * beat's scene and is never in front of text or a button (pointer-events: none, hidden where a small screen has no free corner).
 *   hello  the cat sits on the classroom floor, bottom left (desktop)
 *   past   the camel walks the dunes beside the pyramid
 *   plans  the frog on its lily pad (left) and the little croc (right) at the Nile edge, under Leo and Mia
 * The ibis was rendered and dropped: its tail came out bright blue and its head brown, so it did not read as a sacred ibis (docs/LANDING_DIRECTION.md Step 3).
 */
export type Beat = "hello" | "past" | "plans";
export const PLACEMENTS: readonly { id: AnimalId; beat: Beat }[] = [
  { id: "cat", beat: "hello" },
  { id: "camel", beat: "past" },
  { id: "frog", beat: "plans" },
  { id: "croc", beat: "plans" },
];
