import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { SafeGLTFLoader } from "@/lib/three/safeGltfLoader";
import { buildHelmet, LOOKS, type TeacherId, type TeacherLook } from "./rig";
import { installFaceSwap, type FaceSink } from "./glbFace";
import { bone, CLIP_IDS, HIPS, isClipId, isLowerBone, measureStride, REQUIRED_BONES, retargetClips, TRIPO_CLIP_IDS, type ClipSet, type ClipId } from "./glbClips";

/**
 * Leo and Mia as rigged GLB characters (public/assets/characters, built by scripts/build-characters.mjs), behind a
 * switch (src/lib/teacher/glbFlag.ts, on by default). The procedural rig (rig.ts) is the fallback.
 *
 * Face: leo.glb and mia.glb carry painted eye and mouth states in a strip under the atlas, switched by UV offset in the material (glbFace.ts;
 * files without the strip still load). Honest limits: the states are painted on the head texture, not geometry, and the mouth is not lip sync.
 * Speech also shows as body and head emphasis.
 */

/** Same standing height as the procedural teachers (Leo 2.0 with hair, Mia 0.955 of that), a bit shorter (the procedural Leo is 2.0 with his curls) because these have bigger heads and wider shoulders. */
export const GLB_HEIGHT: Record<TeacherId, number> = { leo: 1.9, mia: 1.9 * LOOKS.mia.height };
import { CHARACTER_FILES } from "./characterFiles";
export { CHARACTER_FILES };

/** Scale of each hand bone (a look tweak: the modelled hands are small for the heads). */
export const HAND_SCALE = 0.85;

export interface ArmBones { arm: THREE.Bone; fore: THREE.Bone; hand: THREE.Bone }

export const FINGER_NAMES = ["thumb", "index", "middle", "ring", "pinky"] as const;
export type FingerName = (typeof FINGER_NAMES)[number];
/** One finger joint: its rest rotation and the hinge axes, all in the PARENT bone's frame, measured on the rest pose. */
export interface FingerJoint {
  bone: THREE.Bone;
  rest: THREE.Quaternion;
  /** Scratch: the clip's own rotation this frame, for blending our hand shape with a clip that owns the fingers. */
  clip: THREE.Quaternion;
  /** Positive angle about this axis curls the finger toward the palm. */
  flex: THREE.Vector3;
  /** Positive angle about this axis fans the finger away from the middle finger (knuckle joint only; zero for the middle finger and the thumb). */
  spread: THREE.Vector3;
}
export interface HandRig {
  /** thumb, index, middle, ring, pinky; three joints each (knuckle, middle, tip). */
  fingers: FingerJoint[][];
  /** In the hand bone's frame: the way the palm faces, and the way the middle finger points. */
  palm: THREE.Vector3;
  along: THREE.Vector3;
}

export interface GlbRig {
  look: TeacherLook;
  /** Feet at y = 0, facing +Z, scaled to GLB_HEIGHT. Same contract as TeacherRig.root. */
  root: THREE.Group;
  /** Unscaled character (the skeleton lives here). */
  model: THREE.Group;
  /** Moves the whole character up or down inside the root (the animator keeps the feet on the floor and lifts the root for jumps). */
  holderOffset(y: number): void;
  skinned: THREE.SkinnedMesh;
  /** Drives the painted face states (null for a file without the strip). Owns this rig's cloned material. */
  face: FaceSink | null;
  helmet: THREE.Object3D;
  /** Soft dark blob on the floor under the feet (contact shadow). The animator keeps it on the floor while the body jumps. */
  blob: THREE.Mesh;
  /** A pretend stool that appears under the sit clip (the clip sits on a chair-height seat). */
  stool: THREE.Mesh;
  clips: Map<ClipId, ClipSet>;
  bones: {
    hips: THREE.Bone; spine: THREE.Bone; spine1: THREE.Bone; spine2: THREE.Bone; neck: THREE.Bone; head: THREE.Bone;
    /** The arm on the character's +X side (the animator's "L"), and the one on -X ("R"). */
    left: ArmBones; right: ArmBones;
    feet: THREE.Bone[];
    /** Thigh and foot on the character's +X side ("L") and -X side ("R"), for the idle stance (feet under the hips, not crossed). */
    legs?: { L: { up: THREE.Bone; foot: THREE.Bone }; R: { up: THREE.Bone; foot: THREE.Bone } };
  };
  /** Finger bones and their hinge axes, for the +X hand (bones.left) and the -X hand (bones.right). */
  hands: { left: HandRig; right: HandRig };
  /** Scale from model units to world units. */
  scale: number;
  /** Natural in-place speeds of the locomotion clips, in WORLD units per second. */
  stride: { walk: number; run: number };
  /** True for the real GLB (tests use it to tell it from the procedural rig). */
  glb: true;
  dispose(): void;
}

const loader = new SafeGLTFLoader();
const cache = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>>();
function load(url: string) {
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((g) => ({ scene: g.scene, animations: g.animations }));
    p.catch(() => cache.delete(url)); // a failed load can be retried later
    cache.set(url, p);
  }
  return p;
}
/** Drop cached files (tests). */
export function clearGlbCache() { cache.clear(); }

const find = (root: THREE.Object3D, name: string) => {
  const o = root.getObjectByName(bone(name));
  if (!o) throw new Error(`character has no bone ${name}`);
  return o as THREE.Bone;
};
const v3 = new THREE.Vector3();

/** Lowest skinned vertex height (model space, after the current pose). 20k vertices, once per rig. */
function lowestVertex(skinned: THREE.SkinnedMesh): number {
  skinned.skeleton.update();
  const pos = skinned.geometry.getAttribute("position");
  let min = Infinity;
  for (let i = 0; i < pos.count; i++) {
    skinned.getVertexPosition(i, v3);
    min = Math.min(min, v3.applyMatrix4(skinned.matrixWorld).y);
  }
  return min;
}

const FINGER_RE = /^mixamorig(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d$/;
/** The same clips without their finger tracks (both layers). */
export function dropFingerTracks(clips: Map<ClipId, ClipSet>): Map<ClipId, ClipSet> {
  const keep = (c: THREE.AnimationClip) => new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => !FINGER_RE.test(t.name.slice(0, t.name.lastIndexOf(".")))));
  const out = new Map<ClipId, ClipSet>();
  for (const [id, c] of clips) out.set(id, { full: keep(c.full), upper: keep(c.upper), lower: keep(c.lower) });
  return out;
}

/**
 * The palm frame of one hand, read from the rest pose whatever way the hand mesh is rolled.
 * `f` = the finger line, `n` = the way the palm faces (out of the palm), `t` = toward the thumb side. The knuckle row (index to pinky) gives the
 * thumb side, and handedness (which hand it is) gives the palm side: for the anatomical LEFT hand t = n x f, so n = -(f x row); mirrored for the right.
 * Mia's T pose is palms down (n = -Y, t = +Z). Leo's mesh is rolled about 90 degrees from that (palms forward, thumbs up): the old code assumed
 * palms down, so his fingers curled about the wrong axis and his "palm" was the back of his hand.
 */
export function palmFrame(side: "Left" | "Right", f: THREE.Vector3, indexKnuckle: THREE.Vector3, pinkyKnuckle: THREE.Vector3) {
  const ff = f.clone().normalize();
  const row = pinkyKnuckle.clone().sub(indexKnuckle);
  row.addScaledVector(ff, -row.dot(ff));
  const n = new THREE.Vector3().crossVectors(ff, row).normalize().multiplyScalar(side === "Left" ? -1 : 1);
  const t = row.clone().normalize().negate();
  return { f: ff, n, t };
}

/**
 * Finger hinges for one hand, read from the rest pose. A finger bends about the axis perpendicular to the bone and to the palm normal, so the tip
 * goes toward the palm; spreading fans it about the palm normal; the thumb closes across the palm about the palm normal. The palm normal comes
 * from palmFrame (so it holds for any roll of the mesh). Axes are stored in each bone's parent frame so they hold however the hand is turned later.
 */
function buildHand(model: THREE.Object3D, root: THREE.Object3D, side: "Left" | "Right"): HandRig {
  root.updateMatrixWorld(true);
  const pos = (n: string) => find(model, n).getWorldPosition(new THREE.Vector3());
  const middle = pos(`${side}HandMiddle1`);
  const along = pos(`${side}HandMiddle3`).sub(middle).normalize();
  const { n, t } = palmFrame(side, along, pos(`${side}HandIndex1`), pos(`${side}HandPinky1`));
  const fingers = FINGER_NAMES.map((fname, fi) => {
    const F = fname[0].toUpperCase() + fname.slice(1);
    const bones = [1, 2, 3].map((j) => find(model, `${side}Hand${F}${j}`));
    const p = bones.map((b) => b.getWorldPosition(new THREE.Vector3()));
    const tipDir = p[2].clone().sub(p[1]);
    const dirs = [p[1].clone().sub(p[0]), tipDir.clone(), tipDir];
    const lateral = Math.sign(p[0].clone().sub(middle).dot(t));
    return bones.map((bn, j): FingerJoint => {
      const d = dirs[j].clone().normalize();
      let flex: THREE.Vector3;
      if (fi === 0) {
        // Thumb: closes across the palm (toward the pinky side) about the palm normal.
        flex = n.clone();
        if (new THREE.Vector3().crossVectors(flex, d).dot(t) > 0) flex.negate();
      } else {
        // Finger: a positive turn moves the tip toward the palm.
        const np = n.clone().addScaledVector(d, -n.dot(d)).normalize();
        flex = new THREE.Vector3().crossVectors(d, np).normalize();
      }
      const spread = new THREE.Vector3();
      if (j === 0 && fi !== 0 && lateral !== 0) {
        spread.copy(n);
        if (new THREE.Vector3().crossVectors(spread, d).dot(t) * lateral < 0) spread.negate();
      }
      const inv = (bn.parent as THREE.Object3D).getWorldQuaternion(new THREE.Quaternion()).invert();
      return { bone: bn, rest: bn.quaternion.clone(), clip: new THREE.Quaternion(), flex: flex.applyQuaternion(inv), spread: spread.applyQuaternion(inv) };
    });
  });
  const hand = find(model, `${side}Hand`);
  const hq = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
  return { fingers, palm: n.clone().applyQuaternion(hq), along: along.applyQuaternion(hq) };
}

/** Build a rig from parsed files (no network): used by loadGlbRig and by the tests. */
export function assembleGlbRig(id: TeacherId, charScene: THREE.Group, clipsScene: THREE.Group, clipList: THREE.AnimationClip[], charClips: THREE.AnimationClip[] = []): GlbRig {
  const look = LOOKS[id];
  const model = cloneSkinned(charScene) as THREE.Group;
  let skinned: THREE.SkinnedMesh | null = null;
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = o as THREE.SkinnedMesh; });
  if (!skinned) throw new Error("character has no skinned mesh");
  const sk = skinned as THREE.SkinnedMesh;
  const face = installFaceSwap(sk);
  for (const b of REQUIRED_BONES) if (!model.getObjectByName(b)) throw new Error(`character has no bone ${b}`);

  const holder = new THREE.Group();
  holder.add(model);
  const root = new THREE.Group();
  root.name = `teacher_${id}`;
  root.add(holder);
  root.updateMatrixWorld(true);

  const retargeted = retargetClips(clipsScene, clipList, model);
  const { resolvedTracks, totalTracks } = retargeted;
  // The clips' finger tracks are not used: they were authored on another rest pose and roll every finger base about 110 degrees on these
  // meshes (a clenched, twisted hand in every clip). Fingers are posed by the animator from the character's own rest pose instead.
  const clips = dropFingerTracks(retargeted.clips);
  for (const c of CLIP_IDS) if (!clips.has(c)) throw new Error(`clips.glb has no clip ${c}`);
  // Clips baked into the character file (scripts/bake-motions.mjs): on this character's own rest pose, so no retarget and the finger tracks stay.
  const splitName = (t: THREE.KeyframeTrack) => t.name.slice(0, t.name.lastIndexOf("."));
  for (const c of charClips) {
    if (!isClipId(c.name) || !(TRIPO_CLIP_IDS as readonly string[]).includes(c.name)) continue; // only the known ids are ever played
    const mk = (suffix: string, keep: (n: string) => boolean) => new THREE.AnimationClip(`${c.name}${suffix}`, c.duration, c.tracks.filter((t) => keep(splitName(t))));
    clips.set(c.name, { full: c, upper: mk(":upper", (n) => !isLowerBone(n)), lower: mk(":lower", (n) => isLowerBone(n)) });
  }
  // The baked Tripo clips are required: a character file from before them (an hour-cached old leo.glb with new code) must fail here so the procedural rig takes over, never freeze the frame loop (review, 6 Dec 2026).
  for (const c of TRIPO_CLIP_IDS) if (!clips.has(c)) throw new Error(`teacher ${id}: no baked clip ${c}`);
  if (resolvedTracks < totalTracks * 0.8) throw new Error("clips do not match this skeleton");

  // Scale to the teacher height. T-pose bounds of the skinned mesh (hair included).
  sk.frustumCulled = false; // a swimming or jumping body leaves the bind-pose bounds
  sk.castShadow = true;
  const box = new THREE.Box3().setFromObject(sk);
  const k = GLB_HEIGHT[id] / (box.max.y || 1);
  holder.scale.setScalar(k);

  // Stride speeds are measured in model units before scaling; the unscaled model is the holder's child so world == model * k.
  const unscaled = holder.scale.x;
  holder.scale.setScalar(1);
  const stride = {
    walk: measureStride(model, clips.get("walk")!.full) * k,
    run: measureStride(model, clips.get("run")!.full) * k,
  };
  // Stand on the floor in the idle pose: lowest vertex at y = 0.
  const mixer = new THREE.AnimationMixer(model);
  const idle = mixer.clipAction(clips.get("idle")!.full);
  idle.play();
  mixer.setTime(0);
  root.updateMatrixWorld(true);
  model.position.y -= lowestVertex(sk);
  mixer.stopAllAction();
  mixer.uncacheRoot(model); // restores the bones' rest values. Never call skeleton.pose(): quantization changed the inverse bind matrices, so it would rebuild a different rest pose.
  holder.scale.setScalar(unscaled);
  root.updateMatrixWorld(true);

  // Which arm is on +X (the animator's "L" side: yaw toward +X is the character's left).
  const lA = find(model, "LeftArm"), rA = find(model, "RightArm");
  const lx = lA.getWorldPosition(new THREE.Vector3()).x, rx = rA.getWorldPosition(new THREE.Vector3()).x;
  const arms = (side: "Left" | "Right"): ArmBones => ({ arm: find(model, `${side}Arm`), fore: find(model, `${side}ForeArm`), hand: find(model, `${side}Hand`) });
  const plusX = lx >= rx ? arms("Left") : arms("Right"), minusX = lx >= rx ? arms("Right") : arms("Left");

  // Stylised hands read small next to these big heads: a mild 1.12x on the hand bones (fingers follow; wrists and joints stay put).
  for (const a of [plusX, minusX]) a.hand.scale.multiplyScalar(HAND_SCALE);
  root.updateMatrixWorld(true);
  const hands = { left: buildHand(model, root, plusX.hand === find(model, "LeftHand") ? "Left" : "Right"), right: buildHand(model, root, plusX.hand === find(model, "LeftHand") ? "Right" : "Left") };

  // Helmet on the head bone: the procedural bubble, scaled to this head (model units).
  const hm = buildHelmet();
  const head = find(model, "Head");
  hm.group.position.set(0, 0.092, 0.012);
  hm.group.scale.setScalar(0.62);
  head.add(hm.group);

  const stoolMat = new THREE.MeshStandardMaterial({ color: "#b9925f", roughness: 0.9 });
  const stoolGeo = new THREE.CylinderGeometry(0.2, 0.17, 1, 24);
  const stool = new THREE.Mesh(stoolGeo, stoolMat);
  stool.castShadow = true;
  stool.visible = false;
  root.add(stool);

  // Contact shadow: a soft radial blob (generated here, no file) so the shoes sit on the floor instead of floating on the rug.
  const N = 64, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot((x + 0.5) / N * 2 - 1, (y + 0.5) / N * 2 - 1);
    const a = Math.max(0, 1 - r); const i = (y * N + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 0; data[i + 3] = Math.round(255 * a * a * (3 - 2 * a));
  }
  const blobTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  blobTex.colorSpace = THREE.NoColorSpace; blobTex.magFilter = blobTex.minFilter = THREE.LinearFilter; blobTex.needsUpdate = true;
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const blobGeo = new THREE.PlaneGeometry(0.85, 0.6);
  const blob = new THREE.Mesh(blobGeo, blobMat);
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(0, 0.012, 0.02);
  blob.renderOrder = 1;
  root.add(blob);

  const disposables: { dispose(): void }[] = [hm, stoolMat, stoolGeo, blobTex, blobMat, blobGeo, ...(face ? [face] : [])];
  return {
    look, root, model, holderOffset: (y: number) => { holder.position.y = y; }, skinned: sk, face, helmet: hm.group, blob, stool, clips,
    bones: {
      hips: find(model, "Hips"), spine: find(model, "Spine"), spine1: find(model, "Spine1"), spine2: find(model, "Spine2"),
      neck: find(model, "Neck"), head, left: plusX, right: minusX,
      legs: (() => {
        const side = (n: "Left" | "Right") => ({ up: model.getObjectByName(bone(`${n}UpLeg`)), foot: model.getObjectByName(bone(`${n}Foot`)) });
        const l = side("Left"), r = side("Right");
        if (!(l.up instanceof THREE.Bone && l.foot instanceof THREE.Bone && r.up instanceof THREE.Bone && r.foot instanceof THREE.Bone)) return undefined;
        const lPlus = plusX.arm === lA;
        const L = { up: l.up, foot: l.foot }, R = { up: r.up, foot: r.foot };
        return lPlus ? { L, R } : { L: R, R: L };
      })(),
      feet: ["LeftFoot", "LeftToeBase", "LeftToe_End", "RightFoot", "RightToeBase", "RightToe_End"].map((n) => model.getObjectByName(bone(n))).filter((o): o is THREE.Bone => !!o),
    },
    hands, scale: k, stride, glb: true,
    // Geometry, material and texture are shared by the cached file (a second rig reuses them), so only our own pieces are freed.
    dispose: () => { disposables.forEach((d) => d.dispose()); sk.skeleton.dispose(); }, // each clone has its own skeleton (and bone texture); geometry and the texture are shared
  };
}

/** Fetch and assemble. Rejects on any problem (network, bad file, missing bone): the caller falls back to the procedural rig. */
export async function loadGlbRig(id: TeacherId): Promise<GlbRig> {
  const [c, k] = await Promise.all([load(CHARACTER_FILES[id]), load(CHARACTER_FILES.clips)]);
  return assembleGlbRig(id, c.scene, k.scene, k.animations, c.animations);
}

export { HIPS };
