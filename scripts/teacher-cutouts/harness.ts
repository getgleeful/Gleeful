/**
 * Dev-only render harness for the landing cut-outs (Leo and Mia leaning on a plan card and waving). Not shipped: scripts/teacher-cutouts/render.mjs
 * bundles it with Vite, opens it in headless Chrome and saves transparent PNGs, then sharp makes the WebP files in public/assets/landing/.
 * It uses OUR rigs and animator (the shipped GLBs, the idle clip frozen as with reduced motion), plus two-bone IK for the pose.
 */
import * as THREE from "three";
import { loadGlbRig } from "@/lib/teacher/glbRig";
import { GlbTeacherAnimator, HAND_POSES, solveArm } from "@/lib/teacher/glbAnimator";

type Who = "leo" | "mia";
declare global { interface Window { __done?: boolean; __err?: string } }

async function main() {
  const q = new URLSearchParams(location.search);
  const who = (q.get("who") === "mia" ? "mia" : "leo") as Who;
  const W = Number(q.get("w") || 900), H = Number(q.get("h") || 1400);
  const lean = q.get("lean") !== "0", wave = q.get("wave") !== "0";
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H); renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  // The classroom's own light rig (Stage.tsx Lights, indoor), so the cut-outs look like the 3D page.
  scene.add(new THREE.HemisphereLight("#fff6e6", "#c9b08e", 1.05));
  const sun = new THREE.DirectionalLight("#ffffff", 1.5); sun.position.set(2.5, 4.5, 3.5); scene.add(sun);
  const key = new THREE.DirectionalLight("#fff4e8", 0.8); key.position.set(0.6, 2.4, 4); scene.add(key);
  const rim = new THREE.DirectionalLight("#ffd8a6", 0.9); rim.position.set(-1.8, 3, -3.5); scene.add(rim);
  const fill = new THREE.DirectionalLight("#ffffff", 0.35); fill.position.set(-3, 2.5, 2); scene.add(fill);

  const rig = await loadGlbRig(who);
  scene.add(rig.root);
  rig.blob.visible = false; rig.stool.visible = false;
  const anim = new GlbTeacherAnimator(rig);
  anim.place(0, 0);
  // Mirrored roles: Leo stands LEFT of his card (leans with his +X arm, "L", on screen right; waves "R"); Mia stands RIGHT of hers.
  const leanSide = who === "leo" ? "L" : "R", waveSide = who === "leo" ? "R" : "L";
  const leanHand = (HAND_POSES as Record<string, unknown>)[q.get("lh") || "relaxed"] ?? HAND_POSES.relaxed; // lh=open|point: the hand of the reaching arm (field-trip host poses)
  const otherHand = wave ? HAND_POSES.open : null, mineHand = lean ? leanHand : null; // a hand that is doing nothing keeps the animator's own idle shape
  anim.handOverride = { L: leanSide === "L" ? mineHand : otherHand, R: leanSide === "R" ? mineHand : otherHand } as typeof anim.handOverride;
  const cam = new THREE.PerspectiveCamera(Number(q.get("fov") || 18), W / H, 0.1, 100);
  const camPos = new THREE.Vector3(Number(q.get("cx") || 0), Number(q.get("cy") || 1.0), Number(q.get("cz") || 7.4));
  cam.position.copy(camPos); cam.lookAt(camPos.x, Number(q.get("ly") || 0.98), 0);
  const frame = { dt: 1 / 30, state: "idle" as const, turnId: 0, interrupted: false, outputLevel: 0, inputLevel: 0, camera: cam.position, reducedMotion: true,
    resolveTarget: () => null, resolveSpot: () => null, helmet: q.get("helmet") === "1", takeDirectives: () => [], onFirstAnimation: () => {} };
  for (let i = 0; i < 40; i++) anim.update(frame as never);
  // g=<gesture>&gt=<seconds> (ALWAYS add lean=0&wave=0, or the card-lean / wave IK poses overwrite the arms): play one of the animator's own gestures (wave, open_hands, thumbs_up, think, shrug, nod) and stop gt seconds in,
  // so a cut-out shows exactly what the live tutor does. a=<act>&at=<seconds> does the same for an act (run, jump, swim, ...).
  const g = q.get("g"), act = q.get("a");
  if (g || act) {
    anim.handOverride = { L: null, R: null };
    const live = { ...frame, reducedMotion: q.get("rm") === "1", turnId: 1, state: "speaking" as const };
    let sent = false;
    live.takeDirectives = (() => { if (sent) return []; sent = true; return [{ id: 1, turnId: 1, command: g ? { name: "gesture", gesture: g } : { name: "act", action: act } }]; }) as never;
    const n = Math.round(Number(q.get(g ? "gt" : "at") || 0.9) * 60);
    for (let i = 0; i < n; i++) anim.update({ ...live, dt: 1 / 60 } as never);
  }
  // c=<clipId>&ct=<seconds>: pose the rig at an instant of one baked clip (review only; reads the same clip the runtime plays).
  const cid = q.get("c");
  if (cid) {
    const clip = (rig.clips as unknown as Map<string, { full: THREE.AnimationClip }>).get(cid)?.full;
    if (!clip) throw new Error("no clip " + cid);
    const mx = new THREE.AnimationMixer(rig.root);
    const ac = mx.clipAction(clip); ac.play(); mx.setTime(Number(q.get("ct") || 0));
  }
  // Lean: the whole body tips a little toward the card.
  const tilt = Number(q.get("tilt") || 0.06) * (leanSide === "L" ? -1 : 1);
  rig.root.rotation.z = lean ? tilt : 0;
  rig.root.updateMatrixWorld(true);
  const sideOf = (s: "L" | "R") => (s === "L" ? rig.bones.left : rig.bones.right);
  const sx = (s: "L" | "R") => (s === "L" ? 1 : -1); // the character faces +Z, so its +X is screen right
  const sh = (s: "L" | "R") => sideOf(s).arm.getWorldPosition(new THREE.Vector3());
  if (lean) {
    const s = leanSide, a = sh(s);
    const out = Number(q.get("lo") || 0.42), down = Number(q.get("ld") || 0.42), fwd = Number(q.get("lf") || 0.12);
    solveArm(sideOf(s), new THREE.Vector3(a.x + sx(s) * out, a.y - down, a.z + fwd), new THREE.Vector3(sx(s) * 0.6, -1, -0.2), 1);
    const lr = Number(q.get("lr") || 0), lp = Number(q.get("lp") || 0); // host poses: turn the reaching hand about the forearm (lr) and lift it at the wrist (lp), so the palm shows and the wrist does not droop
    // A palm turn is mostly the FOREARM turning (as in a real arm); all of it at the wrist pinches the skin there ("broken wrist", founder 5 Dec 2026). lt = share taken by the forearm.
    const lt = Number(q.get("lt") ?? 0.75);
    if (lr) { sideOf(s).fore.rotateY(lr * lt); sideOf(s).hand.rotateY(lr * (1 - lt)); } if (lp) sideOf(s).hand.rotateZ(lp);
  }
  if (wave) {
    const s = waveSide, a = sh(s);
    const out = Number(q.get("wo") || 0.3), up = Number(q.get("wu") || 0.26), fwd = Number(q.get("wf") || 0.1);
    solveArm(sideOf(s), new THREE.Vector3(a.x + sx(s) * out, a.y + up, a.z + fwd), new THREE.Vector3(sx(s) * 1, -0.6, -0.3), 1);
    // Palm toward the camera: roll the hand so the open palm faces +Z.
    const hand = sideOf(s).hand; hand.rotateY(Number(q.get("roll") || 0) );
  }
  rig.root.updateMatrixWorld(true);
  renderer.render(scene, cam);
  // Where the leaning hand landed on the image (px), so the page can put the card's top corner exactly there.
  const hand = sideOf(leanSide).hand.getWorldPosition(new THREE.Vector3()).project(cam);
  (window as unknown as { __meta: unknown }).__meta = { hand: [Math.round((hand.x + 1) / 2 * W), Math.round((1 - hand.y) / 2 * H)], W, H };
  window.__done = true;
}
main().catch((e) => { window.__err = String(e?.stack || e); window.__done = true; });
