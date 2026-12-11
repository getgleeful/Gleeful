"use client";
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { SafeGLTFLoader } from "@/lib/three/safeGltfLoader";
import { eraFiles, propDraw } from "@/lib/story/eraAssets";
import { assetById } from "@/lib/assets/manifest";
import { eraById, PRIM_COLORS, type PrimShape } from "@/lib/story/eras";
import { perfEnabled, recordGlbLoad } from "@/lib/telemetry/perfOverlay";

/**
 * Loading and disposing of ONE era's files (time-travel scenes, step 3). Only the era on stage is ever in memory: `releaseEra()`
 * frees every geometry, material and texture. Loading never throws into the page: a failed or slow file marks the era "failed"
 * and the story plays as cards (the caller checks `eraStatus` and never waits). Files come only from the manifest, via
 * propDraw (a prop id the era table does not know has no file). Same loader as the story panel: no Draco/meshopt.
 */
export type EraStatus = "idle" | "loading" | "ready" | "failed";
interface Loaded { era: string; status: EraStatus; files: Map<string, THREE.Group>; ms: number; bytes: number; promise: Promise<void> }
let cur: Loaded | null = null;
/** Set when the stage decided this session cannot hold the scene (fps below 22, context lost): later stories use cards without trying. */
let blocked = false;
export const eraBlocked = () => blocked;
export function blockEra() { blocked = true; }
export function resetEraBlock() { blocked = false; }

export const eraStatus = (era: string): EraStatus => (cur && cur.era === era ? cur.status : "idle");

/** Files of one prop are keyed by manifest id (a Group, ready to clone-free use: one instance per prop id on stage). */
export function loadedFile(era: string, assetId: string): THREE.Group | undefined { return cur && cur.era === era && cur.status === "ready" ? cur.files.get(assetId) : undefined; }
export const loadInfo = () => (cur ? { era: cur.era, status: cur.status, ms: Math.round(cur.ms), kb: Math.round(cur.bytes / 1024) } : null);

/** Frees everything the era held. Safe to call twice. */
export function releaseEra(only?: string) {
  if (!cur || (only !== undefined && cur.era !== only)) return;
  for (const g of cur.files.values()) disposeTree(g);
  cur.files.clear();
  cur = null;
}

export function disposeTree(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    m.geometry?.dispose?.();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
}

/** Starts (or reuses) the load for an era. Resolves when settled; never rejects. Another era in memory is released first. */
export function preloadEra(eraId: string, timeoutMs = 12_000): Promise<void> {
  const era = eraById(eraId);
  if (!era) return Promise.resolve();
  if (cur && cur.era === era.id && cur.status !== "failed") return cur.promise;
  releaseEra();
  const files = eraFiles(era.id);
  const l: Loaded = { era: era.id, status: files.length ? "loading" : "ready", files: new Map(), ms: 0, bytes: 0, promise: Promise.resolve() };
  cur = l;
  if (!files.length) return l.promise;
  const t0 = performance.now();
  const perf = typeof window !== "undefined" && perfEnabled(window.location.search);
  const loader = new SafeGLTFLoader();
  const one = (assetId: string) => new Promise<void>((resolve, reject) => {
    const a = assetById(assetId);
    if (!a || !a.file) { reject(new Error("no file")); return; }
    loader.load(`/assets/${a.file}`, (g) => { if (cur !== l) { disposeTree(g.scene); resolve(); return; } l.files.set(assetId, g.scene); l.bytes += a.kb * 1024; resolve(); }, undefined, (e) => reject(e instanceof Error ? e : new Error("load failed")));
  });
  l.promise = new Promise<void>((resolve) => {
    const timer = setTimeout(() => { if (cur === l && l.status === "loading") { l.status = "failed"; l.ms = performance.now() - t0; if (perf) recordGlbLoad(`era ${era.id}`, "failed"); } resolve(); }, timeoutMs);
    Promise.all(files.map((f) => one(f.asset))).then(
      () => { clearTimeout(timer); if (cur === l && l.status === "loading") { l.status = "ready"; l.ms = performance.now() - t0; if (perf) recordGlbLoad(`era ${era.id}`, l.ms); } resolve(); },
      () => { clearTimeout(timer); if (cur === l) { l.status = "failed"; l.ms = performance.now() - t0; if (perf) recordGlbLoad(`era ${era.id}`, "failed"); } resolve(); },
    );
  });
  return l.promise;
}

// ---------------------------------------------------------------- the fixed primitive kit (drawn by code, one merged mesh each)
const shade = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);
function part(g: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const n = g.toNonIndexed();
  const c = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < c.length; i += 3) { c[i] = color.r; c[i + 1] = color.g; c[i + 2] = color.b; }
  n.setAttribute("color", new THREE.BufferAttribute(c, 3));
  n.deleteAttribute("uv");
  return n;
}
const at = <T extends THREE.BufferGeometry>(g: T, x: number, y: number, z: number): T => { g.translate(x, y, z); return g; };

/** Rounded box, 1 unit tall style: soft edges so the kit sits beside the matte clay props (not crisp CAD cubes). */
const rbox = (w: number, h: number, d: number, r = 0.07) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
/** A palm frond: a flattened cone, base at the origin, drooping outward at `yaw`. */
function frond(yaw: number, len: number, lift: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.5, 10, 8).scale(0.13, len, 0.05).translate(0, len / 2, 0); // a rounded, soft frond (clay look), not a spike
  g.rotateZ(-(Math.PI / 2 - lift)); // out to the side, then droop by lift
  g.rotateY(yaw);
  return g;
}

/** Shapes are 1 unit tall with the pivot at the bottom centre; the caller scales to metres (PRIM_H). Matte clay look: soft palette, rounded forms, smooth normals. */
const SNOW = new THREE.Color("#f7f9fc");

export function primGeometry(shape: PrimShape, color: keyof typeof PRIM_COLORS): THREE.BufferGeometry {
  const base = new THREE.Color(PRIM_COLORS[color]);
  const dark = shade(PRIM_COLORS[color], 0.82);
  const wood = new THREE.Color(PRIM_COLORS.wood);
  const leaf = new THREE.Color(PRIM_COLORS.leaf);
  const cloth = new THREE.Color(PRIM_COLORS.cloth);
  const parts: THREE.BufferGeometry[] = [];
  switch (shape) {
    case "box": parts.push(part(at(rbox(1, 1, 1, 0.14), 0, 0.5, 0), base)); break;
    case "sphere": parts.push(part(at(new THREE.SphereGeometry(0.5, 20, 14), 0, 0.5, 0), base)); break;
    case "cone": parts.push(part(at(new THREE.ConeGeometry(0.5, 1, 4, 1).rotateY(Math.PI / 4), 0, 0.5, 0), base)); break;
    case "pillar":
      parts.push(part(at(new THREE.CylinderGeometry(0.16, 0.19, 0.84, 14), 0, 0.5, 0), base), part(at(rbox(0.5, 0.08, 0.5, 0.03), 0, 0.04, 0), dark), part(at(rbox(0.46, 0.08, 0.46, 0.03), 0, 0.96, 0), dark));
      break;
    case "tree": { // a trunk and a soft cloud of three round puffs
      const lite = shade(PRIM_COLORS.leaf, 1.08);
      parts.push(part(at(new THREE.CylinderGeometry(0.05, 0.08, 0.45, 10), 0, 0.225, 0), wood), part(at(new THREE.SphereGeometry(0.27, 18, 14), 0, 0.68, 0), leaf), part(at(new THREE.SphereGeometry(0.21, 16, 12), 0.2, 0.6, 0.05), lite), part(at(new THREE.SphereGeometry(0.2, 16, 12), -0.18, 0.62, -0.06), leaf));
      break;
    }
    case "palm": { // a leaning trunk in three bent segments and a crown of drooping fronds
      parts.push(part(at(new THREE.CylinderGeometry(0.032, 0.05, 0.86, 10).rotateZ(-0.1), 0.045, 0.43, 0), wood));
      for (let i = 0; i < 7; i++) { const f = frond((i / 7) * Math.PI * 2, 0.5, 0.55 + (i % 2) * 0.25); parts.push(part(at(f, 0.09, 0.85, 0), i % 2 ? shade(PRIM_COLORS.leaf, 1.1) : leaf)); }
      parts.push(part(at(new THREE.SphereGeometry(0.05, 8, 6), 0.09, 0.85, 0), wood));
      break;
    }
    case "boat":
      parts.push(part(at(rbox(1, 0.2, 0.34, 0.08), 0, 0.1, 0), base), part(at(rbox(0.7, 0.1, 0.5, 0.04), 0, 0.12, 0), dark), part(at(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), 0, 0.5, 0), wood), part(at(new THREE.BoxGeometry(0.5, 0.5, 0.02), 0.04, 0.62, 0), cloth));
      break;
    case "tent": parts.push(part(at(new THREE.ConeGeometry(0.55, 1, 12), 0, 0.5, 0), base), part(at(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 12), 0, 0.03, 0), dark)); break;
    case "tower":
      parts.push(part(at(rbox(0.36, 0.78, 0.36, 0.04), 0, 0.39, 0), base), part(at(rbox(0.46, 0.1, 0.46, 0.03), 0, 0.83, 0), dark), part(at(new THREE.ConeGeometry(0.3, 0.17, 8), 0, 0.915, 0), shade(PRIM_COLORS.clay, 1)));
      break;
    // The winter town (Gaddi, 11 Dec 2026: snow belongs in a snowy town). Snow is a fixed soft white, whatever `color` says.
    case "pine": { // a trunk and three stacked cones, each with a cap of snow
      const pine = new THREE.Color("#3f6f4f"), pineLite = new THREE.Color("#4d8160");
      parts.push(part(at(new THREE.CylinderGeometry(0.04, 0.06, 0.2, 8), 0, 0.1, 0), wood));
      ([[0.34, 0.42, 0.34], [0.27, 0.36, 0.58], [0.19, 0.3, 0.8]] as const).forEach(([r, h, y], i) => {
        parts.push(part(at(new THREE.ConeGeometry(r, h, 12), 0, y, 0), i % 2 ? pineLite : pine));
        parts.push(part(at(new THREE.ConeGeometry(r * 0.62, h * 0.42, 12), 0, y + h * 0.3, 0), SNOW));
      });
      break;
    }
    case "snowman": { // three snowballs, a hat, coal eyes and buttons, a carrot nose
      const coal = new THREE.Color("#2b2b33"), carrot = new THREE.Color("#e8843a");
      parts.push(part(at(new THREE.SphereGeometry(0.22, 20, 14), 0, 0.2, 0), SNOW), part(at(new THREE.SphereGeometry(0.16, 20, 14), 0, 0.5, 0), SNOW), part(at(new THREE.SphereGeometry(0.115, 18, 12), 0, 0.73, 0), SNOW));
      parts.push(part(at(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16), 0, 0.83, 0), coal), part(at(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 16), 0, 0.91, 0), coal));
      parts.push(part(at(new THREE.ConeGeometry(0.022, 0.13, 8).rotateX(Math.PI / 2), 0, 0.73, 0.17), carrot));
      for (const x of [-0.04, 0.04]) parts.push(part(at(new THREE.SphereGeometry(0.016, 8, 6), x, 0.77, 0.1), coal));
      for (const y of [0.46, 0.52, 0.58]) parts.push(part(at(new THREE.SphereGeometry(0.018, 8, 6), 0, y, 0.155), coal));
      break;
    }
    case "house": { // walls in `color`, a snowy roof, a door and two warm windows
      const glow = new THREE.Color("#ffd98a"), door = new THREE.Color("#6b4a32");
      parts.push(part(at(rbox(1, 0.58, 0.8, 0.04), 0, 0.29, 0), base));
      parts.push(part(at(new THREE.CylinderGeometry(0.62, 0.62, 0.9, 3, 1).rotateX(-Math.PI / 2).scale(1, 0.65, 1), 0, 0.78, 0), SNOW)); // gable to the front: the classic house shape
      parts.push(part(at(rbox(0.18, 0.3, 0.03, 0.01), 0, 0.15, 0.41), door));
      for (const x of [-0.3, 0.3]) parts.push(part(at(rbox(0.18, 0.16, 0.03, 0.01), x, 0.36, 0.41), glow));
      parts.push(part(at(rbox(0.1, 0.22, 0.1, 0.02), 0.28, 0.98, -0.15), dark));
      break;
    }
    case "lamp": { // a dark post, a warm lamp, a little snow on top
      const iron = new THREE.Color("#3a3f4a"), glow = new THREE.Color("#ffe3a0");
      parts.push(part(at(new THREE.CylinderGeometry(0.06, 0.08, 0.06, 10), 0, 0.03, 0), iron), part(at(new THREE.CylinderGeometry(0.025, 0.03, 0.82, 8), 0, 0.44, 0), iron));
      parts.push(part(at(new THREE.CylinderGeometry(0.07, 0.05, 0.12, 8), 0, 0.91, 0), glow), part(at(new THREE.ConeGeometry(0.1, 0.07, 8), 0, 1.0, 0), iron), part(at(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.02, 0), SNOW));
      break;
    }
  }
  const merged = mergeGeometries(parts, false) ?? parts[0];
  for (const p of parts) if (p !== merged) p.dispose();
  const g = toCreasedNormals(merged, Math.PI / 3.2); // soft curves stay smooth, box corners stay crisp
  if (g !== merged) merged.dispose();
  return g;
}

function propMaterial(vertexColors: boolean) {
  return new THREE.MeshStandardMaterial({ vertexColors, roughness: 1, metalness: 0, flatShading: false, transparent: true });
}

export interface PropInstance { id: string; root: THREE.Group; mats: THREE.Material[]; height: number; kind: "file" | "prim"; asset?: string }

/** Builds the object for one prop id: its file (scaled to its height, pivot at the bottom centre) or a kit shape. Null = id not allowed in this era. */
export function buildProp(eraId: string, propId: string): PropInstance | null {
  const d = propDraw(eraId, propId);
  if (!d) return null;
  const root = new THREE.Group();
  root.name = `era_prop_${propId}`;
  const mats: THREE.Material[] = [];
  if (d.kind === "file") {
    const src = loadedFile(eraId, d.asset);
    if (src) {
      // The file object is used once (one instance per prop id on stage); the next story reloads it, so nothing here is shared.
      if (!src.userData.fitted) { // fit once: scale to its height in metres, pivot at the bottom centre (the same file may be put on stage twice in one story)
        src.userData.fitted = true;
        const box = new THREE.Box3().setFromObject(src);
        const size = box.getSize(new THREE.Vector3());
        src.scale.multiplyScalar(d.h / Math.max(size.y, 0.001));
        const b2 = new THREE.Box3().setFromObject(src);
        src.position.set(src.position.x - (b2.min.x + b2.max.x) / 2, src.position.y - b2.min.y, src.position.z - (b2.min.z + b2.max.z) / 2);
      }
      src.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = false; m.receiveShadow = false;
        const arr = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of arr) { mat.transparent = true; mats.push(mat); }
      });
      root.add(src);
      return { id: propId, root, mats, height: d.h, kind: "file", asset: d.asset };
    }
    // The file is not here (failed to load): a plain box stands in, so the beat still has a picture.
    const g = primGeometry("box", "sand"), m = propMaterial(true);
    const mesh = new THREE.Mesh(g, m); mesh.scale.setScalar(Math.min(d.h, 1.5)); mesh.castShadow = false; mesh.receiveShadow = false;
    root.add(mesh); mats.push(m);
    return { id: propId, root, mats, height: Math.min(d.h, 1.5), kind: "prim" };
  }
  const g = primGeometry(d.shape, d.color), m = propMaterial(true);
  const mesh = new THREE.Mesh(g, m);
  mesh.scale.setScalar(d.h);
  mesh.castShadow = false; mesh.receiveShadow = false;
  root.add(mesh); mats.push(m);
  return { id: propId, root, mats, height: d.h, kind: "prim" };
}
