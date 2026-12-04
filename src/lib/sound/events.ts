/** Window events that connect the landing's parts without importing each other (the engine, the stage nav, the tutor, the 3D canvas). */
export const BEAT_EVENT = "gleeful:beat";       // detail: { beat: number }        the active beat changed (StageNav)
export const SPEAK_EVENT = "gleeful:speaking";  // detail: { speaking: boolean }   the tutor started or stopped talking (ClassroomHero)
export function emitBeat(beat: number) { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(BEAT_EVENT, { detail: { beat } })); }
export function emitSpeaking(speaking: boolean) { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SPEAK_EVENT, { detail: { speaking } })); }
