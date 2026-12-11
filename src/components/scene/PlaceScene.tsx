"use client";
import { useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, type ComponentType, type ReactNode } from "react";
import * as THREE from "three";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { assetById } from "@/lib/assets/manifest";
import { SafeGLTFLoader } from "@/lib/three/safeGltfLoader";
import { WORLDS, type PlaceProp, type WorldId } from "@/lib/worlds/registry";
import { primGeometry } from "./eraLoad";
import { motionAt, type MotionKind } from "@/lib/worlds/motion";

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

/** A file from the manifest, fitted to `h` metres tall with its pivot at the bottom centre. */
export function FileProp({ asset, h }: { asset: string; h: number }) {
  const a = assetById(asset);
  if (!a?.file) throw new Error(`no file for ${asset}`); // caught by PropBoundary: nothing is drawn
  const gltf = useLoader(SafeGLTFLoader, `/assets/${a.file}`);
  const obj = useMemo(() => {
    const o = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(o);
    const size = box.getSize(new THREE.Vector3());
    o.scale.multiplyScalar(h / Math.max(size.y, 0.001));
    const b2 = new THREE.Box3().setFromObject(o);
    o.position.set(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2);
    o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; } });
    return o;
  }, [gltf, h]);
  return <primitive object={obj} />;
}

/** A simple shape from the kit (trees, rocks, water...): one mesh, vertex colours, no file. */
function PrimProp({ p }: { p: NonNullable<PlaceProp["prim"]> }) {
  const geo = useMemo(() => primGeometry(p.shape, p.color), [p.shape, p.color]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  return <mesh geometry={geo} material={mat} castShadow />;
}

/** Reduced motion, read once: animals stay on their spot. */
const calmNow = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const seedOf = (id: string) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997; return h / 997; };

function Prop({ world, p }: { world: WorldId; p: PlaceProp }) {
  const ref = useRegister(p.id); // pointAt / inviteTap find it by its target id; it moves with the animal
  const spin = useRef<THREE.Group>(null);
  const calm = useMemo(calmNow, []);
  const seed = useMemo(() => seedOf(`${world}:${p.id}`), [world, p.id]);
  useFrame(({ clock }) => {
    const g = ref.current, r = spin.current;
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
          <group ref={spin}><FileProp asset={p.asset!} h={p.h} /></group>
          {!p.y && !FLIERS.has(p.move!) && <ContactShadow position={[0, 0.004, 0]} size={[p.h * 0.9, p.h * 0.9]} />}
        </Suspense></PropBoundary>
      )}
      {tappable && (
        <>
          {/* A bigger invisible hit area for small fingers. */}
          <mesh visible={false} position={[0, p.h / 2, 0]} onPointerDown={down}><boxGeometry args={[Math.max(0.5, p.h * 0.8), p.h, Math.max(0.5, p.h * 0.8)]} /></mesh>
          <Highlight name={p.id} radius={Math.max(0.35, p.h * 0.45)} />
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
