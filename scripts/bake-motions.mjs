// Bakes Tripo "describe a motion" clips into a shipped character file (leo.glb / mia.glb) as animations named t_*.
//
//   node scripts/bake-motions.mjs <tripo-export-with-animations.glb> <character.glb> [out.glb=character.glb]
//
// Why a retarget at all: the shipped characters are re-posed (scripts/repose-to-clips.mjs: arms moved from the Tripo A-pose to the
// T-pose frames of clips.glb), so the Tripo export's local rotations cannot be copied onto them. This script retargets by BONE DIRECTION:
// for every bone the animated world direction toward its child is taken from the export and the character's own bone is swung onto it,
// with the export's twist about that axis kept. Same character, same bone lengths, so the hands end up where Tripo's hands are.
// Torso, head and legs have identical rests in both files, so for them this reduces to a plain copy.
//
// Output: the animations are written into the character file (rotation tracks for every bone that moves, translation for the hips only,
// keys reduced, rotations stored as normalised int16). The character file must stay under CAPS.character (checked, exit 1 if not).
// Checks, printed per clip: the largest distance between the export's and the character's hand, elbow and head after retargeting.
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import * as THREE from "three";
import fs from "node:fs";
import path from "node:path";
import { CAPS, MOTIONS } from "./characters-config.mjs";

const [srcFile, charFile, outArg] = process.argv.slice(2);
if (!srcFile || !charFile) { console.error("usage: node scripts/bake-motions.mjs <tripo-export.glb> <character.glb> [out.glb]"); process.exit(2); }
const outFile = outArg || charFile;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const ROT_TOL = 0.0015; // radians
const POS_TOL = 0.0004;
const REST_TOL = 0.002;
const MAX_ERR = (2 * Math.PI) / 180; // radians: forearm / upper arm / neck direction difference between the export and the retargeted character
let failed = false;
const fail = (m) => { failed = true; console.error("FAIL: " + m); };

const Q = THREE.Quaternion, V = THREE.Vector3;
/** All nodes of a file with rest transforms, parent links and a parent-first order. */
function skeleton(doc) {
  const nodes = doc.getRoot().listNodes();
  const info = new Map();
  for (const n of nodes) info.set(n, { name: n.getName(), parent: n.getParentNode(), p: new V(...n.getTranslation()), q: new Q(...n.getRotation()) });
  const depth = (n) => { let d = 0; for (let x = info.get(n).parent; x; x = info.get(x).parent) d++; return d; };
  const order = [...nodes].sort((a, b) => depth(a) - depth(b));
  const byName = new Map(nodes.map((n) => [n.getName(), n]));
  return { info, order, byName };
}
/** World rotation/position of every node for the given local rotations (Map node -> Quaternion) and hips translation. */
function fk(sk, rot, hipsPos) {
  const W = new Map();
  for (const n of sk.order) {
    const i = sk.info.get(n), par = i.parent ? W.get(i.parent) : null;
    const q = rot?.get(n) ?? i.q;
    const p = n.getName() === "mixamorig:Hips" && hipsPos ? hipsPos : i.p;
    const wq = par ? par.q.clone().multiply(q) : q.clone();
    const wp = par ? p.clone().applyQuaternion(par.q).add(par.p) : p.clone();
    W.set(n, { q: wq, p: wp });
  }
  return W;
}

const src = await io.read(srcFile);
const chr = await io.read(charFile);
const S = skeleton(src), D = skeleton(chr);
const isBone = (name) => name.startsWith("mixamorig:");
const dBones = D.order.filter((n) => isBone(n.getName()));
for (const n of dBones) if (!S.byName.has(n.getName())) fail(`export has no bone ${n.getName()}`);
const srcN = (dn) => S.byName.get(dn.getName());
/** The bone whose position defines each bone's direction: the first child bone (the hand uses the middle finger base, the head its top). */
const childOf = (dn) => {
  const kids = dn.listChildren().filter((c) => isBone(c.getName()));
  if (!kids.length) return null;
  const mid = kids.find((c) => /Middle1$/.test(c.getName()));
  return mid ?? kids[0];
};
const restS = fk(S, null, null), restD = fk(D, null, null);

// ---- the motions
const anims = new Map(src.getRoot().listAnimations().map((a) => [a.getName(), a]));
const outDoc = chr;
const buf = outDoc.getRoot().listBuffers()[0];
// ONLY=t_wave[,t_x]: re-bake just those motions into a character that already carries the others (their old versions are replaced).
// With ONLY set and a source export holding exactly one clip, that clip is the source (Tripo names a fresh custom motion unpredictably).
const only = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;
for (const old of outDoc.getRoot().listAnimations()) if (!only || only.has(old.getName())) old.dispose();

const swing = (a, b) => new Q().setFromUnitVectors(a, b);
const dirOf = (W, a, b) => W.get(b).p.clone().sub(W.get(a).p).normalize();
let totalKeys = 0;
for (const [id, cfg] of Object.entries(MOTIONS)) {
  if (only && !only.has(id)) continue;
  // Picture shoots (landing sprites): SRC=<clip name prefix> [START= END=] with ONLY=<one id> bakes another Tripo clip under that id into a scratch file. Never ship that file.
  if (only && only.size === 1 && process.env.SRC) Object.assign(cfg, { src: process.env.SRC, exact: false, start: Number(process.env.START ?? 0.1), end: Number(process.env.END ?? 4.9) });
  // A per-tutor choice (MOTIONS.<id>.per.<leo|mia>), picked by the character file's name.
  const who = path.basename(charFile).toLowerCase().startsWith("mia") ? "mia" : path.basename(charFile).toLowerCase().startsWith("leo") ? "leo" : null;
  if (cfg.per && who && cfg.per[who] && !process.env.SRC) Object.assign(cfg, cfg.per[who]);
  const key = only && anims.size === 1 ? [...anims.keys()][0] : [...anims.keys()].find((k) => (cfg.exact ? k === cfg.src : k.toLowerCase().startsWith(cfg.src.toLowerCase())));
  if (!key) { console.warn(`skip ${id}: no source clip starting with "${cfg.src}" (have: ${[...anims.keys()].join(" | ")})`); continue; }
  const anim = anims.get(key);
  // Sample every channel on the shared time base of the first rotation channel.
  const chans = anim.listChannels();
  const rotCh = new Map(), posCh = new Map();
  for (const ch of chans) {
    const nm = ch.getTargetNode().getName();
    if (ch.getTargetPath() === "rotation") rotCh.set(nm, ch.getSampler());
    else if (ch.getTargetPath() === "translation" && nm === "mixamorig:Hips") posCh.set(nm, ch.getSampler());
  }
  const T0 = rotCh.get("mixamorig:Hips").getInput().getArray();
  const ids = []; for (let i = 0; i < T0.length; i++) if (T0[i] >= cfg.start - 1e-4 && T0[i] <= cfg.end + 1e-4) ids.push(i);
  const times = Float32Array.from(ids, (i) => T0[i] - T0[ids[0]]);
  const N = ids.length;
  const localD = new Map(dBones.map((n) => [n, new Float32Array(N * 4)]));
  const hipsD = new Float32Array(N * 3);
  const hipsS = posCh.get("mixamorig:Hips");
  const rotAt = (nm, k) => { const s = rotCh.get(nm); if (!s) return null; const a = s.getOutput().getArray(); return new Q(a[ids[k] * 4], a[ids[k] * 4 + 1], a[ids[k] * 4 + 2], a[ids[k] * 4 + 3]).normalize(); };
  let err = { hand: 0, elbow: 0, head: 0 };
  const hipsRestS = S.info.get(S.byName.get("mixamorig:Hips")).p, hipsRestD = D.info.get(D.byName.get("mixamorig:Hips")).p;
  const hipsNode = D.byName.get("mixamorig:Hips");
  const hipsParentQ = restD.get(D.info.get(hipsNode).parent).q;
  for (let k = 0; k < N; k++) {
    const rotS = new Map();
    for (const n of S.order) { const q = isBone(n.getName()) ? rotAt(n.getName(), k) : null; if (q) rotS.set(n, q); }
    let hp = null;
    if (hipsS) { const a = hipsS.getOutput().getArray(); hp = new V(a[ids[k] * 3], a[ids[k] * 3 + 1], a[ids[k] * 3 + 2]); }
    const WS = fk(S, rotS, hp);
    const dWorld = new Map(); // character bone -> animated world rotation
    const localQ = new Map();
    for (const dn of dBones) {
      const nm = dn.getName(), sn = srcN(dn);
      const Fs = restS.get(sn).q, Fd = restD.get(dn).q;
      const ds = WS.get(sn).q.clone().multiply(Fs.clone().invert()); // world delta of the export's bone from its rest
      let wd;
      const kid = childOf(dn);
      const skid = kid ? S.byName.get(kid.getName()) : null;
      if (nm === "mixamorig:Hips" || !kid || !skid) {
        wd = ds.clone().multiply(Fd); // identical rests (hips, spine, legs) or a leaf: a plain copy of the world delta
        if (!kid && nm !== "mixamorig:Hips") { // leaf bones (tips): keep the rest pose relative to the parent
          const par = D.info.get(dn).parent, pw = dWorld.get(par) ?? { q: restD.get(par).q };
          wd = pw.q.clone().multiply(D.info.get(dn).q);
        }
      } else {
        const vs0 = dirOf(restS, sn, skid), vd0 = dirOf(restD, dn, kid);
        const vnow = vs0.clone().applyQuaternion(ds);
        const tw = ds.clone().multiply(swing(vs0, vnow).invert()); // twist about vnow
        wd = tw.multiply(swing(vd0, vnow)).multiply(Fd);
        // Hands: copy the export's hand FRAME (finger line and palm facing), not its twist. Two rigs can hold the same hand rolled
        // differently on its bone (the 7 Dec full-detail Leo: palm a quarter turn off), and a copied twist would turn the palm out.
        const side = /^mixamorig:(Left|Right)Hand$/.exec(nm)?.[1];
        const kn = (sk, f) => sk.byName.get(`mixamorig:${side}Hand${f}1`);
        if (side && kn(S, "Index") && kn(S, "Pinky") && kn(S, "Middle") && kn(D, "Index") && kn(D, "Pinky") && kn(D, "Middle")) {
          const frame = (W, sk, hand) => {
            const x = W.get(kn(sk, "Middle")).p.clone().sub(W.get(hand).p).normalize();
            const z = W.get(kn(sk, "Index")).p.clone().sub(W.get(kn(sk, "Pinky")).p).cross(x).normalize();
            const y = z.clone().cross(x).normalize();
            return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
          };
          wd = frame(WS, S, sn).multiply(frame(restD, D, dn).invert()).multiply(Fd);
        }
      }
      dWorld.set(dn, { q: wd });
      const par = D.info.get(dn).parent;
      const pq = dWorld.get(par)?.q ?? restD.get(par).q;
      localQ.set(dn, pq.clone().invert().multiply(wd).normalize());
    }
    for (const dn of dBones) { const q = localQ.get(dn); localD.get(dn).set([q.x, q.y, q.z, q.w], k * 4); }
    // hips: world displacement of the export, in the character's hips parent frame
    const dp = hp ? hp.clone().sub(hipsRestS) : new V();
    const loc = hipsRestD.clone().add(dp.applyQuaternion(hipsParentQ.clone().invert()));
    hipsD.set([loc.x, loc.y, loc.z], k * 3);
    // check: character FK against the export's FK
    const rotD = new Map(dBones.map((n) => [n, localQ.get(n)]));
    const WD = fk(D, rotD, loc);
    // Compared as bone DIRECTIONS (upper arm, forearm, neck to head), in degrees: the retarget copies directions, and a character built
    // differently from the export's rig (the 7 Dec full-detail models: up to 5 cm apart at rest) must still point every limb the same way.
    for (const [label, from, to] of [["hand", "LeftForeArm", "LeftHand"], ["hand", "RightForeArm", "RightHand"], ["elbow", "LeftArm", "LeftForeArm"], ["elbow", "RightArm", "RightForeArm"], ["head", "Neck", "Head"]]) {
      const dirW = (W, sk, x, y) => W.get(sk.byName.get("mixamorig:" + y)).p.clone().sub(W.get(sk.byName.get("mixamorig:" + x)).p).normalize();
      err[label] = Math.max(err[label], dirW(WS, S, from, to).angleTo(dirW(WD, D, from, to)));
    }
  }
  // ---- write the animation
  const o = outDoc.createAnimation(id);
  let kept = 0;
  const addTrack = (node, path, tms, vals, size, tol, restVal) => {
    for (let i = 1; size === 4 && i < tms.length; i++) { // neighbouring keys on the same side of the hypersphere
      const a = vals.subarray((i - 1) * 4, i * 4), b = vals.subarray(i * 4, i * 4 + 4);
      if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) for (let c = 0; c < 4; c++) b[c] = -b[c];
    }
    if (size === 4) {
      let far = 0;
      for (let i = 0; i < tms.length; i++) {
        const d = Math.abs(vals[i * 4] * restVal[0] + vals[i * 4 + 1] * restVal[1] + vals[i * 4 + 2] * restVal[2] + vals[i * 4 + 3] * restVal[3]);
        far = Math.max(far, 2 * Math.acos(Math.min(1, d)));
      }
      if (far < REST_TOL) return; // never leaves the rest pose
    }
    const [T, Vv] = reduceKeys(tms, vals, size, tol);
    const tin = outDoc.createAccessor().setType("SCALAR").setArray(T).setBuffer(buf);
    let arr = Vv, norm = false;
    if (size === 4) {
      arr = new Int16Array(Vv.length); norm = true;
      for (let i = 0; i < T.length; i++) { const q = Vv.subarray(i * 4, i * 4 + 4), n = Math.hypot(...q); for (let c = 0; c < 4; c++) arr[i * 4 + c] = Math.round((q[c] / n) * 32767); }
    }
    const tout = outDoc.createAccessor().setType(size === 4 ? "VEC4" : "VEC3").setArray(arr).setNormalized(norm).setBuffer(buf);
    const smp = outDoc.createAnimationSampler().setInput(tin).setOutput(tout).setInterpolation("LINEAR");
    o.addSampler(smp).addChannel(outDoc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(smp));
    kept++; totalKeys += T.length;
  };
  for (const dn of dBones) addTrack(dn, "rotation", times, localD.get(dn), 4, ROT_TOL, D.info.get(dn).q.toArray());
  addTrack(hipsNode, "translation", times, hipsD, 3, POS_TOL, null);
  const bad = Object.entries(err).filter(([, v]) => v > MAX_ERR);
  console.log(`${id.padEnd(10)} <- "${key}" ${cfg.start}-${cfg.end}s | ${N} frames -> ${kept} tracks | max direction error forearm ${(err.hand * 180 / Math.PI).toFixed(2)} deg, upper arm ${(err.elbow * 180 / Math.PI).toFixed(2)} deg, neck ${(err.head * 180 / Math.PI).toFixed(2)} deg`);
  if (bad.length) fail(`${id}: retarget direction error over 2 deg for ${bad.map(([k, v]) => `${k} ${((v * 180) / Math.PI).toFixed(2)}`).join(", ")}`);
}

fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
await io.write(outFile, outDoc);
const size = fs.statSync(outFile).size;
console.log(`${path.basename(outFile)} ${(size / 1024).toFixed(0)} KB (cap ${(CAPS.character / 1024).toFixed(0)} KB), ${totalKeys} keys`);
if (size > CAPS.character) fail(`${outFile} is over the character cap`);
process.exit(failed ? 1 : 0);

/** Ramer-Douglas-Peucker over time (same rule as scripts/build-characters.mjs). */
function reduceKeys(times, vals, size, tol) {
  const n = times.length, keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const get = (i) => Array.from(vals.subarray(i * size, i * size + size));
  const slerp = (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], bb = b;
    if (d < 0) { d = -d; bb = b.map((v) => -v); }
    if (d > 0.9995) { const r = a.map((v, i) => v + (bb[i] - v) * t); const m = Math.hypot(...r); return r.map((v) => v / m); }
    const th = Math.acos(d), s = Math.sin(th), w1 = Math.sin((1 - t) * th) / s, w2 = Math.sin(t * th) / s;
    return a.map((v, i) => v * w1 + bb[i] * w2);
  };
  const ang = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
  const rec = (i, j) => {
    if (j - i < 2) return;
    let worst = 0, wk = -1;
    const a = get(i), b = get(j);
    for (let k = i + 1; k < j; k++) {
      const t = (times[k] - times[i]) / (times[j] - times[i] || 1);
      const q = get(k);
      const e = size === 4 ? ang(slerp(a, b, t), q) : Math.hypot(...q.map((v, c) => v - (a[c] + (b[c] - a[c]) * t)));
      if (e > worst) { worst = e; wk = k; }
    }
    if (worst > tol) { keep[wk] = 1; rec(i, wk); rec(wk, j); }
  };
  rec(0, n - 1);
  const idx = [...keep.keys()].filter((i) => keep[i]);
  const T = new Float32Array(idx.length), Vv = new Float32Array(idx.length * size);
  idx.forEach((i, o) => { T[o] = times[i]; Vv.set(vals.subarray(i * size, i * size + size), o * size); });
  return [T, Vv];
}
