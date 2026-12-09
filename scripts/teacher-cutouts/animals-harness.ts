/**
 * Dev-only render harness for the backdrop animal cut-outs (frog, croc, cat, camel, ibis). Not shipped: render-animals.mjs bundles it with
 * Vite, serves the raw Tripo GLBs (kept OUTSIDE public/, see README.md) and saves transparent PNGs; encode-animals.mjs makes AVIF + WebP.
 * Same soft light rig as the Leo / Mia cut-outs (harness.ts) so the animals look like the same clay world.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

declare global { interface Window { __done?: boolean; __err?: string; __meta?: unknown } }

async function main() {
  const q = new URLSearchParams(location.search);
  const name = q.get("name") || "frog";
  const W = Number(q.get("w") || 700), H = Number(q.get("h") || 700);
  const ry = Number(q.get("ry") || 0) * Math.PI / 180; // turn the model about the vertical axis (degrees)
  const rx = Number(q.get("rx") || 0) * Math.PI / 180;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H); renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#fff6e6", "#c9b08e", 1.05));
  const sun = new THREE.DirectionalLight("#ffffff", 1.5); sun.position.set(2.5, 4.5, 3.5); scene.add(sun);
  const key = new THREE.DirectionalLight("#fff4e8", 0.8); key.position.set(0.6, 2.4, 4); scene.add(key);
  const rim = new THREE.DirectionalLight("#ffd8a6", 0.9); rim.position.set(-1.8, 3, -3.5); scene.add(rim);
  const fill = new THREE.DirectionalLight("#ffffff", 0.35); fill.position.set(-3, 2.5, 2); scene.add(fill);

  const gltf = await new GLTFLoader().loadAsync(`/animals/${name}.glb`);
  const root = new THREE.Group();
  root.add(gltf.scene);
  root.rotation.set(rx, ry, 0);
  scene.add(root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(Number(q.get("fov") || 18), W / H, 0.1, 100);
  // fit the larger of width / height. `fit` (kit pictures): a looser frame that also counts the depth, so a turned model is never cut off.
  const fit = Number(q.get("fit") || 0);
  const r = fit ? Math.max(size.x, size.y * (W / H), size.z) * fit : Math.max(size.x, size.y * (W / H)) * 0.62;
  const dist = r / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) + size.z / 2;
  cam.position.set(c.x, c.y + Number(q.get("cy") || 0) * size.y, c.z + dist);
  cam.lookAt(c.x, c.y, c.z);
  renderer.render(scene, cam);
  window.__meta = { name, size: [size.x, size.y, size.z] };
  window.__done = true;
}
main().catch((e) => { window.__err = String(e?.stack || e); window.__done = true; });
