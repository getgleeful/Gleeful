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

/**
 * The show table (src/lib/kit/spec.ts): a real table in the classroom, in front of the tutor, where the things the lesson is
 * about are put out to count, share and sort. Each thing is a picture rendered from our own 3D model of it (always turned to
 * the child, so any number of them is cheap on a phone); a thing we have no model of yet is a labelled card. Positions come
 * from src/lib/kit/layout.ts. Nothing here comes from the model except validated words and small whole numbers.
 */
export const KIT_TABLE_POS: [number, number, number] = [-0.1, 0, 0.55];
const WOOD = "#c98f52", WOOD_DARK = "#9a6a3a", MATS = ["#ff5e8a", "#2a9d8f", "#ffb627", "#6c8cff", "#9b6bd6", "#f08a4b"];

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

function MatDisc({ m, i }: { m: Mat; i: number }) {
  const face = useFaceCamera();
  return (
    <group position={[m.x, 0.004, m.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[m.r, 40]} /><meshStandardMaterial color={m.pile ? "#fff8ea" : MATS[i % MATS.length]} roughness={0.9} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}><ringGeometry args={[m.r * 0.86, m.r * 0.93, 40]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.7} /></mesh>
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

function Things({ spec, kit, calm }: { spec: KitSpec; kit: { counted: number; dealt: number; placed: number[]; nudge: number }; calm: boolean }) {
  const { things, mats } = useMemo(() => layoutKit(spec, kit), [spec, kit.counted, kit.dealt, kit.placed]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = spec.move === "sort" ? spec.items : [spec.item];
  return (
    <group position={[0, TABLE.top + 0.031, 0]}>
      {mats.map((m, i) => <MatDisc key={m.key} m={m} i={mats[0]?.pile ? i - 1 : i} />)}
      {things.map((p) => (
        <Suspense key={p.key} fallback={null}>
          <Thing p={p} item={items[p.itemIndex]} nudge={kit.nudge} calm={calm} many={spec.move !== "sort"} onTap={spec.move === "count" ? () => session.kitTap() : spec.move === "share" ? () => session.kitDeal() : undefined} />
        </Suspense>
      ))}
    </group>
  );
}

export default function KitTable({ calm }: { calm: boolean }) {
  const kit = useSession((s) => s.kit);
  const world = useSession((s) => s.world);
  const transit = useSession((s) => s.transit);
  if (!kit || world !== "classroom" || transit) return null;
  const legX = TABLE.w / 2 - 0.12, legZ = TABLE.d / 2 - 0.1;
  return (
    <group position={KIT_TABLE_POS} name="show_table">
      <ContactShadow position={[0, 0.005, 0]} size={[TABLE.w + 0.5, TABLE.d + 0.5]} />
      <mesh position={[0, TABLE.top, 0]} castShadow receiveShadow><boxGeometry args={[TABLE.w, 0.06, TABLE.d]} /><meshStandardMaterial color={WOOD} roughness={0.75} /></mesh>
      {[[-legX, -legZ], [legX, -legZ], [-legX, legZ], [legX, legZ]].map(([x, z], i) => (
        <mesh key={i} position={[x, TABLE.top / 2 - 0.015, z]} castShadow><boxGeometry args={[0.07, TABLE.top - 0.03, 0.07]} /><meshStandardMaterial color={WOOD_DARK} roughness={0.85} /></mesh>
      ))}
      <Things key={kit.id} spec={kit.spec} kit={kit} calm={calm} />
    </group>
  );
}
