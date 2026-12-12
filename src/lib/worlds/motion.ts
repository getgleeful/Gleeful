/**
 * Small animals that move (Gaddi, age 7, 11 Dec 2026: "change the bird floating and make the animals and bugs move").
 * Pure maths, no three.js: given a kind and the time, where the animal is relative to its spot, which way it faces
 * and how it squashes. Offsets are in the prop's own frame (its rotY already applied), in metres. Every kind stays
 * inside a small box around its spot and never goes below the ground, so taps, highlights and pointAt still find it.
 * Reduced motion: the scene does not call this, and the animal stays on its spot.
 */
export const MOTIONS = ["buzz", "flutter", "ground_bird", "crawl", "scuttle", "wiggle", "swim", "bob", "peck", "hop", "soar", "play", "sway", "run_loop", "stroll"] as const;
export type MotionKind = (typeof MOTIONS)[number];

export interface MotionPose {
  x: number; y: number; z: number;
  /** Turn about the vertical axis, radians, added to the prop's own rotY. The models face +z. */
  heading: number;
  /** Width squash (wing beats, a worm's stretch), 1 = normal. */
  sx: number;
  /** Nose up or down, radians (a pecking bird). */
  pitch: number;
}

/** The furthest each kind strays from its spot (x/z radius, height range), for tests and for placing props. */
export const MOTION_REACH: Record<MotionKind, { r: number; yMin: number; yMax: number }> = {
  buzz: { r: 0.5, yMin: -0.2, yMax: 0.2 },
  flutter: { r: 0.95, yMin: -0.35, yMax: 0.4 },
  ground_bird: { r: 2.2, yMin: 0, yMax: 1.3 },
  crawl: { r: 0.4, yMin: 0, yMax: 0.02 },
  scuttle: { r: 0.45, yMin: 0, yMax: 0.01 },
  wiggle: { r: 0.08, yMin: 0, yMax: 0.01 },
  swim: { r: 0.9, yMin: -0.15, yMax: 0.15 },
  bob: { r: 0.1, yMin: -0.25, yMax: 0.25 },
  peck: { r: 0.45, yMin: 0, yMax: 0.08 },
  hop: { r: 0.5, yMin: 0, yMax: 0.2 },
  soar: { r: 1.3, yMin: -0.3, yMax: 0.3 },
  play: { r: 0.12, yMin: 0, yMax: 0.1 },
  sway: { r: 0.04, yMin: 0, yMax: 0.02 },
  run_loop: { r: 1.7, yMin: 0, yMax: 0 },
  stroll: { r: 1.3, yMin: 0, yMax: 0 },
};

const TAU = Math.PI * 2;
const smooth = (a: number) => (Math.tanh(a) + 1) / 2;
/** Face the way it is going on a back-and-forth line along z: 0 going +z, PI going -z, turning quickly near each end. */
const faceAlongZ = (vz: number) => Math.PI * (1 - smooth(vz * 10));
const headingOf = (vx: number, vz: number, fallback = 0) => (Math.abs(vx) + Math.abs(vz) < 1e-6 ? fallback : Math.atan2(vx, vz));

/** `seed` (0..1) staggers animals of the same kind so they never move in step. `speed` scales one kind's pace (default 1). */
export function motionAt(kind: MotionKind, t: number, seed = 0, speed = 1): MotionPose {
  const s = t * speed + seed * 37;
  switch (kind) {
    case "buzz": { // a bee drifting round the flowers, quick little bobs
      const x = 0.42 * Math.sin(0.9 * s), z = 0.26 * Math.sin(1.3 * s + 1);
      const vx = 0.42 * 0.9 * Math.cos(0.9 * s), vz = 0.26 * 1.3 * Math.cos(1.3 * s + 1);
      return { x, z, y: 0.07 * Math.sin(7 * s) + 0.06 * Math.sin(1.1 * s), heading: headingOf(vx, vz), sx: 1, pitch: 0 };
    }
    case "flutter": { // a butterfly wandering in loops, wings beating (width squash)
      const x = 0.8 * Math.sin(0.35 * s), z = 0.45 * Math.sin(0.5 * s + 2);
      const vx = 0.8 * 0.35 * Math.cos(0.35 * s), vz = 0.45 * 0.5 * Math.cos(0.5 * s + 2);
      const beat = Math.abs(Math.cos(9 * s));
      // It keeps its wings toward the child (the model has a dark back: practice screenshots, 12 Dec 2026), turning only a little.
      return { x, z, y: 0.25 * Math.sin(0.8 * s) + 0.08 * beat, heading: 0.35 * Math.tanh(vx * 3) + 0.05 * Math.tanh(vz), sx: 0.45 + 0.55 * beat, pitch: 0 };
    }
    case "ground_bird": return groundBird(s);
    case "swim": { // a fish, dolphin, shark or turtle swimming to and fro, rising and sinking gently
      const w = 0.22;
      const z = 0.85 * Math.sin(w * s), vz = Math.cos(w * s);
      return { x: 0.15 * Math.sin(0.5 * s), z, y: 0.12 * Math.sin(0.7 * s), heading: faceAlongZ(vz), sx: 1, pitch: 0.12 * Math.cos(0.7 * s) };
    }
    case "bob": { // a jellyfish pulsing up and drifting down
      const p = (s * 0.5) % 1;
      const y = p < 0.3 ? -0.2 + 0.4 * smooth((p / 0.3 - 0.5) * 6) : 0.2 - 0.4 * ((p - 0.3) / 0.7);
      return { x: 0.06 * Math.sin(0.3 * s), z: 0, y, heading: 0.2 * s, sx: p < 0.3 ? 0.85 : 1, pitch: 0 };
    }
    case "peck": return peck(s);
    case "hop": { // a frog: a hop, a sit, a hop back
      const T = 3.2, ph = ((s % (2 * T)) + 2 * T) % (2 * T);
      const out = ph < T, f = Math.min(1, ((ph % T) / 0.6));
      const z = out ? 0.45 * f : 0.45 * (1 - f);
      return { x: 0, z, y: f < 1 ? 0.18 * Math.sin(Math.PI * f) : 0, heading: out ? 0 : Math.PI, sx: 1, pitch: 0 };
    }
    case "soar": { // a big bird flying slow circles high up, wings beating now and then
      const w = 0.4;
      const x = 1.2 * Math.sin(w * s), z = 0.6 * Math.cos(w * s);
      const flap = Math.sin(0.5 * s) > 0 ? Math.abs(Math.cos(6 * s)) : 1;
      return { x, z, y: 0.25 * Math.sin(0.9 * s), heading: headingOf(1.2 * w * Math.cos(w * s), -0.6 * w * Math.sin(w * s)), sx: 0.55 + 0.45 * flap, pitch: 0 };
    }
    case "crawl": { // a snail, caterpillar or ladybird going slowly to and fro, turning round at each end
      const w = 0.16;
      const z = 0.35 * Math.sin(w * s), vz = Math.cos(w * s);
      return { x: 0, z, y: 0.01 * Math.abs(Math.sin(3 * s)), heading: faceAlongZ(vz), sx: 1, pitch: 0 };
    }
    case "scuttle": { // an ant or a spider: quick dashes with stops
      const step = Math.floor(s / 1.6), ph = (s / 1.6) % 1;
      const dash = smooth((ph - 0.5) * 12); // 0 then 1 within the step
      const at = (k: number) => 0.4 * Math.sin(k * 1.9);
      const z = at(step) + (at(step + 1) - at(step)) * dash;
      const vz = at(step + 1) - at(step);
      return { x: 0, z, y: 0, heading: faceAlongZ(vz), sx: 1, pitch: 0 };
    }
    // People (Kindness Street; Kiko, 12 Dec 2026: "make sure the folks are moving"). The figures are one-piece models, so the whole
    // figure moves: it cannot swing an arm or take a step.
    case "play": { // children at play: little jumps in bursts, rocking and turning a bit, a breather in between
      const burst = 0.5 + 0.5 * Math.sin(0.5 * s); // 0..1: lively, then calmer
      const jump = Math.abs(Math.sin(2.6 * s)) * (0.03 + 0.06 * burst);
      return { x: 0.08 * Math.sin(0.7 * s), z: 0.06 * Math.sin(0.45 * s + 1), y: jump, heading: 0.22 * Math.sin(0.6 * s), sx: 1, pitch: 0.04 * Math.sin(2.6 * s) };
    }
    // Animated people (their file carries the running or walking clip; this is only where they go).
    case "run_loop": { // a child running laps round a small oval, always facing the way they run
      const w = 0.95, rx = 1.6, rz = 0.75;
      return { x: rx * Math.sin(w * s), z: rz * Math.cos(w * s), y: 0, heading: headingOf(rx * w * Math.cos(w * s), -rz * w * Math.sin(w * s)), sx: 1, pitch: 0 };
    }
    case "stroll": { // someone walking to and fro along a line, turning round at each end
      const w = 0.42;
      const x = 1.25 * Math.sin(w * s), vx = Math.cos(w * s);
      return { x, z: 0, y: 0, heading: Math.PI / 2 * Math.tanh(vx * 8), sx: 1, pitch: 0 };
    }
    case "sway": { // someone standing or sitting: a slow shift of weight, a small turn of the body, breathing
      return { x: 0.03 * Math.sin(0.5 * s), z: 0, y: 0.008 * (1 + Math.sin(1.4 * s)), heading: 0.1 * Math.sin(0.33 * s) + 0.04 * Math.sin(0.9 * s), sx: 1, pitch: 0.035 * Math.sin(0.6 * s) };
    }
    case "wiggle": { // an earthworm stretching and squeezing on the spot
      return { x: 0.06 * Math.sin(0.4 * s), z: 0, y: 0, heading: 0, sx: 1 + 0.12 * Math.sin(3 * s), pitch: 0 };
    }
  }
}

/**
 * A small bird that lives on the grass (never hanging in the air): it hops and pecks at one spot, flies a low arc to a second
 * spot, hops and pecks there, and flies back. 16 s a round.
 */
function groundBird(s: number): MotionPose {
  const A = { x: 0, z: 0 }, B = { x: 1.9, z: 0.7 };
  const T = 16, ph = ((s % T) + T) % T;
  // Hops go round a little ring of 6 points that starts and ends on the spot, so the flight always takes off from where it landed.
  const P = (m: number, at: { x: number; z: number }) => ({ x: at.x + 0.16 * Math.sin((TAU * m) / 6), z: at.z + 0.16 * (Math.cos((TAU * m) / 6) - 1) });
  const hop = (u: number, at: { x: number; z: number }, face: number): MotionPose => {
    const n = Math.floor(u / 0.7), f = (u / 0.7) % 1;
    const m = n - Math.floor(n / 3); // hops done so far (every third beat is a peck)
    if (n % 3 === 2) { const p = P(m, at); return { x: p.x, z: p.z, y: 0, heading: face + 0.4 * Math.sin(m), sx: 1, pitch: 0.5 * Math.sin(Math.PI * f) }; }
    const a = P(m, at), b = P(m + 1, at);
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: 0.07 * Math.sin(Math.PI * f), heading: headingOf(b.x - a.x, b.z - a.z, face), sx: 1, pitch: 0 };
  };
  const fly = (f: number, from: { x: number; z: number }, to: { x: number; z: number }): MotionPose => {
    const e = f * f * (3 - 2 * f);
    return { x: from.x + (to.x - from.x) * e, z: from.z + (to.z - from.z) * e, y: 1.2 * Math.sin(Math.PI * f), heading: headingOf(to.x - from.x, to.z - from.z), sx: 1, pitch: -0.15 };
  };
  if (ph < 6) return hop(ph, A, headingOf(B.x, B.z));
  if (ph < 8) return fly((ph - 6) / 2, A, B);
  if (ph < 14) return hop(ph - 8, B, headingOf(-B.x, -B.z));
  return fly((ph - 14) / 2, B, A);
}

/** A hen: little walks and pecks, never flying. */
function peck(s: number): MotionPose {
  const n = Math.floor(s / 0.9), f = (s / 0.9) % 1;
  const P = (m: number) => ({ x: 0.3 * Math.sin(m * 1.1), z: 0.3 * Math.sin(m * 0.7) });
  const m = n - Math.floor(n / 2);
  if (n % 2 === 1) { const p = P(m); return { x: p.x, z: p.z, y: 0, heading: 0.5 * Math.sin(m), sx: 1, pitch: 0.6 * Math.sin(Math.PI * f) }; }
  const a = P(m), b = P(m + 1);
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: 0.03 * Math.abs(Math.sin(2 * Math.PI * f)), heading: headingOf(b.x - a.x, b.z - a.z), sx: 1, pitch: 0 };
}
