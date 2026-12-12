/**
 * Looking at the thing we are talking about (founder, 12 Dec 2026: "would be nice if Leo interacts with the worlds: he actually
 * walks up to the bin and the camera focuses on it, then after the topic it zooms back out and focuses again on Leo").
 * Pure numbers, no three.js: when the focus starts and ends, where the tutor stands beside a thing (never in front of it), and
 * where the camera goes. Used by the controller (lifecycle), TeacherActor (the walk) and CameraRig (the shot).
 */
export interface Focus {
  /** A target id the current world declares (the scene finds the real object). */
  target: string;
  /** The tutor turn it belongs to. */
  turn: number;
  /** How many NEW tutor turns it survives (a tap: the next reply is about the thing, so it holds through that reply). */
  holds: number;
}

/** Things that are never a focus: the floor has no middle to look at, and the board has its own walk and framing. */
export const NO_FOCUS = new Set(["ground", "board", "floor", "sky"]);
/** A focus never outlives this (a child who walked away from the tablet comes back to the tutor, not to a bin). */
export const FOCUS_MAX_MS = 60_000;

/** A new tutor turn begins to speak: the focus stays if it belongs to this turn or still holds, else it ends (back to the tutor). */
export function focusOnTutorLine(f: Focus | null, turn: number): Focus | null {
  if (!f || f.turn === turn) return f;
  return f.holds > 0 ? { ...f, turn, holds: f.holds - 1 } : null;
}

/** The longest walk to a thing, metres: further than this the camera zooms and he points from where he is. */
export const WALK_MAX = 6.5;
/** How far behind the tutor the camera stays while he walks in (so he never walks through the lens). */
export const BEHIND_TUTOR = 2.4;

/** A thing's footprint: middle on the ground plane, width (x), depth (z), height, and how far its underside is off the ground. */
export interface Footprint { x: number; z: number; w: number; d: number; h: number; lift: number }
const ok = (n: number) => Number.isFinite(n);

/**
 * Where the tutor stands to show a thing: beside it on the side nearer the middle of the stage, a step toward the child,
 * so he is never between the camera and the thing. Null when walking there makes no sense: the thing is up in the air, as big
 * as a building, far in the background, or he is already there.
 */
export function standBeside(b: Footprint, tutor: { x: number; z: number }): [number, number] | null {
  if (![b.x, b.z, b.w, b.d, b.h, b.lift, tutor.x, tutor.z].every(ok)) return null;
  if (b.lift > 0.6 || b.h > 2.8 || Math.max(b.w, b.d) > 3.5 || Math.hypot(b.x, b.z) > 11) return null;
  const side = Math.abs(b.x) > 0.35 ? -Math.sign(b.x) : tutor.x >= b.x ? 1 : -1;
  const x = b.x + side * (Math.min(b.w, 3) / 2 + 0.55), z = b.z + Math.min(0.35, b.d / 2);
  const walk = Math.hypot(x - tutor.x, z - tutor.z);
  if (walk < 0.5 || walk > WALK_MAX) return null; // already there, or too long a walk for one sentence (the lens zooms instead)
  return [x, z];
}

export interface Shot { px: number; py: number; pz: number; lx: number; ly: number; lz: number; fov: number }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TUTOR_CHEST = 1.15;

/**
 * The camera for a focus. With a place to stand (`stand`): move in and frame the thing and the tutor side by side, straight on.
 * Without one (the Earth over the Moon, a far building): stay put, turn to the thing and zoom the lens until it fills about half
 * the frame. `base` is the shot the camera would otherwise hold; `aspect` is width / height.
 */
export function focusShot(b: Footprint, stand: [number, number] | null, base: Shot, aspect: number): Shot {
  const cy = b.lift + b.h / 2;
  const half = Math.tan((base.fov * Math.PI) / 360);
  if (stand) {
    const gx = (b.x + stand[0]) / 2, gz = (b.z + stand[1]) / 2, gy = Math.max(0.95, (cy + TUTOR_CHEST) / 2);
    const span = Math.abs(b.x - stand[0]) + b.w / 2 + 0.75; // the thing, the gap, the tutor's shoulders
    const fitW = (span * 1.25) / (2 * half * Math.min(aspect, 1.3));
    const fitH = (Math.max(1.75, b.lift + b.h) * 1.12) / (2 * half);
    const d = clamp(Math.max(fitW, fitH), 2.2, 7.5);
    return { px: gx, py: gy + 0.4, pz: gz + d, lx: gx, ly: gy, lz: gz, fov: base.fov };
  }
  const dist = Math.max(0.5, Math.hypot(b.x - base.px, cy - base.py, b.z - base.pz));
  const size = Math.max(b.h, b.w / Math.max(0.4, Math.min(1, aspect)));
  const fov = clamp((2 * Math.atan(size / 0.5 / (2 * dist)) * 180) / Math.PI, 12, base.fov);
  return { px: base.px, py: base.py, pz: base.pz, lx: b.x, ly: cy, lz: b.z, fov };
}

/** The made-up spot name the controller queues to walk the tutor beside a target. The model cannot send it: it is not a declared spot. */
export const BESIDE = "@beside:";
