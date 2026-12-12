"use client";
import { useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, type ComponentType, type ReactNode } from "react";
import * as THREE from "three";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { assetById } from "@/lib/assets/manifest";
import { SafeGLTFLoader } from "@/lib/three/safeGltfLoader";
import { WORLDS, worldHasSky, type PlaceProp, type WorldId } from "@/lib/worlds/registry";
import { primGeometry } from "./eraLoad";
import { motionAt, type MotionKind } from "@/lib/worlds/motion";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

/** Animals that leave the ground: a shadow stuck on the grass under them would look wrong mid-flight. */
const FLIERS = new Set<MotionKind | undefined>(["ground_bird"]);
import { ContactShadow, fx, Highlight, useCanvasTexture, useRegister } from "./shared";

/**
 * THE WORLD BUILDER (founder, 9 Dec 2026: "New worlds. Every new topic!"). A world whose registry entry has a `place`
 * is drawn here from data alone: a ground that fades into its sky, and props that are files from the asset manifest
 * (fitted to their height in metres) or simple shapes from the fixed kit. No world-specific code: adding a world is a
 * registry row (+ its props in the manifest, + its sourced facts). Files load only while the child is going to or is in
 * that world, so twenty worlds cost nothing until visited.
 */

/** One broken or missing file shows nothing in its place; it never takes the rest of the scene down. */
export class PropBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

/**
 * A file from the manifest, fitted to `h` metres tall with its pivot at the bottom centre. With `clip`, a file that carries a
 * skeleton and that named animation plays it on a loop (the running children of Kindness Street); the size is measured once from
 * the rest pose, so the figure does not grow and shrink as it moves. Reduced motion: it holds one calm frame.
 */
export function FileProp({ asset, h, clip, live }: { asset: string; h: number; clip?: string; live?: () => boolean }) {
  const a = assetById(asset);
  if (!a?.file) throw new Error(`no file for ${asset}`); // caught by PropBoundary: nothing is drawn
  const gltf = useLoader(SafeGLTFLoader, `/assets/${a.file}`);
  const { obj, mixer } = useMemo(() => {
    const anim = clip ? gltf.animations.find((c) => c.name === clip) : undefined;
    const o = anim ? cloneSkinned(gltf.scene) : gltf.scene.clone(true);
    o.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(o, true);
    const size = box.getSize(new THREE.Vector3());
    const k = h / Math.max(size.y, 0.001);
    const holder = new THREE.Group();
    holder.add(o);
    holder.scale.setScalar(k);
    holder.position.set((-(box.min.x + box.max.x) / 2) * k, -box.min.y * k, (-(box.min.z + box.max.z) / 2) * k);
    o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; m.frustumCulled = !anim; } });
    let mx: THREE.AnimationMixer | null = null;
    if (anim) { mx = new THREE.AnimationMixer(o); mx.clipAction(anim).play(); mx.setTime(calmNow() ? anim.duration * 0.25 : 0); }
    return { obj: holder, mixer: mx };
  }, [gltf, h, clip]);
  useEffect(() => () => { mixer?.stopAllAction(); }, [mixer]);
  useFrame((_, dt) => { if (mixer && !calmNow() && (!live || live())) mixer.update(Math.min(dt, 0.1)); });
  return <primitive object={obj} />;
}

/** A simple shape from the kit (trees, rocks, water...): one mesh, vertex colours, no file. */
function PrimProp({ p }: { p: NonNullable<PlaceProp["prim"]> }) {
  const geo = useMemo(() => primGeometry(p.shape, p.color), [p.shape, p.color]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  return <mesh geometry={geo} material={mat} castShadow />;
}

/** Shapes that lean in the breeze. */
const SWAYING = new Set<string>(["tree", "pine", "palm"]);
/** Reduced motion, read once: animals stay on their spot. */
const calmNow = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const seedOf = (id: string) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997; return h / 997; };

function Prop({ world, p }: { world: WorldId; p: PlaceProp }) {
  const ref = useRegister(p.id); // pointAt / inviteTap find it by its target id; it moves with the animal
  const spin = useRef<THREE.Group>(null);
  const calm = useMemo(calmNow, []);
  const seed = useMemo(() => seedOf(`${world}:${p.id}`), [world, p.id]);
  const sways = !p.move && !!p.prim && SWAYING.has(p.prim.shape);
  useFrame(({ clock }) => {
    const g = ref.current, r = spin.current;
    // Trees move in the breeze (founder, 12 Dec 2026: "trees swaying"): a slow lean from the root, each tree in its own time.
    if (sways && !calm && g && fx.shown === world) {
      const t = clock.elapsedTime, a = seed * 40;
      g.rotation.set(0.012 * Math.sin(0.55 * t + a * 1.3), 0, 0.022 * Math.sin(0.8 * t + a) + 0.008 * Math.sin(2.1 * t + a));
      return;
    }
    if (!p.move || calm || !g || !r || fx.shown !== world) return; // hidden: no work; reduced motion: still
    const m = motionAt(p.move, clock.elapsedTime, seed);
    g.position.set(m.x, m.y, m.z);
    r.rotation.set(m.pitch, m.heading, 0);
    r.scale.set(m.sx, 1, 1);
  });
  const tappable = p.id in WORLDS[world].interactive;
  const down = (e: ThreeEvent<PointerEvent>) => {
    if (fx.shown !== world || useSession.getState().transit) return; // hidden: never steal a tap meant for another world
    e.stopPropagation();
    session.tap(p.id);
  };
  return (
    <group position={[p.x, p.y ?? 0, p.z]} rotation={[0, p.rotY ?? 0, 0]}>
    <group ref={ref}>
      {/* The shadow sits inside the file's boundary and Suspense, so a missing or broken file leaves no orphan shadow (tester, 10 Dec). */}
      {p.prim ? <group scale={p.h}><PrimProp p={p.prim} /></group> : (
        <PropBoundary><Suspense fallback={null}>
          <group ref={spin}><FileProp asset={p.asset!} h={p.h} clip={p.clip} live={() => fx.shown === world} /></group>
          {!p.y && !FLIERS.has(p.move!) && <ContactShadow position={[0, 0.004, 0]} size={[p.h * 0.9, p.h * 0.9]} />}
        </Suspense></PropBoundary>
      )}
      {tappable && (
        <>
          {/* A bigger invisible hit area for small fingers. */}
          <mesh visible={false} position={[0, p.h / 2, 0]} onPointerDown={down}><boxGeometry args={[Math.max(0.5, p.h * 0.8), p.h, Math.max(0.5, p.h * 0.8)]} /></mesh>
          {/* The ring sits round the middle of the thing, not at its feet (the Earth over the Moon had its ring below it). */}
          <group position={[0, p.h / 2, 0]}><Highlight name={p.id} radius={Math.max(0.35, p.h * 0.6)} /></group>
        </>
      )}
    </group>
    </group>
  );
}

/** The ground: a wide disc whose colour fades into the sky at the edge, so there is no hard horizon line. */
function Ground({ ground, sky, radius = 40, sea }: { ground: string; sky: string; radius?: number; sea?: string }) {
  const ref = useRegister<THREE.Mesh>("ground"); // "point at the ground" works in every built world
  const tex = useCanvasTexture((ctx, w, h) => {
    const r = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    const edge = sea ?? sky; // an island's sand fades into its sea, other ground into the sky
    r.addColorStop(0, ground); r.addColorStop(sea ? 0.8 : 0.55, ground); r.addColorStop(0.97, edge); r.addColorStop(1, edge);
    ctx.fillStyle = r; ctx.fillRect(0, 0, w, h);
  }, 256, 256, [ground, sky, sea]);
  return (
    <>
      <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[radius, 64]} /><meshStandardMaterial map={tex} roughness={1} /></mesh>
      {sea && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}><circleGeometry args={[60, 64]} /><meshStandardMaterial color={sea} roughness={0.35} /></mesh>}
    </>
  );
}

const mix = (a: string, b: string, k: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
/**
 * A real sky (founder, 12 Dec 2026: "the sky is plain grayish... make sure it doesn't look empty"): deeper colour overhead that melts
 * into the world's own horizon colour, a soft sun, and clouds that drift slowly across. An overcast world (snow) gets grey clouds and
 * no sun. Drawn far away with no depth writes, so it never hides anything. Clouds stay still with reduced motion.
 */
function Sky({ id, horizon, overcast }: { id: WorldId; horizon: string; overcast?: boolean }) {
  const top = overcast ? mix(horizon, "#8fa3b8", 0.7) : mix(horizon, "#3f9be8", 0.8);
  const dome = useCanvasTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top); g.addColorStop(0.32, mix(horizon, top, 0.55)); g.addColorStop(0.5, horizon); g.addColorStop(1, horizon);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, 8, 256, [top, horizon]);
  const cloud = useCanvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const puff = (x: number, y: number, r: number, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.6, `rgba(255,255,255,${a * 0.85})`); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    puff(w * 0.3, h * 0.62, h * 0.3, 0.95); puff(w * 0.48, h * 0.45, h * 0.4, 1); puff(w * 0.66, h * 0.58, h * 0.33, 0.95); puff(w * 0.82, h * 0.68, h * 0.22, 0.9); puff(w * 0.16, h * 0.7, h * 0.2, 0.9);
    ctx.globalCompositeOperation = "destination-out"; // a flat bottom, like a fair-weather cloud
    const cut = ctx.createLinearGradient(0, h * 0.72, 0, h * 0.9); cut.addColorStop(0, "rgba(0,0,0,0)"); cut.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = cut; ctx.fillRect(0, h * 0.72, w, h * 0.28);
    ctx.globalCompositeOperation = "source-over";
  }, 256, 128, []);
  const sun = useCanvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,250,225,1)"); g.addColorStop(0.22, "rgba(255,244,190,0.95)"); g.addColorStop(0.3, "rgba(255,236,160,0.45)"); g.addColorStop(1, "rgba(255,236,160,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, 128, 128, []);
  // Fixed places and sizes (no randomness at render): x, height, distance, width, speed.
  const CLOUDS: [number, number, number, number, number][] = [[-22, 13, -42, 15, 0.22], [-6, 17, -48, 19, 0.16], [12, 12.5, -40, 13, 0.26], [26, 16, -46, 17, 0.19], [-36, 15.5, -44, 12, 0.24], [40, 13.5, -43, 11, 0.21]];
  const group = useRef<THREE.Group>(null);
  const calm = useMemo(calmNow, []);
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g || calm || fx.shown !== id) return;
    const span = 96;
    g.children.forEach((c, i) => { const [x, , , , v] = CLOUDS[i]; c.position.x = ((((x + clock.elapsedTime * v) + span / 2) % span) + span) % span - span / 2; });
  });
  return (
    <>
      <mesh renderOrder={-10}><sphereGeometry args={[58, 24, 16]} /><meshBasicMaterial map={dome} side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} /></mesh>
      {!overcast && <sprite position={[-17, 19, -45]} scale={[13, 13, 1]} renderOrder={-9}><spriteMaterial map={sun} transparent depthWrite={false} fog={false} toneMapped={false} /></sprite>}
      <group ref={group}>
        {CLOUDS.map(([x, y, z, wd], i) => (
          <sprite key={i} position={[x, y, z]} scale={[wd, wd / 2, 1]} renderOrder={-8}><spriteMaterial map={cloud} transparent opacity={overcast ? 0.75 : 0.92} color={overcast ? "#dfe6ee" : "#ffffff"} depthWrite={false} fog={false} toneMapped={false} /></sprite>
        ))}
      </group>
    </>
  );
}

/** Under water (Place.water): haze in the world's own colour, and bubbles drifting up. Clears only its own fog. */
function Water({ id, color }: { id: WorldId; color: string }) {
  const { scene } = useThree();
  const fog = useMemo(() => new THREE.Fog(color, 2.5, 18), [color]);
  const geo = useMemo(() => {
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const n = 140, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (r() - 0.5) * 14; pos[i * 3 + 1] = r() * 5; pos[i * 3 + 2] = -r() * 12 + 2; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  const calm = useMemo(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);
  useFrame((_, dt) => {
    const on = fx.shown === id;
    if (on) scene.fog = fog; else if (scene.fog === fog) scene.fog = null;
    if (!on || calm) return; // hidden: no buffer uploads; reduced motion: the bubbles stay still (tester, 10 Dec)
    const p = geo.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array;
    for (let i = 0; i < a.length; i += 3) { a[i + 1] += dt * 0.35; if (a[i + 1] > 5) a[i + 1] -= 5; }
    p.needsUpdate = true;
  });
  useEffect(() => () => { if (scene.fog === fog) scene.fog = null; geo.dispose(); }, [scene, fog, geo]);
  return <points geometry={geo}><pointsMaterial size={0.06} color="#e8f8ff" transparent opacity={0.6} depthWrite={false} /></points>;
}

/** The winter town (Place.snowing): soft flakes always drifting down and sideways. Still with reduced motion. */
function Snowfall({ id }: { id: WorldId }) {
  const geo = useMemo(() => {
    let seed = 11;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (r() - 0.5) * 16; pos[i * 3 + 1] = r() * 7; pos[i * 3 + 2] = -r() * 14 + 0.3; } // none right at the camera (tester: big squares)
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  const calm = useMemo(calmNow, []);
  useFrame(({ clock }, dt) => {
    if (fx.shown !== id || calm) return;
    const p = geo.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array, t = clock.elapsedTime;
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= dt * (0.45 + (i % 7) * 0.04);
      a[i] += Math.sin(t * 0.8 + i) * dt * 0.15;
      if (a[i + 1] < 0) a[i + 1] += 7;
    }
    p.needsUpdate = true;
  });
  // Round, soft flakes (a square point looked like a glitch: tester, 12 Dec 2026).
  const flake = useCanvasTexture((ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,255,255,0.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); ctx.fill();
  }, 32, 32, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return <points geometry={geo}><pointsMaterial map={flake} size={0.09} color="#ffffff" transparent alphaTest={0.05} depthWrite={false} /></points>;
}

export function placeScene(id: WorldId): ComponentType {
  function Place() {
    const ref = useRef<THREE.Group>(null);
    const def = WORLDS[id];
    const place = def.place!;
    // Load and draw only on the way there or while there (twenty worlds must not load twenty sets of files at start).
    const wanted = useSession((s) => s.world === id || s.transit?.to === id);
    useFrame(() => { if (ref.current) ref.current.visible = fx.shown === id; });
    if (!wanted) return null;
    return (
      <group ref={ref} visible={false} name={`place_${id}`}>
        {worldHasSky(def) && <Sky id={id} horizon={def.background} overcast={place.snowing} />}
        <Ground ground={place.ground} sky={def.background} radius={place.radius} sea={place.sea} />
        {place.props.map((p) => <Prop key={p.id} world={id} p={p} />)}
        {place.water && <Water id={id} color={def.background} />}
        {place.snowing && <Snowfall id={id} />}
      </group>
    );
  }
  Place.displayName = `Place_${id}`;
  return Place;
}
