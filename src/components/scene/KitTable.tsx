"use client";
import { useFrame, useLoader } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { layoutKit, TABLE, type Mat, type Placed } from "@/lib/kit/layout";
import type { KitItem, KitSpec } from "@/lib/kit/spec";
import { kitThingById, spriteFor } from "@/lib/kit/things";
import { ContactShadow, useCanvasTexture } from "./shared";
import { WORLDS, type Station } from "@/lib/worlds/registry";
import { WORLD_GROUND } from "./worlds";

/**
 * The show table (src/lib/kit/spec.ts): a real table in the classroom, in front of the tutor, where the things the lesson is
 * about are put out to count, share and sort. Each thing is a picture rendered from our own 3D model of it (always turned to
 * the child, so any number of them is cheap on a phone); a thing we have no model of yet is a labelled card. Positions come
 * from src/lib/kit/layout.ts. Nothing here comes from the model except validated words and small whole numbers.
 */
const WOOD = "#c98f52", WOOD_DARK = "#9a6a3a", MATS = ["#ff5e8a", "#2a9d8f", "#ffb627", "#6c8cff", "#9b6bd6", "#f08a4b"];
/** How each kind of station looks: its top, legs and what a group sits in (a mat, a basket, a sample bin). */
const LOOK = {
  table: { top: WOOD, leg: WOOD_DARK, group: "mat" },
  stall: { top: "#e8c58e", leg: "#8a5a2b", group: "basket" },
  rover: { top: "#b9c2cc", leg: "#5b6470", group: "bin" },
  log: { top: "#8a6a45", leg: "#5e4630", group: "mat" },
  crate: { top: "#d9b26a", leg: "#9c7438", group: "basket" },
  reef: { top: "#9aa7ad", leg: "#5f6b72", group: "mat" },
  bench: { top: "#5f9e6e", leg: "#3d6b49", group: "mat" },
  rug: { top: "#c4553a", leg: "#7a4a2a", group: "basket" },
  lander: { top: "#d9b24a", leg: "#8c8f99", group: "bin" },
  driftwood: { top: "#b9a68a", leg: "#7d6b55", group: "mat" },
  cart: { top: "#f2efe6", leg: "#c0392b", group: "basket" },
  vine: { top: "#6d7f3c", leg: "#4a3a26", group: "mat" },
} as const;

/** A plane that always faces the camera, standing on its bottom edge. */
function useFaceCamera() {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ camera }) => { if (ref.current) ref.current.quaternion.copy(camera.quaternion); });
  return ref;
}

/** `dim`: not counted yet, so it is drawn pale (the picture itself fades; no box around it). */
function Picture({ url, dim }: { url: string; dim: boolean }) {
  const tex = useLoader(THREE.TextureLoader, url);
  useMemo(() => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }, [tex]);
  return <meshBasicMaterial map={tex} transparent alphaTest={0.2} opacity={dim ? 0.42 : 1} toneMapped={false} />;
}

/** Many of a thing we have no picture of: plain round counters, like the ones in a real classroom (the controls say what they stand for). */
function CounterMaterial({ dim }: { dim: boolean }) {
  const tex = useCanvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w * 0.4, h * 0.36, w * 0.05, w / 2, h / 2, w * 0.46);
    g.addColorStop(0, "#ff9db8"); g.addColorStop(1, "#ff5e8a");
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = "#14213d"; ctx.stroke();
  }, 128, 128, []);
  return <meshBasicMaterial map={tex} transparent alphaTest={0.2} opacity={dim ? 0.42 : 1} toneMapped={false} />;
}

/** A thing with no picture yet: a paper card with its name, drawn on a canvas (text only, never HTML). */
function CardMaterial({ label, tone = "#fbf4e6", wide = false }: { label: string; tone?: string; wide?: boolean }) {
  const tex = useCanvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const r = 34, p = 10;
    ctx.beginPath(); ctx.roundRect(p, p, w - 2 * p, h - 2 * p, r); ctx.fillStyle = tone; ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = "#14213d"; ctx.stroke();
    ctx.fillStyle = "#14213d"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const words = label.split(" ");
    // Two lines when the name is long, so the letters stay big enough to read: by words, or one long word broken in the middle.
    const cut = Math.ceil(label.length / 2);
    const lines = words.length > 1 && label.length > 9 ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")]
      : label.length > (wide ? 12 : 10) ? [label.slice(0, cut) + "-", label.slice(cut)] : [label];
    let size = wide ? 110 : 76;
    const font = (n: number) => `700 ${n}px "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif`;
    ctx.font = font(size);
    while (size > 22 && lines.some((l) => ctx.measureText(l).width > w - 44)) { size -= 4; ctx.font = font(size); }
    lines.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.1));
  }, wide ? 512 : 256, wide ? 224 : 256, [label, tone, wide]);
  return <meshBasicMaterial map={tex} transparent alphaTest={0.35} toneMapped={false} />;
}

function Thing({ p, item, nudge, onTap, calm, many }: { p: Placed; item: KitItem; nudge: number; onTap?: () => void; calm: boolean; many: boolean }) {
  const face = useFaceCamera();
  const body = useRef<THREE.Group>(null);
  const at = useRef<THREE.Vector3 | null>(null);
  const scale = useRef(p.size);
  const shake = useRef({ seen: nudge, t: 1 });
  const thing = item.thing ? kitThingById(item.thing) : undefined;
  useFrame((_, dt) => {
    const g = face.current, b = body.current;
    if (!g || !b) return;
    const target = new THREE.Vector3(p.x, p.y, p.z);
    if (!at.current) at.current = target.clone();
    const k = calm ? 1 : 1 - Math.exp(-7 * dt);
    at.current.lerp(target, k);
    scale.current += (p.size - scale.current) * k;
    if (shake.current.seen !== nudge) { shake.current = { seen: nudge, t: 0 }; }
    shake.current.t = Math.min(1, shake.current.t + dt / 0.45);
    const s = p.big && !calm && shake.current.t < 1 ? Math.sin(shake.current.t * Math.PI * 6) * 0.05 * (1 - shake.current.t) : 0;
    // A slow breath on the thing being asked about, so the eye goes to it.
    const bob = p.big && !calm ? Math.sin(performance.now() / 420) * 0.012 : 0;
    g.position.set(at.current.x + s, at.current.y + bob, at.current.z);
    b.scale.setScalar(scale.current);
    g.visible = !p.hidden;
  });
  return (
    <group ref={face}>
      <group ref={body}>
        <mesh position={[0, 0.5, 0]} onPointerDown={onTap ? (e) => { e.stopPropagation(); onTap(); } : undefined}>
          <planeGeometry args={[1, 1]} />
          {thing ? <Picture url={spriteFor(thing)} dim={p.dim} /> : many ? <CounterMaterial dim={p.dim} /> : <CardMaterial label={item.label} />}
        </mesh>
      </group>
    </group>
  );
}

function MatDisc({ m, i, group }: { m: Mat; i: number; group: "mat" | "basket" | "bin" }) {
  const face = useFaceCamera();
  const tone = m.pile ? "#fff8ea" : MATS[i % MATS.length];
  return (
    <group position={[m.x, 0.004, m.z]}>
      {group === "mat" || m.pile ? (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[m.r, 40]} /><meshStandardMaterial color={tone} roughness={0.9} /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}><ringGeometry args={[m.r * 0.86, m.r * 0.93, 40]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.7} /></mesh>
        </>
      ) : group === "basket" ? (
        // A woven basket: a low open bowl with a thick rim and a coloured cloth inside, so groups still tell apart by colour.
        <>
          <mesh position={[0, 0.035, 0]}><cylinderGeometry args={[m.r, m.r * 0.82, 0.07, 28, 1, true]} /><meshStandardMaterial color="#b07a3f" roughness={0.95} side={THREE.DoubleSide} /></mesh>
          <mesh position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[m.r, 0.016, 8, 32]} /><meshStandardMaterial color="#8a5a2b" roughness={0.9} /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}><circleGeometry args={[m.r * 0.82, 28]} /><meshStandardMaterial color={tone} roughness={0.9} /></mesh>
        </>
      ) : (
        // A sample bin on the rover tray: a square metal tray with a coloured band.
        <>
          <mesh position={[0, 0.03, 0]}><boxGeometry args={[m.r * 1.8, 0.06, m.r * 1.5]} /><meshStandardMaterial color="#8d97a3" metalness={0.4} roughness={0.5} /></mesh>
          <mesh position={[0, 0.062, 0]}><boxGeometry args={[m.r * 1.62, 0.006, m.r * 1.32]} /><meshStandardMaterial color={tone} roughness={0.8} /></mesh>
        </>
      )}
      {m.label && (
        // A standing name sign behind the mat, so the group's name is read like a label on a shelf.
        <group position={[0, 0, -m.r * 0.75]}>
          <group ref={face}>
            <mesh position={[0, 0.3, 0]} scale={[0.62, 0.62, 1]}><planeGeometry args={[1, 224 / 512]} /><CardMaterial label={m.label} tone="#fff8ea" wide /></mesh>
          </group>
        </group>
      )}
    </group>
  );
}

function Things({ spec, kit, calm, group, top }: { spec: KitSpec; kit: { counted: number; dealt: number; placed: number[]; nudge: number }; calm: boolean; group: "mat" | "basket" | "bin"; top: number }) {
  const { things, mats } = useMemo(() => layoutKit(spec, kit), [spec, kit.counted, kit.dealt, kit.placed]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = spec.move === "sort" ? spec.items : [spec.item];
  return (
    <group position={[0, top + 0.031, 0]}>
      {mats.map((m, i) => <MatDisc key={m.key} m={m} i={mats[0]?.pile ? i - 1 : i} group={group} />)}
      {things.map((p) => (
        <Suspense key={p.key} fallback={null}>
          <Thing p={p} item={items[p.itemIndex]} nudge={kit.nudge} calm={calm} many={spec.move !== "sort"} onTap={spec.move === "count" ? () => session.kitTap() : spec.move === "share" ? () => session.kitDeal() : undefined} />
        </Suspense>
      ))}
    </group>
  );
}

/** The station's place in the current world (registry `station`), standing on that world's ground. */
export function stationOf(world: string): (Station & { y: number }) | null {
  const def = world in WORLDS ? WORLDS[world as keyof typeof WORLDS] : null;
  const st = def?.station;
  if (!st) return null;
  const g = WORLD_GROUND[def!.id];
  if (!g) return { ...st, y: 0 };
  // On uneven ground stand at the LOWEST corner: the legs on higher ground go a little into the dust instead of hanging in the air.
  const hx = TABLE.w / 2, hz = TABLE.d / 2;
  return { ...st, y: Math.min(g(st.x, st.z), g(st.x - hx, st.z - hz), g(st.x + hx, st.z - hz), g(st.x - hx, st.z + hz), g(st.x + hx, st.z + hz)) };
}

/** A market counter has a striped cloth hanging at the front, so it reads as a stall at a glance. */
function StallCloth() {
  const tex = useCanvasTexture((ctx, w, h) => {
    for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? "#fff6e6" : "#e4573d"; ctx.fillRect((i * w) / 12, 0, w / 12 + 1, h); }
    ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(0, h - 6, w, 6);
  }, 256, 64, []);
  return <mesh position={[0, TABLE.top - 0.12, TABLE.d / 2 + 0.006]}><planeGeometry args={[TABLE.w + 0.02, 0.24]} /><meshStandardMaterial map={tex} roughness={0.95} /></mesh>;
}

export default function KitTable({ calm }: { calm: boolean }) {
  const kit = useSession((s) => s.kit);
  const world = useSession((s) => s.world);
  const transit = useSession((s) => s.transit);
  const st = stationOf(world);
  if (!kit || !st || transit) return null;
  const look = LOOK[st.look];
  const top = TABLE.top; // same height everywhere, so the camera frames every world's station the same way
  const legX = TABLE.w / 2 - 0.12, legZ = TABLE.d / 2 - 0.1;
  return (
    <group position={[st.x, st.y, st.z]} name="show_table">
      <ContactShadow position={[0, 0.005, 0]} size={[TABLE.w + 0.5, TABLE.d + 0.5]} />
      <mesh position={[0, top, 0]} castShadow receiveShadow><boxGeometry args={[TABLE.w, 0.06, TABLE.d]} /><meshStandardMaterial color={look.top} roughness={st.look === "rover" ? 0.45 : 0.75} metalness={st.look === "rover" ? 0.35 : 0} /></mesh>
      {st.look === "rover" && <mesh position={[0, top + 0.035, TABLE.d / 2 - 0.01]}><boxGeometry args={[TABLE.w, 0.02, 0.02]} /><meshStandardMaterial color="#ffb627" /></mesh>}
      {[[-legX, -legZ], [legX, -legZ], [-legX, legZ], [legX, legZ]].map(([x, z], i) => (
        <mesh key={i} position={[x, top / 2 - 0.015, z]} castShadow><boxGeometry args={[0.07, top - 0.03, 0.07]} /><meshStandardMaterial color={look.leg} roughness={0.85} /></mesh>
      ))}
      {st.look === "stall" && <StallCloth />}
      <Things key={kit.id} spec={kit.spec} kit={kit} calm={calm} group={look.group} top={top} />
    </group>
  );
}
