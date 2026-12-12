import * as THREE from "three";
import type { Action, Gesture, SceneCommand } from "@/lib/scene/commands";
import { ACTION_SEC, GESTURE_SEC, type FrameInput } from "./animator";
import type { ActorAnimator } from "./actor";
import { actPlan, chooseLayers, fitTimeScale, gesturePlan, type Layer } from "./glbClips";
import { FaceDriver, type FaceInput } from "./glbFace";
import { FINGER_NAMES, type ArmBones, type GlbRig, type HandRig } from "./glbRig";
import type { TeacherState } from "./stateMachine";

/**
 * Drives a GLB teacher (glbRig.ts). Same inputs and same public surface as TeacherAnimator (animator.ts), so the
 * scene, the camera and the browser tests do not care which rig is on stage. The control flow (turn ids, stale drops,
 * queue, walk, point, gesture, act, interrupt) mirrors animator.ts; tests/glbAnimator.test.ts drives both with the same
 * inputs and requires the same debug trace, so they cannot drift apart unnoticed.
 *
 * What is different is the output stage:
 *  - two clip layers (hips+legs, and spine-up) on one AnimationMixer, crossfaded separately, so a gesture or a talking
 *    beat can play over standing or walking;
 *  - arm IK (two-bone, analytic) for wave, think, eat, open hands, shrug, talking beats and pointAt;
 *  - finger poses (relaxed, open palm, point, thumbs-up fist) written on the finger bones from the character's own rest pose every frame
 *    (the clips' finger tracks are dropped in glbRig.ts), and a wrist roll that turns the palm toward the child for a wave or open hands;
 *  - small procedural head / spine offsets for look-at, listening, thinking, nodding and voice emphasis.
 * Face: painted eye and mouth states (glbFace.ts). The mouth moves while speaking, driven by the voice level: it is NOT lip sync.
 * Files without the face strip have no face movement; speech is then body and head emphasis only.
 */

type Active =
  | { kind: "walk"; to: THREE.Vector3; turnId: number }
  | { kind: "point"; target: string; t: number; turnId: number }
  | { kind: "gesture"; gesture: Gesture; t: number; turnId: number }
  | { kind: "act"; action: Action; t: number; turnId: number };

type ArmSide = "L" | "R";
interface ArmWant { w: number; t: THREE.Vector3 }

const V = THREE.Vector3, Q = THREE.Quaternion;
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
const clamp = THREE.MathUtils.clamp;

const t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), t6 = new V();
const pq = new Q(), pq2 = new Q(), dq = new Q(), rq = new Q();
const eu = new THREE.Euler();

/** Rotate a bone by a rotation given in the WORLD frame. */
function rotateWorld(b: THREE.Object3D, world: THREE.Quaternion) {
  b.parent!.getWorldQuaternion(pq);
  pq2.copy(pq).invert().multiply(world).multiply(pq);
  b.quaternion.premultiply(pq2);
}

/**
 * Analytic two-bone IK: put the hand (the wrist joint) on `target` (world), the elbow toward `pole` (a direction).
 * Reach is clamped, so a far target gives a straight arm pointing at it. Blended in by weight w (0 = untouched clip pose).
 * Needs fresh world matrices on entry; leaves them fresh.
 */
export function solveArm(a: ArmBones, target: THREE.Vector3, pole: THREE.Vector3, w: number) {
  if (w < 0.002) return;
  const sa = a.arm.quaternion.clone(), sf = a.fore.quaternion.clone();
  const A = a.arm.getWorldPosition(t1), B = a.fore.getWorldPosition(t2), C = a.hand.getWorldPosition(t3);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  t4.copy(target).sub(A);
  const dist = Math.max(1e-4, t4.length());
  const d = clamp(dist, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  const u = t4.multiplyScalar(1 / dist);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const p = t5.copy(pole).addScaledVector(u, -pole.dot(u));
  if (p.lengthSq() < 1e-6) p.set(0, -1, 0).addScaledVector(u, u.y);
  p.normalize();
  // Where the elbow should be, and where the wrist ends up (on the line to the target at reach d).
  const Bn = new V().copy(A).addScaledVector(u, along).addScaledVector(p, h);
  const Tn = new V().copy(A).addScaledVector(u, d);
  dq.setFromUnitVectors(t4.copy(B).sub(A).normalize(), new V().copy(Bn).sub(A).normalize());
  rotateWorld(a.arm, dq);
  a.arm.updateMatrixWorld(true);
  const B2 = a.fore.getWorldPosition(t2), C2 = a.hand.getWorldPosition(t3);
  dq.setFromUnitVectors(t4.copy(C2).sub(B2).normalize(), new V().copy(Tn).sub(B2).normalize());
  rotateWorld(a.fore, dq);
  if (w < 0.999) {
    a.arm.quaternion.slerpQuaternions(sa, a.arm.quaternion.clone(), w);
    a.fore.quaternion.slerpQuaternions(sf, a.fore.quaternion.clone(), w);
  }
  a.arm.updateMatrixWorld(true);
}

/** A hand shape: how far each finger (thumb, index, middle, ring, pinky) is curled (0 straight, 1 fully curled) and how far the fingers fan out (0..1). */
export interface HandPose { curl: number[]; spread: number }
/** Idle arm offsets per teacher and side, in the character's own frame (radians): roll swings the hanging arm in toward the thigh, pitch moves the hand
 *  forward (+) or back, yaw turns it about the arm's long axis. Tuned from the hand close-ups (scripts/hand-shots.mjs); 0.3 rad of roll crosses the hands, so keep these small. */
export interface IdleArm { roll: number; pitch: number; yaw: number }
export const IDLE_ARM_LIMIT = 0.3;
/**
 * Level shoulders at rest (founder, 12 Dec 2026: "Leo still looks like he has scoliosis"). Measured with scripts/out/_pose2.mjs: the idle
 * pose left one shoulder about 4 cm lower than the other on both tutors. `k` is how much of that tilt is taken out (1 = level), `max` the
 * largest correction in radians. The chest is rolled about the tutor's forward axis and the neck is rolled back, so the head stays as it was.
 */
export const IDLE_POSTURE = {
  k: 1.2, max: 0.3,
  /**
   * Arms at rest (founder, 12 Dec 2026, looking at Kindness Street: "why's Leo's arms still like he has scoliosis?"). The baked idle clip
   * holds the arms forward of the body, bent, and not alike left and right. At rest each upper arm and forearm is turned most of the way
   * (`hang`, 0..1) to the SAME hanging line on both sides: straight down, a little out from the body and a little forward (radians), with
   * a small bend at the elbow. Measured from the bones in the tutor's own frame, so it holds wherever he faces.
   */
  hang: 0.8, out: 0.17, fwd: 0.02, foreOut: 0.06, foreFwd: 0.22,
};
/** Idle palm direction in the character's frame (x is out from the body for the left hand, mirrored for the right) and how far the wrist turns toward it (0..1). */
export interface IdlePalm { x: number; y: number; z: number; w: number }
export const IDLE_ARMS: Record<string, { L: IdleArm; R: IdleArm; shape: HandPose; palm: IdlePalm }> = {
  // Leo: the shared relaxed shape read as loose fists at his sides, so his idle fingers curl less.
  leo: { L: { roll: 0.13, pitch: -0.06, yaw: 0 }, R: { roll: 0.14, pitch: -0.06, yaw: 0 }, shape: { curl: [0.18, 0.2, 0.26, 0.32, 0.38], spread: 0.04 }, palm: { x: -0.97, y: -0.12, z: 0.15, w: 1 } },
  // Mia: her left arm (viewer's right) hung against the thigh and showed edge-on as a hook; swinging it out (+0.15 instead of -0.08) clears the leg. Right arm eased out a little for a gap too.
  mia: { L: { roll: 0.15, pitch: 0, yaw: 0 }, R: { roll: 0.14, pitch: 0, yaw: 0 }, shape: { curl: [0.22, 0.24, 0.3, 0.36, 0.42], spread: 0.04 }, palm: { x: -0.9, y: -0.1, z: 0.35, w: 0.7 } },
};
export const HAND_POSES = {
  /** Hanging at the side: loose, slightly curled, never a fist. */
  relaxed: { curl: [0.22, 0.24, 0.3, 0.36, 0.42], spread: 0.04 },
  /** Open palm: fingers straight and fanned a little (wave). */
  open: { curl: [0, 0.02, 0.02, 0.03, 0.05], spread: 0.75 },
  /** Soft open hand for open_hands, shrug and talking beats. */
  soft: { curl: [0.05, 0.1, 0.1, 0.14, 0.2], spread: 0.45 },
  /** Index out, the others curled, thumb tucked half way. */
  point: { curl: [0.5, 0, 0.95, 0.95, 0.95], spread: 0 },
  /** Fist with the thumb out (thumbs_up). */
  thumbsUp: { curl: [0, 0.95, 0.95, 0.95, 0.95], spread: 0 },
  /** Hand at the chin or the mouth. */
  curled: { curl: [0.3, 0.45, 0.5, 0.55, 0.6], spread: 0 },
} as const satisfies Record<string, HandPose>;
/** Largest bend of each finger's three joints (knuckle, middle, tip), radians; and the fan-out of each finger's knuckle. */
const FLEX_MAX = [[0.35, 0.8, 0.9], [1.35, 1.6, 1.1], [1.4, 1.7, 1.15], [1.4, 1.7, 1.15], [1.35, 1.7, 1.1]];
const SPREAD_MAX = [0, 0.22, 0, 0.2, 0.38];
/** The 5 Dec 2026 (third) models rest with the fingers fanned wide (they were generated that way so the fingers would be separate).
 *  A hand at rest holds its fingers together, so every pose first closes that fan by these angles (index, ring, pinky; the middle finger is the axis), then fans out by `spread`. */
const REST_FAN = [0, 0.2, 0, 0.16, 0.34];
interface HandWant { pose: HandPose; palm: THREE.Vector3 | null; w: number }
const clonePose = (p: HandPose): HandPose => ({ curl: [...p.curl], spread: p.spread });

/** Write a hand shape onto the finger bones: absolute (rest rotation + bend), so nothing piles up from frame to frame. */
/**
 * The 5 Dec 2026 models have mitten hands: the low-poly retopology fused the four fingers into one block (the thumb is separate). Bending the
 * finger bones one by one tears that block into lumps, so the four fingers move as one, gently (never a fist), and do not fan out.
 * Set to false again when a model with separate fingers ships.
 */
export const MITTEN_HANDS = false;
const MITTEN_MAX = 0.2, MITTEN_THUMB_MAX = 0.25;
export function applyHandPose(h: HandRig, pose: HandPose) {
  const ok = (v: number) => clamp(Number.isFinite(v) ? v : 0, 0, 1);
  const block = MITTEN_HANDS ? Math.min(MITTEN_MAX, ((ok(pose.curl[1]) + ok(pose.curl[2]) + ok(pose.curl[3]) + ok(pose.curl[4])) / 4) * 0.5) : 0;
  for (let i = 0; i < FINGER_NAMES.length; i++) {
    const c = MITTEN_HANDS ? (i === 0 ? Math.min(MITTEN_THUMB_MAX, ok(pose.curl[0])) : block) : ok(pose.curl[i]);
    for (let j = 0; j < 3; j++) {
      const jt = h.fingers[i][j];
      jt.bone.quaternion.copy(jt.rest).premultiply(pq.setFromAxisAngle(jt.flex, c * FLEX_MAX[i][j]));
      if (j === 0 && SPREAD_MAX[i] && !MITTEN_HANDS) jt.bone.quaternion.premultiply(pq.setFromAxisAngle(jt.spread, clamp(pose.spread, 0, 1) * SPREAD_MAX[i] - REST_FAN[i]));
    }
  }
}
const tq = new THREE.Quaternion();
/**
 * The clip's own finger pose into each joint's `clip` (and onto the bones). Tripo clips carry the first two joints of each finger; the tip
 * has no track, so it follows the middle joint's bend (a natural relaxed curl) instead of keeping whatever we wrote last.
 */
export function clipFingers(h: HandRig) {
  for (const f of h.fingers) {
    f[0].clip.copy(f[0].bone.quaternion); f[1].clip.copy(f[1].bone.quaternion);
    f[2].clip.copy(f[2].rest).premultiply(tq.setFromAxisAngle(f[2].flex, Math.min(1.2, f[1].bone.quaternion.angleTo(f[1].rest)) * 0.8));
    f[2].bone.quaternion.copy(f[2].clip);
  }
}
export function restHand(h: HandRig) { for (const f of h.fingers) for (const j of f) j.bone.quaternion.copy(j.rest); }

/** Talking-hand variations (seeded), like BEATS in animator.ts: which hands, how far forward/out/up. */
const BEATS: { l: number; r: number; fwd: number; out: number; up: number }[] = [
  { l: 0, r: 1, fwd: 0.15, out: 0.07, up: -0.05 },
  { l: 1, r: 0, fwd: 0.15, out: 0.07, up: -0.05 },
  { l: 1, r: 1, fwd: 0.13, out: 0.1, up: -0.08 },
  { l: 0, r: 1, fwd: 0.18, out: 0.04, up: 0.0 },
  { l: 0, r: 0, fwd: 0.15, out: 0.07, up: -0.05 },
];

export class GlbTeacherAnimator implements ActorAnimator {
  private time = 0;
  private queue: { turnId: number; command: SceneCommand }[] = [];
  private active: Active | null = null;
  private yaw = 0;
  private thoughtTurn = -1;
  private lastTurn = -1;
  private lastState: TeacherState = "offline";
  private stateTime = 0;
  private react = 0;
  private beat = 4;
  private beatAt = 0;
  private seed = 1234567;
  private announced = -1;
  private lookObject: string | null = null;
  private mixer: THREE.AnimationMixer;
  private ch: { upper: Channel; lower: Channel };
  private modBones: THREE.Bone[];
  private stanceW = 1;
  private base: THREE.Quaternion[];
  private armW = { L: 0, R: 0 };
  private idleW = 0;
  /** 1 = our finger shapes, 0 = the playing clip's own fingers (t_idle). */
  private ownHandW = 1;
  private lastNudge: number | undefined;
  private hand = { L: clonePose(HAND_POSES.relaxed), R: clonePose(HAND_POSES.relaxed) };
  private palmW = { L: 0, R: 0 };
  private palmDir = { L: new V(0, 0, 1), R: new V(0, 0, 1) };
  /** Test and tuning hook: a hand shape that replaces the automatic one (null = automatic). */
  handOverride: { L: HandPose | null; R: HandPose | null } = { L: null, R: null };
  /** Idle arm offsets for this teacher (a copy, so the tuning hook can change them live in a test build). */
  idleArm: { L: IdleArm; R: IdleArm };
  /** Idle palm direction (character frame, x is out from the body for the left hand and mirrored for the right) and blend; tuning hook too. */
  idlePalm: IdlePalm = { x: -0.9, y: -0.1, z: 0.35, w: 0.7 };
  /** Idle finger shape (tuning hook; HAND_POSES.relaxed unless a teacher needs a lighter curl). */
  idleShape: HandPose = clonePose(HAND_POSES.relaxed);
  private armT = { L: new V(), R: new V() };
  private hipRestY: number;
  private jointBase = 0;
  private stoolK = 0;
  private lookYaw = 0;
  pointed: string | null = null;
  /** mouthOpen is the lip-sync claim and stays 0 on purpose; `face` is what the painted states show (measured, for tests and the smoke run). */
  debug = { mouthOpen: 0, face: { blink: 0, mouth: 0, swap: false }, walking: false, gesture: null as string | null, action: null as string | null, pointing: null as string | null, upper: "idle", lower: "idle" };

  private face: FaceDriver | null = null;
  private clock = 0;
  /** True once a measured voice level has been seen in the current speaking stretch. Until then (and in scripted speech) the level is unknown. */
  private levelSeen = false;
  private readonly faceIn: FaceInput = { dt: 0, speaking: false, level: null, reducedMotion: false, t: 0 }; // reused every frame

  constructor(private rig: GlbRig) {
    rig.root.position.set(-0.15, 0, -0.7);
    if (rig.face) this.face = new FaceDriver(rig.face, rig.root.name === "teacher_mia" ? 7 : 3);
    const mine = IDLE_ARMS[rig.root.name.replace(/^teacher_/, "")] ?? IDLE_ARMS.leo;
    this.idleArm = { L: { ...mine.L }, R: { ...mine.R } };
    this.idleShape = clonePose(mine.shape);
    this.idlePalm = { ...mine.palm };
    this.mixer = new THREE.AnimationMixer(rig.model);
    this.ch = { upper: new Channel(this.mixer, "upper"), lower: new Channel(this.mixer, "lower") };
    const b = rig.bones;
    this.modBones = [b.hips, b.spine, b.spine1, b.spine2, b.neck, b.head, b.left.arm, b.left.fore, b.left.hand, b.right.arm, b.right.fore, b.right.hand,
      ...(b.legs ? [b.legs.L.up, b.legs.L.foot, b.legs.R.up, b.legs.R.foot] : []),
      // Finger knuckle and middle joints: Tripo clips carry them, and three skips writing a track whose value has not changed, so our hand
      // shapes would otherwise stick after the clip takes the fingers back.
      ...[rig.hands.left, rig.hands.right].flatMap((h) => h.fingers.flatMap((f) => [f[0].bone, f[1].bone]))];
    this.hipRestY = b.hips.position.y;
    this.applyLayers({ lower: "idle", upper: "idle", upperFrom: 0, lowerFrom: 0, loop: true, fade: 0, timeScale: 1 });
    this.mixer.update(0);
    // Snapshot AFTER the first mixer write. three only writes a bone when the blended value changes, so under reduced motion
    // (idle held at timeScale 0) the mixer never writes again; a rest-pose snapshot here would be restored every frame (T-pose).
    this.base = this.modBones.map((o) => o.quaternion.clone());
    rig.root.updateMatrixWorld(true);
    this.jointBase = this.lowestJoint();
  }

  /** Stop every action and release the mixer's bindings so a discarded animator leaves the shared bones at rest. */
  dispose() {
    this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.rig.model);
    this.face?.reset();
    restHand(this.rig.hands.left); restHand(this.rig.hands.right); // the mixer does not own the fingers, so put them back by hand
  }

  /** Lowest foot joint, in the root's local height (so it does not depend on where the root currently is). */
  private lowestJoint(): number {
    let min = Infinity;
    this.rig.root.getWorldPosition(t4);
    for (const f of this.rig.bones.feet) { f.getWorldPosition(t5); min = Math.min(min, t5.y - t4.y); }
    return min;
  }

  place(x: number, z: number, faceYaw = 0) {
    this.rig.root.position.set(x, 0, z);
    this.yaw = faceYaw;
    this.rig.root.rotation.y = faceYaw;
    this.active = null;
    this.queue = [];
    this.pointed = null;
    this.lookObject = null;
    this.armW.L = this.armW.R = 0;
    this.rig.holderOffset(0);
  }

  walkTarget(): THREE.Vector3 | null {
    return this.active?.kind === "walk" ? this.active.to : null;
  }

  gestureNow(gesture: Gesture) {
    if (!gesturePlan(gesture)) return;
    this.active = { kind: "gesture", gesture, t: 0, turnId: this.lastTurn };
  }

  private rand() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private applyLayers(l: Layer) {
    const c = this.rig.clips;
    // Standing still plays Tripo's own AI idle (t_idle, 7 Dec 2026), back and forth so the loop has no seam. The old "idle" clip needed
    // hand-made arm, wrist and finger fixes that bent the bodies; t_idle needs none and owns its fingers.
    const up = l.upper === "idle" && c.has("t_idle") ? "t_idle" : l.upper, lo = l.lower === "idle" && c.has("t_idle") ? "t_idle" : l.lower;
    this.ch.upper.play(c.get(up)!.upper, { from: up === l.upper ? l.upperFrom : 0, loop: up === l.upper ? l.loop : true, fade: l.fade, timeScale: l.upperTimeScale ?? l.timeScale, pingpong: up === l.upper ? l.pingpong : true });
    this.ch.lower.play(c.get(lo)!.lower, { from: lo === l.lower ? l.lowerFrom : 0, loop: lo === l.lower ? l.loop : true, fade: l.fade, timeScale: l.timeScale, pingpong: lo !== l.lower });
    this.debug.upper = l.upper;
    this.debug.lower = l.lower;
  }

  /** Rotation given in the character's own frame (x pitch, y yaw, z roll), applied to a bone on top of the clip pose. */
  private addRot(b: THREE.Object3D, x: number, y: number, z: number) {
    if (!x && !y && !z) return;
    this.rig.root.getWorldQuaternion(rq);
    eu.set(x, y, z);
    dq.setFromEuler(eu);
    dq.premultiply(rq).multiply(rq.invert());
    rotateWorld(b, dq);
  }

  update(f: FrameInput) {
    const dt = Math.min(f.dt, 0.1);
    this.time += dt;
    const { rig } = this;
    const b = rig.bones;

    // --- turn / state bookkeeping (same rules as TeacherAnimator) ------------------------------
    if (f.turnId !== this.lastTurn) {
      this.queue = [];
      this.active = null;
      this.pointed = null;
      this.lookObject = null;
      if (f.interrupted) this.react = 0.45;
      this.lastTurn = f.turnId;
    }
    if (f.state !== this.lastState) {
      if (f.state === "thinking" && !this.active) this.active = { kind: "gesture", gesture: "nod", t: 0.5, turnId: f.turnId };
      this.lastState = f.state;
      this.stateTime = 0;
    }
    this.stateTime += dt;
    if (f.state === "listening" && this.active?.kind === "act") this.active = null;
    this.react = Math.max(0, this.react - dt);

    for (const d of f.takeDirectives()) if (d.turnId === f.turnId) this.queue.push(d);
    if (f.state === "listening" && this.queue.some((d) => d.command.name === "act")) this.queue = this.queue.filter((d) => d.command.name !== "act");
    if (!this.active && this.queue.length) this.begin(this.queue.shift()!, f);

    const red = f.reducedMotion;
    const m = red ? 0.35 : 1;

    // --- locomotion --------------------------------------------------------------------------------
    let walking: "walk" | "run" | null = null;
    let walkScale = 1;
    let desiredYaw = Math.atan2(f.camera.x - rig.root.position.x, f.camera.z - rig.root.position.z);
    if (this.active?.kind === "walk") {
      v1.copy(this.active.to).sub(rig.root.position).setY(0);
      const dist = v1.length();
      if (dist < 0.04) this.active = null;
      else {
        // The clip's own speed decides how fast we move, so the planted foot does not skate. Long walks speed up a little.
        const want = 1.0 + Math.min(dist, 5) * 0.18;
        const useRun = !red && want > rig.stride.walk * 1.5;
        const stride = useRun ? rig.stride.run : rig.stride.walk;
        walkScale = clamp(want / Math.max(0.2, stride), 0.6, 1.5);
        walking = useRun ? "run" : "walk";
        const step = Math.min(dist, walkScale * stride * dt);
        rig.root.position.addScaledVector(v1.normalize(), step);
        desiredYaw = Math.atan2(v1.x, v1.z);
      }
    }

    // --- pointing ------------------------------------------------------------------------------------
    let pointArm: ArmSide | null = null;
    let pointWorld: THREE.Vector3 | null = null;
    if (this.active?.kind === "point") {
      this.active.t += dt;
      pointWorld = f.resolveTarget(this.active.target);
      if (!pointWorld || this.active.t > 3.0) {
        this.active = null;
        this.pointed = null;
        pointWorld = null;
      } else {
        const toT = Math.atan2(pointWorld.x - rig.root.position.x, pointWorld.z - rig.root.position.z);
        const rel = wrap(toT - desiredYaw);
        // The body turns only a little (about 25 degrees at most) so the face stays toward the child; the arm does the aiming (IK below).
        desiredYaw = desiredYaw + clamp(rel, -0.45, 0.45);
        pointArm = rel > 0 ? "L" : "R";
        this.pointed = this.active.t > 0.35 ? this.active.target : null;
        this.lookObject = this.active.t < 0.5 ? this.active.target : null; // a short glance; then the face is back toward the child
      }
    } else if (this.active?.kind !== "gesture") this.lookObject = null;

    this.yaw += wrap(desiredYaw - this.yaw) * damp(walking ? 9 : 5, dt);
    rig.root.rotation.y = this.yaw;

    // --- voice level, beats ----------------------------------------------------------------------------
    const level = clamp((f.outputLevel - 0.01) * 9, 0, 1);
    const t = this.time;
    if (f.state === "speaking" && t > this.beatAt) {
      let next = Math.floor(this.rand() * BEATS.length);
      if (next === this.beat) next = (next + 1) % BEATS.length;
      this.beat = next;
      this.beatAt = t + 1.6 + this.rand() * 1.4;
    }
    if (f.state === "thinking" && this.stateTime > 1.1 && !this.active && this.thoughtTurn !== f.turnId) {
      this.thoughtTurn = f.turnId;
      this.active = { kind: "gesture", gesture: "think", t: 0, turnId: f.turnId };
    }

    // --- gesture / act clocks ------------------------------------------------------------------------------
    let gesture: Gesture | null = null;
    let act: Action | null = null;
    let actU = 0, actNom = 1, actEnv = 0;
    if (this.active?.kind === "gesture") {
      this.active.t += dt;
      gesture = this.active.gesture;
      if (this.active.t > GESTURE_SEC[gesture]) { this.active = null; gesture = null; }
    }
    if (this.active?.kind === "act") {
      const a = this.active;
      const dur = ACTION_SEC[a.action] * (red ? 0.5 : 1);
      a.t += dt;
      actNom = ACTION_SEC[a.action];
      actU = a.t * (actNom / dur);
      actEnv = Math.max(0, Math.min(1, actU / 0.4, (actNom - actU) / 0.4));
      act = a.action;
      if (a.t >= dur) { this.active = null; act = null; }
    }

    // --- clip layers --------------------------------------------------------------------------------------------
    const layer = chooseLayers({ walking, walkSpeedScale: walkScale, act, gesture, reducedMotion: red });
    if (act === "jump" || act === "hop") {
      const clip = rig.clips.get(act === "hop" ? "t_hop" : "jump")!.full;
      layer.timeScale *= fitTimeScale(clip.duration, ACTION_SEC[act] * (red ? 0.5 : 1));
    }
    // Poise: standing and waiting on the landing, the idle clip runs at about half speed (alive, not fidgety; a near-frozen 0.12 read as robotic, founder 5 Dec 2026).
    const poise = !!f.poise && !red;
    if (poise && layer.lower === "idle" && layer.upper === "idle") layer.timeScale = 0.5;
    if (f.nudge !== undefined && f.nudge !== this.lastNudge) { if (this.lastNudge !== undefined && !red) this.react = Math.max(this.react, 0.22); this.lastNudge = f.nudge; }
    this.applyLayers(layer);

    // --- run the mixer, then draw on top ------------------------------------------------------------------------
    // Bones we adjust by hand are put back to what the mixer last wrote, so offsets never pile up frame after frame.
    this.modBones.forEach((o, i) => o.quaternion.copy(this.base[i]));
    this.mixer.update(dt);
    this.modBones.forEach((o, i) => this.base[i].copy(o.quaternion));
    const hips = b.hips;
    // Small motion: the vertical travel of a jump or climb shrinks to a tenth (the legs still tuck, so the feet peak about 0.14 m off the floor in a small-motion jump vs about 0.3-0.4 normally; a sit must keep its full drop or the legs would hang in the air).
    if (red && (act === "jump" || act === "hop" || act === "climb")) hips.position.y = this.hipRestY + (hips.position.y - this.hipRestY) * 0.1;
    rig.root.updateMatrixWorld(true);

    // Arms by IK.
    const want = { L: { w: 0, t: new V() } as ArmWant, R: { w: 0, t: new V() } as ArmWant };
    this.armTargets(f, want, { gesture, gestureT: this.active?.kind === "gesture" ? this.active.t : 0, act, actU, actEnv, walking: !!walking, pointArm, pointWorld, level, m });
    const pole = new V(0, -1, -0.5);
    for (const side of ["L", "R"] as const) {
      const arms = side === "L" ? b.left : b.right;
      const w = this.armW[side];
      const nw = w + (want[side].w - w) * damp(want[side].w > w ? 9 : 7, dt);
      this.armW[side] = nw < 0.003 && want[side].w === 0 ? 0 : nw;
      if (this.armW[side] > 0.003) {
        if (w < 0.003) this.armT[side].copy(want[side].t); else this.armT[side].lerp(want[side].t, damp(16, dt));
        rig.root.getWorldQuaternion(rq);
        const out = side === "L" ? 1 : -1;
        // Pointing: the elbow stays out to the side and low, so the raised arm never crosses the face. Everything else keeps the relaxed elbow.
        if (this.active?.kind === "point") pole.set(out * 1, -0.5, -0.1).applyQuaternion(rq);
        else if (this.active?.kind === "gesture" && this.active.gesture === "wave") pole.set(out * 0.3, -1, 0.1).applyQuaternion(rq); // elbow down and a little out, not back
        else pole.set(out * 0.45, -1, -0.5).applyQuaternion(rq);
        solveArm(arms, this.armT[side], pole, this.armW[side]);
      }
    }

    // Feet under the hips whenever the tutor stands (idle or gesturing), not while walking or doing an act.
    this.stanceW += ((!act && !walking ? 1 : 0) - this.stanceW) * damp(6, dt);
    const sw = this.stanceW;
    // Stance: the idle clip brings both feet to the middle (one in front of the other, it reads as crossed legs). A teacher stands with
    // the feet under the hips and the toes a little out: swing each thigh out about the forward axis, then keep the sole flat.
    if (b.legs && sw > 0.003) {
      rig.root.updateMatrixWorld(true);
      for (const side of ["L", "R"] as const) {
        const leg = b.legs[side];
        const hip = rig.root.worldToLocal(leg.up.getWorldPosition(t1)), foot = rig.root.worldToLocal(leg.foot.getWorldPosition(t2));
        const drop = Math.max(0.2, hip.y - foot.y);
        const ang = Math.max(-0.3, Math.min(0.3, Math.atan2(hip.x * 1.05 - foot.x, drop)));
        const out = side === "L" ? 1 : -1;
        this.addRot(leg.up, 0, 0, ang * sw);
        this.addRot(leg.foot, 0, 0.12 * out * sw, -ang * sw);
      }
    }

    // Idle stance (arms hang at the sides, slow weight shift and breathing sway). Only while nothing else owns the body; blended in and out.
    const calm = !act && !gesture && !walking;
    this.idleW += ((calm ? 1 : 0) - this.idleW) * damp(6, dt);
    if (this.idleW > 0.003 && !rig.clips.has("t_idle")) {
      const iw = this.idleW;
      // Arm relax: the clip's arms hang out from the body; swing them in about the character's forward axis (a little less on the left: slight asymmetry). Static, so it also holds under reduced motion.
      const ia = this.idleArm;
      this.addRot(b.left.arm, ia.L.pitch * iw * (1 - this.armW.L), ia.L.yaw * iw * (1 - this.armW.L), ia.L.roll * iw * (1 - this.armW.L));
      this.addRot(b.right.arm, ia.R.pitch * iw * (1 - this.armW.R), ia.R.yaw * iw * (1 - this.armW.R), ia.R.roll * iw * (1 - this.armW.R));
      // Hanging hands continue the line of the forearm. The idle clip flexes the wrists forward and in, so the hands curled in front of the
      // thighs (founder, 5 Dec 2026): turn each hand most of the way back onto the forearm's line. Static, so it holds under reduced motion.
      rig.root.updateMatrixWorld(true);
      for (const side of ["L", "R"] as const) {
        const arm = side === "L" ? b.left : b.right, hr = side === "L" ? rig.hands.left : rig.hands.right;
        const k2 = 0.75 * iw * (1 - this.armW[side]);
        if (k2 < 0.01) continue;
        const fore = t1.copy(arm.hand.getWorldPosition(t2)).sub(arm.fore.getWorldPosition(t3)).normalize();
        const along = t4.copy(hr.along).applyQuaternion(arm.hand.getWorldQuaternion(pq)).normalize();
        dq.setFromUnitVectors(along, fore); dq.slerp(pq.identity(), 1 - k2);
        rotateWorld(arm.hand, dq);
      }
      const sway = red ? 0 : 1;
      const shift = Math.sin(t * 0.45) * sway * (poise ? 0.6 : 1); // slow weight shift (a bit less when poised)
      const breath = Math.sin(t * 1.5) * sway;
      this.addRot(b.hips, 0, 0, (0.018 * shift + 0.01) * iw);
      this.addRot(b.spine, 0.006 * breath * iw, 0, (-0.014 * shift - 0.006) * iw);
      this.addRot(b.spine2, 0.012 * breath * iw, 0, 0);
      this.addRot(b.head, 0, 0, (0.03 - 0.01 * shift) * iw);
    }

    if (this.idleW > 0.003) {
      const iw = this.idleW;
      // Level the shoulders (see IDLE_POSTURE): measure the tilt of the line between the upper arms, roll the chest to take it out.
      if (IDLE_POSTURE.k > 0) {
        rig.root.updateMatrixWorld(true);
        const fwd = t1.set(0, 0, 1).applyQuaternion(rig.root.getWorldQuaternion(pq)); fwd.y = 0; fwd.normalize(); // the way the body really faces (the start screen turns the tutors toward each other)
        const across = t2.copy(b.left.arm.getWorldPosition(t3)).sub(b.right.arm.getWorldPosition(t4));
        const side = Math.hypot(across.x, across.z);
        if (side > 0.02) {
          const tilt = clamp(Math.atan2(across.y, side), -IDLE_POSTURE.max, IDLE_POSTURE.max) * IDLE_POSTURE.k * iw;
          // Which way to turn about the forward axis: the sign that lowers the higher shoulder (left of the tutor is +x in his own frame).
          const sign = fwd.x * across.z - fwd.z * across.x > 0 ? 1 : -1;
          dq.setFromAxisAngle(fwd, sign * tilt);
          rotateWorld(b.spine2, dq);
          b.spine2.updateMatrixWorld(true);
          // The neck and the arms are turned back, so the head and the hanging hands stay where they were: only the shoulder line moves.
          dq.invert();
          rotateWorld(b.neck, dq); rotateWorld(b.left.arm, dq); rotateWorld(b.right.arm, dq);
        }
      }
      // Arms hang alike on both sides (see IDLE_POSTURE.hang). Not while an arm is busy with a gesture or pointing.
      if (IDLE_POSTURE.hang > 0) {
        rig.root.updateMatrixWorld(true);
        const fwd = t5.set(0, 0, 1).applyQuaternion(rig.root.getWorldQuaternion(pq)); fwd.y = 0; fwd.normalize();
        const left = t6.set(fwd.z, 0, -fwd.x); // up x forward: the tutor's own left
        for (const side of ["L", "R"] as const) {
          const arm = side === "L" ? b.left : b.right, o = side === "L" ? 1 : -1;
          const k = IDLE_POSTURE.hang * iw * (1 - this.armW[side]);
          if (k < 0.01) continue;
          const want = (out: number, f: number) => t4.set(left.x * o * out + fwd.x * f, -1, left.z * o * out + fwd.z * f).normalize();
          const upper = t1.copy(arm.fore.getWorldPosition(t2)).sub(arm.arm.getWorldPosition(t3)).normalize();
          dq.setFromUnitVectors(upper, want(Math.sin(IDLE_POSTURE.out), Math.sin(IDLE_POSTURE.fwd))); dq.slerp(pq.identity(), 1 - k);
          rotateWorld(arm.arm, dq);
          arm.arm.updateMatrixWorld(true);
          const lower = t1.copy(arm.hand.getWorldPosition(t2)).sub(arm.fore.getWorldPosition(t3)).normalize();
          dq.setFromUnitVectors(lower, want(Math.sin(IDLE_POSTURE.foreOut), Math.sin(IDLE_POSTURE.foreFwd))); dq.slerp(pq.identity(), 1 - k);
          rotateWorld(arm.fore, dq);
          arm.fore.updateMatrixWorld(true);
        }
      }
    }

    // Body language on top of the clip: breathing is in the idle clip; here the conversation state.
    const spineK = f.state === "listening" ? 0.07 : f.state === "speaking" ? 0.03 + level * 0.03 : f.state === "thinking" ? -0.02 : 0;
    this.addRot(b.spine1, spineK * (red ? 0.5 : 1) + (this.react > 0 ? 0.1 * (this.react / 0.45) : 0), f.state === "speaking" ? Math.sin(t * 0.7) * 0.04 * m : 0, 0);
    let hp = 0, hy = 0, hr = 0;
    if (f.state === "speaking") { hp += Math.sin(t * 2.6) * 0.03 * m + level * 0.04; hy += Math.sin(t * 0.9) * 0.05 * m; }
    else if (f.state === "listening") { const inL = clamp(f.inputLevel * 8, 0, 1); hp += Math.sin(t * 3.1) * 0.035 * (0.4 + inL) * m; hr += 0.08; }
    else if (f.state === "thinking") { hp += Math.sin(t * 1.3) * 0.02 - 0.1; hy += 0.28; hr -= 0.06; }
    if (this.react > 0) hp -= 0.08 * (this.react / 0.45);
    if (gesture === "nod") hp += Math.max(0, Math.sin(this.active?.kind === "gesture" ? this.active.t * 9 : 0)) * 0.28 * (red ? 0.6 : 1);
    if (gesture === "shrug") hr += 0.14;
    if (act === "eat") hp += 0.05 * smooth(actU) + (0.1 + Math.abs(Math.sin(actU * 10)) * 0.12) * (actU > 0.5 && actU < actNom - 0.4 ? 1 : 0) * 0.5 * m;

    // Look at the child (or the thing being pointed at), clamped; split between neck and head.
    const lookAt = (this.lookObject && f.resolveTarget(this.lookObject)) || f.gaze || f.camera;
    b.head.getWorldPosition(t1);
    t2.copy(lookAt).sub(t1);
    const lookYaw = clamp(wrap(Math.atan2(t2.x, t2.z) - this.yaw), -1.0, 1.0) * (this.lookObject ? 0.5 : 1);
    const lookPitch = clamp(-Math.atan2(t2.y, Math.hypot(t2.x, t2.z)), -0.45, 0.45);
    const away = f.state === "thinking" && !this.lookObject;
    this.lookYaw += ((away ? 0 : lookYaw) - this.lookYaw) * damp(8, dt);
    const lp = away ? 0 : lookPitch;
    if (!(act === "swim")) {
      this.addRot(b.neck, lp * 0.35, this.lookYaw * 0.4, 0);
      this.addRot(b.head, hp + lp * 0.45, hy + this.lookYaw * 0.45, hr);
    }
    rig.root.updateMatrixWorld(true);

    // Hands: wrist roll (palm toward the child) and finger shapes.
    this.handsUpdate(f, dt, { gesture, gestureT: this.active?.kind === "gesture" ? this.active.t : 0, act, pointArm, level });
    rig.root.updateMatrixWorld(true);

    // --- ground: the feet decide the height (jumps lift the root, so root.position.y is the jump height) --------
    const ground = f.groundY ? f.groundY(rig.root.position.x, rig.root.position.z) : 0;
    const air = clamp(this.lowestJoint() - this.jointBase, -0.3, 1.5);
    // Only a jump, a climb or a swim count as "in the air": the feet really leave the floor and root.position.y is the height. A run clip has
    // a flight phase in every stride, a walk has a lifted foot, and both are just the animation; they must not make the reported height
    // jump around (or hold a 0.1 m "height" while the clip fades back to idle). The body itself looks the same either way, because the
    // root rises by exactly what the holder drops. Feet below the floor are always lifted back up.
    const airborne = act === "jump" || act === "hop" || act === "climb" || act === "swim";
    rig.root.position.y = ground + (airborne ? Math.max(0, air) : 0);
    rig.holderOffset(airborne ? -air : -Math.min(0, air));
    // Contact shadow stays on the floor and fades as the body lifts off it.
    const lift = Math.max(0, rig.root.position.y - ground);
    rig.blob.position.y = 0.012 - lift;
    (rig.blob.material as THREE.MeshBasicMaterial).opacity = 0.4 * clamp(1 - lift * 1.5, 0.15, 1);
    rig.blob.visible = act !== "swim";
    // Pretend stool under the sit clip (the clip sits at chair height).
    this.stoolK += ((act === "sit" ? 1 : 0) - this.stoolK) * damp(10, dt);
    rig.stool.visible = this.stoolK > 0.02;
    rig.stool.scale.set(1, Math.max(0.001, 0.5 * this.stoolK), 1);
    rig.stool.position.set(0, 0.25 * this.stoolK, -0.12);

    rig.helmet.visible = f.helmet;

    // --- telemetry -------------------------------------------------------------------------------------------------
    if (this.announced !== f.turnId && (f.state === "speaking" || (this.active && f.state !== "thinking"))) {
      this.announced = f.turnId;
      f.onFirstAnimation(f.turnId);
    }
    this.debug.mouthOpen = 0; // never claim lip sync
    this.clock += dt;
    if (this.face) {
      // FrameInput.outputLevel is 0 both for real silence and for "no level" (scripted or simulated speech). Unknown = no level has been seen yet in
      // this speaking stretch, unless the caller says so explicitly with outputLevelKnown. Real silence (level 0 after sound) closes the mouth.
      const speaking = f.state === "speaking";
      if (!speaking) this.levelSeen = false;
      else if (f.outputLevel > 0.002) this.levelSeen = true;
      const known = (f as { outputLevelKnown?: boolean }).outputLevelKnown ?? this.levelSeen;
      const fi = this.faceIn;
      fi.dt = dt; fi.speaking = speaking; fi.level = known ? level : null; fi.reducedMotion = red; fi.t = this.clock;
      this.face.update(fi);
      this.debug.face.blink = this.face.blink; this.debug.face.mouth = this.face.mouth; this.debug.face.swap = true;
    }
    this.debug.walking = !!walking;
    this.debug.gesture = this.active?.kind === "gesture" ? this.active.gesture : null;
    this.debug.action = this.active?.kind === "act" ? this.active.action : null;
    this.debug.pointing = this.active?.kind === "point" ? this.active.target : null;
  }

  /** Which hand shape and palm direction each hand wants this frame (palm directions in the character's frame: x out from the body, y up, z forward). */
  private handWants(f: FrameInput, c: { gesture: Gesture | null; gestureT: number; act: Action | null; pointArm: ArmSide | null; level: number }): { L: HandWant; R: HandWant } {
    const rel = (): HandWant => ({ pose: HAND_POSES.relaxed, palm: null, w: 0 });
    const want = { L: rel(), R: rel() };
    const sides = ["L", "R"] as const;
    const out = (s: ArmSide) => (s === "L" ? 1 : -1);
    const forward = (s: ArmSide, x: number, y: number, z: number, w: number, pose: HandPose) => { want[s] = { pose, palm: new V(out(s) * x, y, z).normalize(), w }; };
    if (c.pointArm) {
      want[c.pointArm] = { pose: HAND_POSES.point, palm: null, w: 0 };
      return want;
    }
    if (c.act === "eat") { want.R = { pose: HAND_POSES.curled, palm: null, w: 0 }; want.L = { pose: HAND_POSES.curled, palm: null, w: 0 }; return want; }
    if (c.act === "clap") { for (const s of sides) want[s] = { pose: { curl: [0.05, 0.05, 0.05, 0.08, 0.1], spread: 0.1 }, palm: null, w: 0 }; return want; }
    if (c.act || !c.gesture) {
      if (!c.act && f.state === "speaking") {
        // Talking hands (the same hands the IK lifts): open, palms turned up and a little toward the child.
        const bt = BEATS[this.beat];
        if (bt.l) forward("L", 0.15, 0.55, 0.8, 0.7, HAND_POSES.soft);
        if (bt.r) forward("R", 0.15, 0.55, 0.8, 0.7, HAND_POSES.soft);
      } else if (!c.act && !this.handOverride.L && !this.handOverride.R) {
        // Idle: palms turned in toward the thighs, not facing forward (a forced hand shape, used by tuning and tests, skips this roll).
        { const p = this.idlePalm; for (const s of sides) forward(s, p.x, p.y, p.z, p.w, this.idleShape); }
      }
      return want;
    }
    const e = smooth(Math.min(1, c.gestureT / 0.3)) * smooth(Math.min(1, (GESTURE_SEC[c.gesture] - c.gestureT) / 0.3));
    switch (c.gesture) {
      case "wave": forward("R", 0.35, 0.1, 1, e, HAND_POSES.open); break;
      case "open_hands": forward("L", 0.1, 0.75, 0.65, e, HAND_POSES.soft); forward("R", 0.1, 0.75, 0.65, e, HAND_POSES.soft); break;
      case "shrug": forward("L", 0.3, 0.8, 0.5, e, HAND_POSES.soft); forward("R", 0.3, 0.8, 0.5, e, HAND_POSES.soft); break;
      case "think": want.R = { pose: HAND_POSES.curled, palm: null, w: 0 }; break;
      case "thumbs_up": want.R = { pose: HAND_POSES.thumbsUp, palm: new V(1, 0.1, 0.25).normalize(), w: e }; break; // fist in front of the chest, palm turned in so the thumb points up
    }
    return want;
  }

  private handsUpdate(f: FrameInput, dt: number, c: { gesture: Gesture | null; gestureT: number; act: Action | null; pointArm: ArmSide | null; level: number }) {
    const { rig } = this;
    // A baked clip gesture carries its own finger tracks: nothing of ours may overwrite them.
    if (c.gesture && !c.act && gesturePlan(c.gesture)?.kind === "clip") return;
    // Standing still with t_idle: the clip's own relaxed fingers and wrists (no forced idle palm or curl), blended so talking hands ease back
    // into the clip's hands instead of snapping. Talking hands and tuning overrides still apply.
    const clipHands = rig.clips.has("t_idle") && !c.gesture && !c.act && !c.pointArm && f.state !== "speaking" && !this.handOverride.L && !this.handOverride.R;
    this.ownHandW += ((clipHands ? 0 : 1) - this.ownHandW) * damp(8, dt);
    if (clipHands && this.ownHandW < 0.01) { this.ownHandW = 0; this.palmW.L = this.palmW.R = 0; clipFingers(rig.hands.left); clipFingers(rig.hands.right); return; }
    const want = clipHands ? { L: { pose: this.hand.L, palm: null, w: 0 }, R: { pose: this.hand.R, palm: null, w: 0 } } : this.handWants(f, c);
    rig.root.getWorldQuaternion(rq);
    for (const side of ["L", "R"] as const) {
      const hr = side === "L" ? rig.hands.left : rig.hands.right;
      const hb = side === "L" ? rig.bones.left.hand : rig.bones.right.hand;
      const w = want[side];
      // Wrist roll: turn the palm toward the wanted direction, blended in with the gesture.
      const tw = w.palm ? w.w : 0;
      this.palmW[side] += (tw - this.palmW[side]) * damp(tw > this.palmW[side] ? 14 : 9, dt);
      if (w.palm) this.palmDir[side].copy(w.palm);
      if (this.palmW[side] > 0.01) {
        rig.root.updateMatrixWorld(true);
        hb.getWorldQuaternion(pq);
        const along = t3.copy(hr.along).applyQuaternion(pq).normalize();
        const palm = t4.copy(hr.palm).applyQuaternion(pq);
        const tgt = t5.copy(this.palmDir[side]).applyQuaternion(rq);
        palm.addScaledVector(along, -palm.dot(along));
        tgt.addScaledVector(along, -tgt.dot(along));
        if (palm.lengthSq() > 1e-8 && tgt.lengthSq() > 1e-8) {
          const ang = Math.atan2(along.dot(t1.crossVectors(palm, tgt)), palm.dot(tgt));
          dq.setFromAxisAngle(along, ang * this.palmW[side]);
          rotateWorld(hb, dq);
        }
      }
      // Finger shape: ease toward the wanted shape.
      const ov = this.handOverride[side];
      const target = ov ?? w.pose;
      const cur = this.hand[side], k = damp(12, dt);
      for (let i = 0; i < cur.curl.length; i++) cur.curl[i] += (target.curl[i] - cur.curl[i]) * k;
      cur.spread += (target.spread - cur.spread) * k;
      const keep = 1 - this.ownHandW;
      if (keep > 0.001) clipFingers(hr);
      applyHandPose(hr, cur);
      if (keep > 0.001) for (const fj of hr.fingers) for (const j of fj) j.bone.quaternion.slerp(j.clip, keep);
    }
  }

  private begin(d: { turnId: number; command: SceneCommand }, f: FrameInput) {
    const c = d.command;
    switch (c.name) {
      case "moveTeacherTo": {
        const spot = f.resolveSpot(c.spot);
        // A spot must be two real numbers: a lookup that returned something odd (a prototype object) is not a place to walk to.
        if (Array.isArray(spot) && Number.isFinite(spot[0]) && Number.isFinite(spot[1])) this.active = { kind: "walk", to: new THREE.Vector3(spot[0], 0, spot[1]), turnId: d.turnId };
        break;
      }
      case "pointAt":
        if (f.resolveTarget(c.target)) this.active = { kind: "point", target: c.target, t: 0, turnId: d.turnId };
        break;
      case "gesture":
        // Same rule as acts: only gestures that have a plan are played, so an unknown id can never leave a gesture "running".
        if (gesturePlan(c.gesture)) this.active = { kind: "gesture", gesture: c.gesture, t: 0, turnId: d.turnId };
        break;
      case "act":
        // Only the seven known acts have a plan; anything else is ignored here even if it got past the validator.
        if (actPlan(c.action)) this.active = { kind: "act", action: c.action, t: 0, turnId: d.turnId };
        break;
      case "inviteTap":
        if (f.resolveTarget(c.target)) this.active = { kind: "point", target: c.target, t: 0.6, turnId: d.turnId };
        break;
      case "writeOnBoard":
        this.lookObject = "board";
        // At the board (the controller walks the tutor there first): reach toward it, like writing. A world with no board to point at keeps the nod.
        this.active = f.resolveTarget("board") ? { kind: "point", target: "board", t: 0, turnId: d.turnId } : { kind: "gesture", gesture: "nod", t: 0.6, turnId: d.turnId };
        break;
    }
  }

  /** Where each hand should be this frame (world), and how strongly the IK owns the arm. Offsets are in model units. */
  private armTargets(
    f: FrameInput, want: { L: ArmWant; R: ArmWant },
    c: { gesture: Gesture | null; gestureT: number; act: Action | null; actU: number; actEnv: number; walking: boolean; pointArm: ArmSide | null; pointWorld: THREE.Vector3 | null; level: number; m: number },
  ) {
    const { rig } = this;
    const k = rig.scale;
    rig.root.getWorldQuaternion(rq);
    const shoulder = (s: ArmSide, out: THREE.Vector3) => (s === "L" ? rig.bones.left : rig.bones.right).arm.getWorldPosition(out);
    // Offset from a side's shoulder in the character's frame: out (away from the body), up, forward.
    const rel = (s: ArmSide, out: number, up: number, fwd: number) => shoulder(s, new V()).add(new V((s === "L" ? 1 : -1) * out, up, fwd).multiplyScalar(k).applyQuaternion(rq));
    const set = (s: ArmSide, w: number, tgt: THREE.Vector3) => { want[s].w = Math.max(want[s].w, w); want[s].t.copy(tgt); };
    const head = rig.bones.head.getWorldPosition(new V());
    const mouth = () => head.clone().add(new V(0, 0.045, 0.1).multiplyScalar(k).applyQuaternion(rq));
    const m = c.m;

    if (c.pointArm && c.pointWorld) {
      // The body only turns a little, so a board BEHIND the teacher would put the arm straight along the line of sight (a hand in front of the
      // face). Swing the arm out to the side until it is at least ~55 degrees out from the line of sight: it still points at the board from the
      // child's side of the room, and it never crosses the face.
      const sh = shoulder(c.pointArm, new V());
      const dir = c.pointWorld.clone().sub(sh).normalize();
      const q = rq.clone().invert();
      const local = dir.clone().applyQuaternion(q); // x = toward the character's left
      const sideSign = c.pointArm === "L" ? 1 : -1;
      const minSide = 0.85;
      if (local.x * sideSign < minSide) {
        local.x = sideSign * minSide;
        const rest = Math.sqrt(Math.max(0, 1 - minSide * minSide)), yz = Math.hypot(local.y, local.z) || 1;
        local.y = (local.y / yz) * rest; local.z = (local.z / yz) * rest;
      }
      const aim = sh.clone().add(local.applyQuaternion(rq).multiplyScalar(Math.max(0.5, sh.distanceTo(c.pointWorld))));
      set(c.pointArm, smooth(Math.min(1, (this.active?.kind === "point" ? this.active.t : 0) / 0.35)), aim);
      return;
    }
    if (c.act === "eat") {
      // Hand to the mouth and back, left hand held at the chest. TODO: replace with a real eating clip and a snack prop.
      const cyc = 0.5 - 0.5 * Math.cos((c.actU / 1.7) * Math.PI * 2);
      const up = smooth(cyc * 1.6) * c.actEnv;
      const low = rel("R", 0.08, -0.05, 0.14);
      set("R", c.actEnv, low.lerp(mouth(), up));
      set("L", c.actEnv * 0.8, rel("L", 0.05, -0.02, 0.15));
      return;
    }
    if (c.act || c.walking) return;
    if (c.gesture) {
      const gp = gesturePlan(c.gesture);
      const e0 = smooth(Math.min(1, c.gestureT / 0.4)) * smooth(Math.min(1, (GESTURE_SEC[c.gesture] - c.gestureT) / 0.45));
      if (gp?.kind === "ik") {
        // The hand travels to and from its place along a line from where a hanging hand is (beside the hip), with the IK fully on for most of the
        // way. Fading the IK weight alone swings the whole arm out sideways on the way down (a blend of "raised" and "hanging" rotations).
        const e = smooth(Math.min(1, e0 * 2.2));
        const path = e0;
        const hang = (sd: ArmSide) => rel(sd, 0.05, -0.23, 0.035); // offsets are in model units (the arm reaches about 0.25)
        const go = (sd: ArmSide, w: number, tgt: THREE.Vector3) => set(sd, w, hang(sd).lerp(tgt, path));
        switch (gp.pose) {
          // Hand beside and a little above the shoulder, clear of the head (was 0.07 out / 0.17 up: it sat against the ear like a salute), so the elbow shows and the swing reads as a wave.
          // A relaxed wave: the elbow stays low and a little out, the forearm comes up, the hand is beside the head and rocks side to side.
          // (Hand 0.15 out / 0.13 up put the elbow out at shoulder height with the forearm straight up: a stiff L, founder 5 Dec 2026.)
          case "wave": go("R", e, rel("R", 0.125 + Math.sin(c.gestureT * 9) * 0.04 * m, 0.085, 0.1)); break;
          case "think": go("R", e, head.clone().add(new V(-0.035, -0.075, 0.12).multiplyScalar(k).applyQuaternion(rq))); go("L", e * 0.7, rel("L", 0.04, -0.06, 0.16)); break; // the wrist sits under the chin, the curled fingers touch it (not the eyes)
          case "thumbs_up": go("R", e, rel("R", 0.1, -0.05, 0.24)); break;
          case "open_hands": go("L", e, rel("L", 0.1, -0.03, 0.17)); go("R", e, rel("R", 0.1, -0.03, 0.17)); break;
          case "shrug": go("L", e, rel("L", 0.17 * Math.max(m, 0.6), -0.07, 0.09)); go("R", e, rel("R", 0.17 * Math.max(m, 0.6), -0.07, 0.09)); break;
        }
      }
      return;
    }
    if (f.state === "speaking") {
      const bt = BEATS[this.beat];
      const pulse = c.level * 0.04 * m;
      if (bt.l) set("L", 0.75, rel("L", bt.out, bt.up + pulse, bt.fwd));
      if (bt.r) set("R", 0.75, rel("R", bt.out, bt.up + pulse, bt.fwd));
    }
  }
}

const v1 = new V();

/** One layer of the mixer: crossfades between clips, remembers what is playing. */
class Channel {
  private key = "";
  private action: THREE.AnimationAction | null = null;
  constructor(private mixer: THREE.AnimationMixer, readonly name: string) {}
  play(clip: THREE.AnimationClip, o: { from: number; loop: boolean; fade: number; timeScale: number; pingpong?: boolean }) {
    const key = `${clip.name}|${o.from}|${o.loop}|${!!o.pingpong}`;
    if (key === this.key && this.action) { this.action.setEffectiveTimeScale(o.timeScale); return; }
    const prev = this.action;
    const next = this.mixer.clipAction(clip);
    next.reset();
    next.time = o.from;
    next.setLoop(o.pingpong ? THREE.LoopPingPong : o.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    next.clampWhenFinished = true;
    next.setEffectiveTimeScale(o.timeScale);
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next && o.fade > 0) prev.crossFadeTo(next, o.fade, false);
    else if (prev && prev !== next) prev.stop();
    this.key = key;
    this.action = next;
  }
}

