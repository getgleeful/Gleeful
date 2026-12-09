"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useSession } from "@/lib/session/store";
import { ContactShadow, drawEarthTexture, fx, Highlight, registry, useCanvasTexture, useRegister } from "./shared";
import { drawVisual, storyFontsReady } from "@/lib/story/drawVisual";
import { visualById } from "@/lib/story/visuals";
import KitTable from "./KitTable";

// Warm mint classroom: sun-yellow board frame, pink rug, brand colours (kept in one place).
const PAL = { wall: "#e3f6ec", side: "#d3efe0", dado: "#8fd3b4", floor: "#f0d3a8", rug: "#ff5e8a", ring: "#ffffff", board: "#2a5a4e", frame: "#ffb627", chalk: "#fffbe8" };
/** The chalk pyramid on the landing board, in the board texture's 1024 x 512 space. Its box is 0.5 m x 0.3 m on the 2.72 m x 1.32 m board, its middle 0.21 m below the board's (CameraRig TRIP_BOARD). */
function chalkPyramid(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const bw = (0.5 / 2.72) * w, bh = (0.3 / 1.32) * h, x0 = w / 2 - bw / 2, y0 = h / 2 + (0.21 / 1.32) * h - bh / 2;
  const X = (u: number) => x0 + (u / 500) * bw, Y = (u: number) => y0 + (u / 300) * bh, k = bw / 500;
  const line = (pts: number[][], width: number, alpha: number, close = false) => {
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); if (close) ctx.closePath();
    ctx.lineWidth = width * k; ctx.globalAlpha = alpha; ctx.stroke();
  };
  ctx.save();
  ctx.strokeStyle = PAL.chalk; ctx.lineCap = "round"; ctx.lineJoin = "round";
  line([[250, 4], [496, 296], [4, 296]], 7, 1, true);
  line([[250, 4], [318, 296]], 5, 0.85);
  for (const [a, b, y] of [[196, 282, 68], [142, 298, 132], [88, 306, 196], [40, 312, 254]]) line([[a, y], [b, y]], 3.5, 0.6);
  ctx.restore();
}
/**
 * Landing: the open storybook from the field trip, lying on the desk (desk-local coordinates; world middle = CameraRig TRIP_STORYBOOK).
 * Same proportions and colours as the page's drawn book (trip/art2.tsx BookArt: 3540 x 1180), so the drawn one can hand over to this one.
 */
function Storybook() {
  const W = 0.5, D = W / 3, u = W / 3540; // metres per art unit
  const tex = useCanvasTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#1B2A5E"); g.addColorStop(1, "#0A1130");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1D4E55"; ctx.beginPath(); ctx.moveTo(0, h * 0.8); ctx.quadraticCurveTo(w * 0.3, h * 0.7, w * 0.6, h * 0.8); ctx.quadraticCurveTo(w * 0.8, h * 0.84, w, h * 0.78); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    ctx.fillStyle = "#F6EED2"; ctx.beginPath(); ctx.arc(w * 0.76, h * 0.21, h * 0.08, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#E2793A"; ctx.fillRect(w * 0.5, h * 0.74, w * 0.07, h * 0.05); ctx.fillStyle = "#B98350"; ctx.fillRect(w * 0.64, h * 0.75, w * 0.07, h * 0.045);
  }, 256, 160, []);
  return (
    <group position={[-0.12, 0.811, 0.13]}>
      <mesh position={[0, 0.006, 0]} castShadow><boxGeometry args={[W, 0.012, D]} /><meshStandardMaterial color="#e76f51" roughness={0.8} /></mesh>
      <mesh position={[-880 * u, 0.0135, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1720 * u, 1120 * u]} /><meshStandardMaterial color="#fbf4e6" roughness={0.95} /></mesh>
      <mesh position={[880 * u, 0.0135, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1720 * u, 1120 * u]} /><meshStandardMaterial color="#fff8ea" roughness={0.95} /></mesh>
      <mesh position={[880 * u, 0.0142, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1600 * u, 1000 * u]} /><meshStandardMaterial map={tex} roughness={0.95} /></mesh>
    </group>
  );
}
function Board() {
  const raw = useSession((s) => s.boardText);
  /** While a story visual hangs on the left half of the board, the chalk title moves to the right half. */
  const shifted = useSession((s) => !!s.storyVisual);
  const ref = useRegister("board");
  /** Landing: the field trip's camera moves right up to the board, so the texture is twice as sharp there and carries the chalk pyramid
   *  (the same lines as the page's drawn one, trip/art.tsx CHALK) and the trip's first question while nothing else is written. */
  const trip = fx.startFrame === "landing";
  const text = trip && raw === "Ask me a question!" ? "How were the pyramids built?" : raw;
  /** The camera's approach wipes the question off (8 steps of chalk, from the scroll position), so only the drawing is left when the board fills the view. */
  const [wipe, setWipe] = useState(0);
  const wipeNow = useRef(0);
  useFrame(() => {
    if (!trip) return;
    const t = Math.min(1, Math.max(0, (fx.tripDolly - 0.28) / 0.42)), n = Math.round(t * t * (3 - 2 * t) * 8);
    if (n !== wipeNow.current) { wipeNow.current = n; setWipe(n); }
  });
  const tex = useCanvasTexture((ctx, W, H) => {
    const w = 1024, h = 512;
    ctx.setTransform(W / w, 0, 0, H / h, 0, 0);
    ctx.fillStyle = PAL.board;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 97) % w, (i * 53) % h, 120, 3);
    ctx.fillStyle = PAL.chalk;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const font = (n: number) => `600 ${n}px "Comic Sans MS", "Chalkboard SE", "Segoe Print", sans-serif`;
    // Wrap onto up to two lines, then shrink to fit (canvas text only, never HTML).
    // Text sits in the upper part of the board and in a narrower column, so it stays
    // readable above the teacher's head and inside a narrow phone frame.
    const maxW = shifted ? w * 0.4 : w * 0.66, top = trip && !shifted ? h * 0.24 : h * 0.3, cx = shifted ? w * 0.755 : w / 2;
    let size = 92;
    let lines = [text];
    const fits = () => lines.every((l) => ctx.measureText(l).width <= maxW) && lines.length * size * 1.15 <= h * (trip && !shifted ? 0.4 : 0.6);
    ctx.font = font(size);
    while (!fits() && size > 30) {
      const words = text.split(" ");
      if (words.length > 1 && ctx.measureText(text).width > maxW) {
        let best = 1, bestW = Infinity;
        for (let i = 1; i < words.length; i++) {
          const m = Math.max(ctx.measureText(words.slice(0, i).join(" ")).width, ctx.measureText(words.slice(i).join(" ")).width);
          if (m < bestW) { bestW = m; best = i; }
        }
        lines = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
      }
      if (fits()) break;
      size -= 6;
      ctx.font = font(size);
    }
    ctx.globalAlpha = 1 - wipe / 8;
    lines.forEach((l, i) => ctx.fillText(l, cx, top + (i - (lines.length - 1) / 2) * size * 1.15));
    ctx.globalAlpha = 1;
    if (trip && !shifted) chalkPyramid(ctx, w, h);
  }, trip ? 2048 : 1024, trip ? 1024 : 512, [text, shifted, trip, wipe]);
  return (
    <group ref={ref} position={[0.25, 2.12, -2.94]}>
      <mesh position={[0, 0, -0.02]} castShadow>
        <boxGeometry args={[2.9, 1.5, 0.06]} />
        <meshStandardMaterial color={PAL.frame} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.012]}>
        <planeGeometry args={[2.72, 1.32]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.78, 0.06]}>
        <boxGeometry args={[2.9, 0.05, 0.12]} />
        <meshStandardMaterial color="#a57a4d" roughness={0.7} />
      </mesh>
      <Highlight name="board" radius={0.9} mute={() => !!useSession.getState().storyVisual} />
    </group>
  );
}

/**
 * The story visual: a simplified pretend flag (or a card) hung on a short pole on the left half of the board, waving gently.
 * Drawn on-device from our own tables (src/lib/story); nothing is loaded. Each beat comes in with a short ease-out (fade, a
 * small rise and grow, 220 ms) while the last picture fades out behind it (180 ms, ~20% shorter). Reduced motion: no waving,
 * no rise or grow, fades only. Narrow screens (< 900 px wide) show the picture as a framed panel in the page instead
 * (StoryFlat.tsx), because the board is small there, so the cloth is hidden.
 */
const CLOTH_W = 1.3, CLOTH_H = 0.867, SEG_X = 22, SEG_Y = 12, IN_S = 0.22, OUT_S = 0.18;
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
function StoryVisual({ calm }: { calm: boolean }) {
  const sv = useSession((s) => s.storyVisual);
  /** Phone shape: the camera shows less of the wall and follows the tutor, so the picture sits nearer the middle and a little smaller. */
  const portrait = useThree((s) => s.size.width / s.size.height < 0.9);
  const narrow = useThree((s) => s.size.width < 900);
  const group = useRef<THREE.Group>(null);
  const front = useRef<THREE.Mesh>(null), back = useRef<THREE.Mesh>(null);
  const since = useRef(0);
  const [fontTick, setFontTick] = useState(0);
  useEffect(() => { let on = true; void storyFontsReady().then(() => { if (on) setFontTick((n) => n + 1); }); return () => { on = false; }; }, []);
  const geo = useMemo(() => new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, SEG_X, SEG_Y), []);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array as ArrayLike<number>), [geo]);
  /** Two textures: the one showing now, and the one before it (fading out behind). They swap roles on each new beat. */
  const pair = useMemo(() => [0, 1].map(() => { const c = document.createElement("canvas"); c.width = 768; c.height = 512; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }), []);
  const cur = useRef(0);
  const hadPrev = useRef(false);
  useEffect(() => {
    if (!sv) { hadPrev.current = false; return; }
    cur.current = 1 - cur.current;
    const t = pair[cur.current], ctx = (t.image as HTMLCanvasElement).getContext("2d");
    if (ctx) { drawVisual(ctx, 768, 512, sv.visual, sv.card); t.needsUpdate = true; }
    since.current = performance.now();
    const f = front.current, bk = back.current;
    if (f && bk) {
      (bk.material as THREE.MeshStandardMaterial).map = pair[1 - cur.current];
      (f.material as THREE.MeshStandardMaterial).map = t;
      (bk.material as THREE.MeshStandardMaterial).needsUpdate = (f.material as THREE.MeshStandardMaterial).needsUpdate = true;
      bk.visible = hadPrev.current; // the first beat has nothing to fade out
    }
    hadPrev.current = true;
  }, [sv?.key, pair]); // eslint-disable-line react-hooks/exhaustive-deps
  // The display font arrived after the first drawing: redraw the current picture once (same key, no new entrance).
  useEffect(() => {
    if (!sv || !fontTick) return;
    const t = pair[cur.current], ctx = (t.image as HTMLCanvasElement).getContext("2d");
    if (ctx) { drawVisual(ctx, 768, 512, sv.visual, sv.card); t.needsUpdate = true; }
  }, [fontTick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { geo.dispose(); pair.forEach((t) => t.dispose()); }, [geo, pair]);
  useFrame(({ clock }) => {
    const f = front.current, bk = back.current, g = group.current;
    if (!f || !bk || !g) return;
    const age = (performance.now() - since.current) / 1000;
    const kIn = easeOut(age / IN_S), kOut = Math.min(1, age / OUT_S);
    (f.material as THREE.MeshStandardMaterial).opacity = kIn;
    (bk.material as THREE.MeshStandardMaterial).opacity = 1 - kOut;
    if (bk.visible && kOut >= 1) bk.visible = false;
    const s0 = portrait ? 0.85 : 1;
    // Entrance: rise 4 cm and grow from 94% (ease-out). Reduced motion: no movement, the fade alone.
    f.scale.setScalar(calm ? 1 : 0.94 + 0.06 * kIn);
    f.position.y = calm ? 0 : -0.04 * (1 - kIn);
    g.scale.setScalar(s0);
    if (calm) return; // static cloth
    const t = clock.elapsedTime, pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3], by = base[i * 3 + 1];
      const u = (bx + CLOTH_W / 2) / CLOTH_W; // 0 at the pole, 1 at the free edge
      pos.setZ(i, u * (0.07 * Math.sin(u * 7 - t * 2.6 + by * 2.2) + 0.025 * Math.sin(u * 13 - t * 4.1)));
      pos.setY(i, by - u * u * 0.025 * (1 + Math.sin(u * 7 - t * 2.6)));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  });
  const def = visualById(sv?.visual);
  return (
    <group ref={group} position={[portrait ? -0.12 : -0.4, 2.1, -2.8]} visible={!!sv && !narrow} name={def?.id ?? "story_visual"}>
      <mesh ref={back} geometry={geo} position={[0, 0, -0.004]} renderOrder={1} visible={false}>
        <meshStandardMaterial map={pair[1]} roughness={0.85} side={THREE.DoubleSide} transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={front} geometry={geo} castShadow renderOrder={2}>
        <meshStandardMaterial map={pair[0]} roughness={0.85} side={THREE.DoubleSide} transparent opacity={0} />
      </mesh>
      {/* the pole: a thin rod with a gold ball on top, standing at the cloth's left edge */}
      <mesh position={[-CLOTH_W / 2 - 0.02, -0.04, 0.01]}><cylinderGeometry args={[0.018, 0.018, CLOTH_H + 0.42, 10]} /><meshStandardMaterial color="#8a6a48" roughness={0.7} /></mesh>
      <mesh position={[-CLOTH_W / 2 - 0.02, CLOTH_H / 2 + 0.2, 0.01]}><sphereGeometry args={[0.04, 14, 10]} /><meshStandardMaterial color="#ffb627" roughness={0.4} /></mesh>
    </group>
  );
}

function MarsGlobe() {
  const ref = useRegister("mars_globe");
  const ball = useRef<THREE.Mesh>(null);
  const tex = useCanvasTexture(drawEarthTexture, 512, 256, []);
  useFrame((_, dt) => { if (ball.current) ball.current.rotation.y += dt * 0.25; });
  return (
    <group ref={ref} position={fx.startFrame === "landing" ? [2.16, 1.07, -1.4] : [1.75, 1.07, -1.25]}>{/* landing: the globe stands at the back corner of the desk, clear of the storybook */}
      <mesh ref={ball} castShadow>
        <sphereGeometry args={[0.19, 40, 28]} />
        <meshStandardMaterial map={tex} roughness={0.6} />
      </mesh>
      <mesh position={[0, -0.215, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.06, 10]} />
        <meshStandardMaterial color="#3b3b44" />
      </mesh>
      <mesh position={[0, -0.25, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.11, 0.025, 20]} />
        <meshStandardMaterial color="#3b3b44" />
      </mesh>
      <Highlight name="mars_globe" radius={0.27} />
    </group>
  );
}

function Bookshelf() {
  const ref = useRegister("bookshelf");
  const books = useMemo(() => {
    const colors = ["#e76f51", "#2a9d8f", "#e9c46a", "#457b9d", "#f4a261", "#8ab17d", "#b56576"];
    const out: { x: number; y: number; h: number; w: number; c: string }[] = [];
    for (let row = 0; row < 3; row++) {
      let x = -0.4;
      for (let i = 0; x < 0.36; i++) {
        const w = 0.045 + ((i * 7 + row * 3) % 4) * 0.012;
        out.push({ x: x + w / 2, y: -0.42 + row * 0.42, h: 0.24 + ((i * 5 + row) % 3) * 0.03, w, c: colors[(i + row * 2) % colors.length] });
        x += w + 0.006;
      }
    }
    return out;
  }, []);
  return (
    <group ref={ref} position={[-2.45, 0.75, -2.85]}>
      <mesh castShadow position={[0, 0, -0.02]}>
        <boxGeometry args={[0.95, 1.5, 0.3]} />
        <meshStandardMaterial color="#c9a274" roughness={0.8} />
      </mesh>
      {[-0.6, -0.18, 0.24].map((y) => (
        <mesh key={y} position={[0, y + 0.19, 0.02]}>
          <boxGeometry args={[0.86, 0.36, 0.25]} />
          <meshStandardMaterial color="#8a6a48" roughness={0.9} />
        </mesh>
      ))}
      {books.map((b, i) => (
        <mesh key={i} position={[b.x, b.y + b.h / 2 - 0.14, 0.08]}>
          <boxGeometry args={[b.w, b.h, 0.17]} />
          <meshStandardMaterial color={b.c} roughness={0.85} />
        </mesh>
      ))}
      {/* plinth so the base visibly meets the floor, and a soft contact shadow */}
      <mesh position={[0, -0.72, 0.02]}>
        <boxGeometry args={[0.99, 0.06, 0.34]} />
        <meshStandardMaterial color="#8a6a48" roughness={0.9} />
      </mesh>
      <ContactShadow position={[0.05, -0.745, 0.1]} size={[1.5, 0.8]} />
      <Highlight name="bookshelf" radius={0.75} />
    </group>
  );
}

function Window({ x, register }: { x: number; register?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useEffect(() => {
    const o = ref.current;
    if (register && o) registry.set("window", o);
    return () => { if (register && registry.get("window") === o) registry.delete("window"); };
  }, [register]);
  return (
    <group ref={ref} position={[x, 1.75, 0.03]}>
      <mesh>
        <planeGeometry args={[0.95, 1.3]} />
        <meshBasicMaterial color="#bfe6f5" />
      </mesh>
      <mesh position={[0, -0.25, 0.001]}>
        <planeGeometry args={[0.95, 0.5]} />
        <meshBasicMaterial color="#a9d99a" />
      </mesh>
      {[[0, 0, 0.05, 1.36], [0, 0, 1.01, 0.05], [-0.5, 0, 0.05, 1.36], [0.5, 0, 0.05, 1.36], [0, 0.66, 1.05, 0.05], [0, -0.66, 1.05, 0.05]].map(([px, py, w, h], i) => (
        <mesh key={i} position={[px, py, 0.02]}>
          <boxGeometry args={[w, h, 0.04]} />
          <meshStandardMaterial color="#f7f3ea" />
        </mesh>
      ))}
      {register && <Highlight name="window" radius={0.8} />}
    </group>
  );
}

/**
 * The classroom is the hub. For a space trip its walls swing open like a
 * flower and the floor drops away, leaving the teacher and the child on the
 * rug, which becomes the travel platform.
 */
export default function Classroom() {
  const calm = useMemo(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);
  const back = useRef<THREE.Group>(null);
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const floor = useRef<THREE.Group>(null);
  const all = useRef<THREE.Group>(null);
  const rug = useRef<THREE.Group>(null);
  useFrame(() => {
    const o = fx.open;
    const e = o * o * (3 - 2 * o);
    // Walls peel outward from the top, then drift away and down into the stars.
    const peel = Math.min(1, e * 1.6), away = Math.max(0, e - 0.35) / 0.65;
    if (back.current) {
      back.current.rotation.x = -peel * 0.9;
      back.current.position.set(0, -away * 7, -3 - away * 9);
      back.current.visible = e < 0.99;
    }
    if (left.current) {
      left.current.rotation.z = peel * 0.9;
      left.current.position.set(-4.5 - away * 8, -away * 6, 0);
      left.current.visible = e < 0.99;
    }
    if (right.current) {
      right.current.rotation.z = -peel * 0.9;
      right.current.position.set(4.5 + away * 8, -away * 6, 0);
      right.current.visible = e < 0.99;
    }
    if (floor.current) { floor.current.position.y = -e * e * 12; floor.current.visible = e < 0.98; }
    if (all.current) all.current.visible = fx.shown === "classroom" && !fx.eraOn; // hidden while the camera is inside a time-travel scene
    // The rug glows a little while it carries us through space.
    if (rug.current) rug.current.position.y = Math.sin(performance.now() / 700) * 0.02 * e;
  });
  return (
    <group ref={all}>
      <group ref={floor}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[12, 10]} />
          <meshStandardMaterial color={PAL.floor} roughness={0.85} />
        </mesh>
        {/* Desk */}
        <ContactShadow position={[1.75, 0.004, -1.2]} size={[1.9, 1.2]} />
        <group position={[1.75, 0, -1.25]}>
          <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.25, 0.06, 0.65]} />
            <meshStandardMaterial color="#b9895a" roughness={0.7} />
          </mesh>
          {[[-0.56, -0.27], [0.56, -0.27], [-0.56, 0.27], [0.56, 0.27]].map(([x, z], i) => (
            <mesh key={i} position={[x, 0.375, z]} castShadow>
              <boxGeometry args={[0.06, 0.75, 0.06]} />
              <meshStandardMaterial color="#8f6741" />
            </mesh>
          ))}
          {fx.startFrame === "landing" ? <Storybook /> : (
          <mesh position={[-0.35, 0.84, 0.05]} castShadow>
            <boxGeometry args={[0.28, 0.05, 0.2]} />
            <meshStandardMaterial color="#e76f51" />
          </mesh>
          )}
        </group>
        <MarsGlobe />
      </group>
      <KitTable calm={calm} />
      <group ref={rug}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.1, 0.006, -0.6]} receiveShadow>
          <circleGeometry args={[1.5, 48]} />
          <meshStandardMaterial color={PAL.rug} roughness={1} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.1, 0.007, -0.6]}>
          <ringGeometry args={[1.38, 1.46, 64]} />
          <meshStandardMaterial color={PAL.ring} roughness={1} />
        </mesh>
      </group>
      {/* Back wall, hinged at its base */}
      <group ref={back} position={[0, 0, -3]}>
        <mesh position={[0, 3, 0]}>
          <planeGeometry args={[12, 6]} />
          <meshStandardMaterial color={PAL.wall} roughness={1} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.5, 0.01]}>
          <planeGeometry args={[12, 1]} />
          <meshStandardMaterial color={PAL.dado} roughness={1} />
        </mesh>
        <group position={[0, 0, 3]}>
          <Board />
          <StoryVisual calm={calm} />
          <Bookshelf />
        </group>
        <Window x={2.75} register />
        <Window x={-1.95} />
      </group>
      <group ref={left} position={[-4.5, 0, 0]}>
        <mesh position={[0, 3, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[10, 6]} />
          <meshStandardMaterial color={PAL.side} roughness={1} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={right} position={[4.5, 0, 0]}>
        <mesh position={[0, 3, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[10, 6]} />
          <meshStandardMaterial color={PAL.side} roughness={1} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}
