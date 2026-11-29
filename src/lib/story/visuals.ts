/**
 * The FIXED table of story visuals. The model may only name an id from this table; code draws it (drawVisual.ts).
 * An id that is not here is never loaded: it becomes the title card (parseStory). Lookups go through a Map, so
 * "__proto__" and "constructor" are just unknown ids. Pure data, safe on client and server.
 */
import { FLAGS, FLAG_BY_ID } from "./flags";

export type VisualKind = "flag" | "title" | "date" | "place";

export interface VisualDef {
  id: string;
  kind: VisualKind;
  /** Short plain description, for the accessible name and the prompt. */
  name: string;
  /** The honest line shown with it on screen. */
  label: string;
}

export const FLAG_LABEL = "A simplified pretend flag, as it looks today.";
export const CARD_LABEL = "A simple card made by the app.";
export const TITLE_CARD = "title_card";

const CARDS: readonly VisualDef[] = [
  { id: TITLE_CARD, kind: "title", name: "a title card", label: CARD_LABEL },
  { id: "date_card", kind: "date", name: "a date card", label: CARD_LABEL },
  { id: "place_card", kind: "place", name: "a place card with a map pin", label: CARD_LABEL },
];

export const VISUALS: readonly VisualDef[] = [
  ...FLAGS.map((f): VisualDef => ({ id: f.id, kind: "flag", name: `the flag of ${f.name}`, label: FLAG_LABEL })),
  ...CARDS,
];
export const VISUAL_IDS: readonly string[] = VISUALS.map((v) => v.id);
const BY_ID: ReadonlyMap<string, VisualDef> = new Map(VISUALS.map((v) => [v.id, v]));

export const visualById = (id: unknown): VisualDef | undefined => (typeof id === "string" ? BY_ID.get(id) : undefined);
/** The id if it is in the table, else the title card. Never throws, never loads anything. */
export const safeVisualId = (id: unknown): string => (visualById(id) ? (id as string) : TITLE_CARD);
export const flagById = (id: unknown) => (typeof id === "string" ? FLAG_BY_ID.get(id) : undefined);
export const isCardKind = (k: VisualKind) => k !== "flag";
