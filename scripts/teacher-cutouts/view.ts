// Dev tool: render any character GLB as-is (rest pose, or an animation at a time). Not shipped.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
const q = new URLSearchParams(location.search);
const W = innerWidth, H = innerHeight;
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H); document.body.appendChild(r.domElement);
r.outputColorSpace = THREE.SRGBColorSpace;
const s = new THREE.Scene(); s.add(new THREE.HemisphereLight(0xffffff, 0x887766, 2.2)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(1, 2, 3); s.add(d);
const g = await new GLTFLoader().loadAsync("/assets/characters/" + q.get("f"));
const m = g.scene; s.add(m);
if (q.get("a")) { const mx = new THREE.AnimationMixer(m); const clip = g.animations.find((c) => c.name.startsWith(q.get("a")!))!; mx.clipAction(clip).play(); mx.setTime(Number(q.get("t") || 0)); }
m.updateMatrixWorld(true);
const box = new THREE.Box3().setFromObject(m); const c = box.getCenter(new THREE.Vector3()), h = box.max.y - box.min.y;
const cam = new THREE.PerspectiveCamera(24, W / H, 0.01, 100); cam.position.set(c.x, c.y, c.z + h * 2.6); cam.lookAt(c);
r.render(s, cam);
(window as any).__meta = { h }; (window as any).__done = true;
