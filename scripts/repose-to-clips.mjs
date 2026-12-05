// Re-poses a rigged Tripo export (A-pose, its own bone rolls) onto the T-pose frames of public/assets/characters/clips.glb,
// so the runtime clip retargeting (src/lib/teacher/glbClips.ts, a local-delta retarget) works on a new character unchanged.
//
//   node scripts/repose-to-clips.mjs <in.glb> <out.glb> [clips=public/assets/characters/clips.glb]
//
// What it does (arms only; torso, head and legs keep the character's own rest pose, as the retarget expects small differences there):
//  1. Shoulder, Arm, ForeArm and Hand of both sides: the bone's world FRAME (including roll) becomes the clips' frame, and the
//     GEOMETRY follows by the shortest swing from the character's bone direction to the clips' bone direction (A-pose -> T-pose).
//     Bone lengths stay the character's own. Finger joints move rigidly with the hand.
//  2. The mesh is re-skinned with the same bone motions (linear blend skinning, the weights are untouched), normals blended the same way.
//  3. The file is written in the layout of the shipped characters: "" > node_0 (-90 deg about Y) > Armature (identity) > mesh, Hips.
//     Inverse bind matrices are rebuilt for the new rest pose.
//  4. It re-reads what it wrote and checks: bind pose reproduces the baked vertices, skin weights sum to 1, the arm frames equal the clips'.
// Needs @gltf-transform/{core,extensions} and three (all already devDependencies / dependencies).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import * as THREE from "three";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [inFile, outFile, clipsArg] = process.argv.slice(2);
if (!inFile || !outFile) { console.error("usage: node scripts/repose-to-clips.mjs <in.glb> <out.glb> [clips.glb]"); process.exit(2); }
const clipsFile = path.resolve(ROOT, clipsArg || "public/assets/characters/clips.glb");

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const M = (arr) => new THREE.Matrix4().fromArray(arr);
const byName = (doc) => new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));
const ARM = ["Shoulder", "Arm", "ForeArm", "Hand"];
const SIDES = ["Left", "Right"];
const bn = (n) => "mixamorig:" + n;
const yAxis = (q) => new THREE.Vector3(0, 1, 0).applyQuaternion(q);
const worldQuat = (m) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(m));
const worldPos = (m) => new THREE.Vector3().setFromMatrixPosition(m);

const clipsDoc = await io.read(clipsFile);
const clipsNodes = byName(clipsDoc);
const doc = await io.read(inFile);
const nodes = byName(doc);
const root = doc.getRoot();
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const jointIndex = new Map(joints.map((j, i) => [j, i]));
const prim = root.listMeshes()[0].listPrimitives()[0];
const POS = prim.getAttribute("POSITION"), NOR = prim.getAttribute("NORMAL"), JNT = prim.getAttribute("JOINTS_0"), WGT = prim.getAttribute("WEIGHTS_0");
const count = POS.getCount();

// ---- the character's current rest pose
const ibmArr = skin.getInverseBindMatrices().getArray();
const IBM = joints.map((_, i) => new THREE.Matrix4().fromArray(ibmArr, i * 16));
const Wn = joints.map((j) => M(j.getWorldMatrix()));
const Pn = Wn.map(worldPos), Qn = Wn.map(worldQuat);
const Bn = joints.map((_, i) => new THREE.Matrix4().multiplyMatrices(Wn[i], IBM[i])); // mesh space -> world, at bind

// ---- which joints belong to which arm; swing + target frame
const armOf = new Map(); // joint -> { hand: joint, frame: Quaternion|null }
const G = joints.map(() => new THREE.Quaternion());
const Qt = Qn.map((q) => q.clone());
const jointName = (i) => joints[i].getName();
for (const side of SIDES) {
  const hand = nodes.get(bn(side + "Hand"));
  const handG = new THREE.Quaternion();
  for (const part of ARM) {
    const j = nodes.get(bn(side + part)), c = clipsNodes.get(bn(side + part));
    if (!j || !c) throw new Error(`missing ${side}${part}`);
    const i = jointIndex.get(j);
    const target = worldQuat(M(c.getWorldMatrix()));
    G[i].setFromUnitVectors(yAxis(Qn[i]), yAxis(target));
    Qt[i].copy(target);
    if (j === hand) handG.copy(G[i]);
    armOf.set(j, true);
  }
  // fingers (every descendant of the hand): rigid with the hand
  const walk = (n) => { for (const k of n.listChildren()) { const i = jointIndex.get(k); if (i === undefined) continue; G[i].copy(handG); Qt[i].copy(handG).multiply(Qn[i]); armOf.set(k, true); walk(k); } };
  walk(hand);
}

// ---- target positions, parents first (joints are listed parents-before-children in these files; checked)
const Pt = Pn.map((p) => p.clone());
for (let i = 0; i < joints.length; i++) {
  const parent = joints[i].getParentNode(), pi = parent ? jointIndex.get(parent) : undefined;
  if (pi === undefined) continue;
  if (pi > i) throw new Error("joint order: child before parent");
  Pt[i].copy(Pt[pi]).add(Pn[i].clone().sub(Pn[pi]).applyQuaternion(G[pi]));
}
const Wt = joints.map((_, i) => new THREE.Matrix4().compose(Pt[i], Qt[i], new THREE.Vector3(1, 1, 1)));

// ---- re-skin: bind-pose world position and normal, then move with the bone motions
const vw = new THREE.Vector3(), nw = new THREE.Vector3(), tmp = new THREE.Vector3(), tn = new THREE.Vector3();
const P = new Float32Array(count * 3), N = new Float32Array(count * 3);
const pos = [0, 0, 0], nor = [0, 0, 0], jj = [0, 0, 0, 0], ww = [0, 0, 0, 0];
const baked = new Array(count);
let wsumWorst = 0;
for (let v = 0; v < count; v++) {
  POS.getElement(v, pos); NOR.getElement(v, nor); JNT.getElement(v, jj); WGT.getElement(v, ww);
  const sum = ww[0] + ww[1] + ww[2] + ww[3]; wsumWorst = Math.max(wsumWorst, Math.abs(sum - 1));
  const v0 = new THREE.Vector3(...pos), n0 = new THREE.Vector3(...nor);
  // bind-pose world position/normal of this vertex
  const rest = new THREE.Vector3(), restN = new THREE.Vector3();
  for (let k = 0; k < 4; k++) { if (!ww[k]) continue; const b = Bn[jj[k]]; rest.addScaledVector(tmp.copy(v0).applyMatrix4(b), ww[k]); restN.addScaledVector(tn.copy(n0).transformDirection(b), ww[k]); }
  rest.divideScalar(sum); restN.divideScalar(sum).normalize();
  vw.set(0, 0, 0); nw.set(0, 0, 0);
  for (let k = 0; k < 4; k++) {
    if (!ww[k]) continue; const j = jj[k];
    vw.addScaledVector(tmp.copy(rest).sub(Pn[j]).applyQuaternion(G[j]).add(Pt[j]), ww[k]);
    nw.addScaledVector(tn.copy(restN).applyQuaternion(G[j]), ww[k]);
  }
  vw.divideScalar(sum); nw.normalize();
  baked[v] = vw.clone();
  P[v * 3] = vw.x; P[v * 3 + 1] = vw.y; P[v * 3 + 2] = vw.z; N[v * 3] = nw.x; N[v * 3 + 1] = nw.y; N[v * 3 + 2] = nw.z;
}

// ---- rebuild the node layout of the shipped characters: "" > node_0 > Armature > mesh, Hips
const hips = nodes.get(bn("Hips"));
const armature = hips.getParentNode(); // Armature (rotated -90 deg about X in the Tripo export)
const node0 = [...nodes.values()].find((n) => n.getName() === "node_0");
if (!node0) throw new Error("no node_0 in the source (expected '' > node_0 > RootNode > Armature)");
const meshNode = [...nodes.values()].find((n) => n.getMesh());
const rootNode = armature.getParentNode();
if (rootNode && rootNode !== node0) { rootNode.removeChild(armature); rootNode.removeChild(meshNode); node0.addChild(armature); }
else if (meshNode.getParentNode() !== armature) meshNode.getParentNode()?.removeChild(meshNode);
armature.addChild(meshNode);
armature.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
meshNode.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
const node0World = M(node0.getWorldMatrix()); // armature is identity under node_0, so this is also the Armature world
const node0Inv = node0World.clone().invert();
// local transforms from the target world frames
const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
joints.forEach((j, i) => {
  const parent = j.getParentNode(), pi = parent ? jointIndex.get(parent) : undefined;
  const parentW = pi === undefined ? node0World : Wt[pi];
  new THREE.Matrix4().multiplyMatrices(parentW.clone().invert(), Wt[i]).decompose(t, q, s);
  j.setTranslation(t.toArray()).setRotation(q.toArray()).setScale([1, 1, 1]);
});
// vertices in mesh (= Armature) space, inverse bind matrices for the new rest pose
for (let v = 0; v < count; v++) {
  tmp.copy(baked[v]).applyMatrix4(node0Inv); P[v * 3] = tmp.x; P[v * 3 + 1] = tmp.y; P[v * 3 + 2] = tmp.z;
  tn.set(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]).transformDirection(node0Inv); N[v * 3] = tn.x; N[v * 3 + 1] = tn.y; N[v * 3 + 2] = tn.z;
}
POS.setArray(P); NOR.setArray(N);
const newIbm = new Float32Array(joints.length * 16);
joints.forEach((_, i) => new THREE.Matrix4().multiplyMatrices(Wt[i].clone().invert(), node0World).toArray(newIbm, i * 16));
skin.getInverseBindMatrices().setArray(newIbm);
// extras that belonged to the old mesh layout are not carried over; the face pass writes new ones
await io.write(outFile, doc);

// ---- verify what was written
const re = await io.read(outFile);
const rn = byName(re), rskin = re.getRoot().listSkins()[0], rj = rskin.listJoints();
const rprim = re.getRoot().listMeshes()[0].listPrimitives()[0];
const rib = rskin.getInverseBindMatrices().getArray();
const rPOS = rprim.getAttribute("POSITION"), rJ = rprim.getAttribute("JOINTS_0"), rW = rprim.getAttribute("WEIGHTS_0");
const rm = rj.map((j, i) => new THREE.Matrix4().multiplyMatrices(M(j.getWorldMatrix()), new THREE.Matrix4().fromArray(rib, i * 16)));
const rnode0 = M(rn.get("node_0").getWorldMatrix());
let worst = 0, bb = new THREE.Box3();
for (let v = 0; v < count; v += 7) {
  rPOS.getElement(v, pos); rJ.getElement(v, jj); rW.getElement(v, ww);
  const acc = new THREE.Vector3();
  for (let k = 0; k < 4; k++) if (ww[k]) acc.addScaledVector(tmp.set(...pos).applyMatrix4(rm[jj[k]]), ww[k]);
  worst = Math.max(worst, acc.distanceTo(baked[v])); bb.expandByPoint(acc);
}
let frameWorst = 0;
for (const side of SIDES) for (const part of ARM) {
  const a = worldQuat(M(rn.get(bn(side + part)).getWorldMatrix())), b = worldQuat(M(clipsNodes.get(bn(side + part)).getWorldMatrix()));
  frameWorst = Math.max(frameWorst, a.angleTo(b));
}
const size = bb.getSize(new THREE.Vector3());
console.log(path.basename(outFile), `| ${count} vertices, ${joints.length} joints | weights sum to 1 within ${wsumWorst.toExponential(1)}`);
console.log(`bind pose reproduces the baked vertices within ${worst.toExponential(1)} m | arm frames differ from the clips by up to ${(frameWorst * 57.2958).toFixed(3)} deg`);
console.log(`bounds (world, bind pose): x ${bb.min.x.toFixed(3)}..${bb.max.x.toFixed(3)}  y ${bb.min.y.toFixed(3)}..${bb.max.y.toFixed(3)}  z ${bb.min.z.toFixed(3)}..${bb.max.z.toFixed(3)} | size ${size.x.toFixed(3)} x ${size.y.toFixed(3)} x ${size.z.toFixed(3)}`);
if (worst > 1e-4 || frameWorst > 1e-3 || wsumWorst > 1e-3) { console.error("repose: FAILED checks"); process.exit(1); }
void rnode0;
console.log("repose: ok");
