"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useSession } from "@/lib/session/store";
import { MAX_WEATHER_PARTICLES, WEATHER_PARTICLES, particleShare, type WeatherKind } from "@/lib/weather/spec";
import { useCanvasTexture } from "./shared";

/**
 * Pretend weather particles (src/lib/weather/spec.ts): rain and storm streaks, snowflakes, wind streaks and leaves, rising warm heat specks.
 * They live in a box IN FRONT OF THE CAMERA (the group copies the camera every frame), so they fill whatever shot is on: classroom,
 * market, Mars, any place. Fog, the hot-sun glow, the storm's darkness and lightning are a light page layer instead (WeatherVeil.tsx).
 * Draw cost is capped (WEATHER_PARTICLES, 60% on small screens, half and STILL with reduced motion). Hidden during a trip and a story picture.
 */
const BOX = { x: 4, y: 2.6, zNear: 1.4, zFar: 9 };
const rnd = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** The soft round flake / speck. */
function useDot() {
  return useCanvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.5, "rgba(255,255,255,0.7)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, 64, 64, []);
}

const STYLE: Record<WeatherKind, { line: string; lineOpacity: number; point: string; pointSize: number; pointOpacity: number; additive: boolean }> = {
  rain: { line: "#d6e8ff", lineOpacity: 0.55, point: "#fff", pointSize: 0, pointOpacity: 0, additive: false },
  storm: { line: "#cfe0f5", lineOpacity: 0.62, point: "#fff", pointSize: 0, pointOpacity: 0, additive: false },
  snow: { line: "#fff", lineOpacity: 0, point: "#ffffff", pointSize: 0.13, pointOpacity: 0.95, additive: false },
  wind: { line: "#ffffff", lineOpacity: 0.85, point: "#b9832f", pointSize: 0.22, pointOpacity: 0.95, additive: false },
  heat: { line: "#fff", lineOpacity: 0, point: "#ffdf8a", pointSize: 0.11, pointOpacity: 0.5, additive: true },
  fog: { line: "#fff", lineOpacity: 0, point: "#fff", pointSize: 0, pointOpacity: 0, additive: false },
};

function Layer({ kind, calm, fade }: { kind: WeatherKind; calm: boolean; fade: React.RefObject<number> }) {
  const width = useThree((s) => s.size.width);
  const dot = useDot();
  const st = STYLE[kind];
  const share = particleShare(width, calm);
  const cap = WEATHER_PARTICLES[kind];
  const nLines = Math.min(MAX_WEATHER_PARTICLES, Math.round(cap.lines * share));
  const nPoints = Math.min(MAX_WEATHER_PARTICLES, Math.round(cap.points * share));
  const seeds = useMemo(() => {
    const r = rnd(kind.length * 977 + 13), make = (n: number) => Array.from({ length: n }, () => ({
      x: (r() * 2 - 1) * BOX.x, y: (r() * 2 - 1) * BOX.y, z: -(BOX.zNear + r() * (BOX.zFar - BOX.zNear)), v: 0.7 + r() * 0.6, ph: r() * 6.28,
    }));
    return { lines: make(nLines), points: make(nPoints) };
  }, [kind, nLines, nPoints]);
  const lineGeo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nLines * 6), 3)); return g; }, [nLines]);
  const pointGeo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nPoints * 3), 3)); return g; }, [nPoints]);
  const lineMat = useRef<THREE.LineBasicMaterial>(null);
  const pointMat = useRef<THREE.PointsMaterial>(null);
  useEffect(() => () => { lineGeo.dispose(); pointGeo.dispose(); }, [lineGeo, pointGeo]);

  const slant = kind === "storm" ? 0.32 : 0.12, fall = kind === "storm" ? 11 : 8, len = kind === "storm" ? 0.42 : 0.3;
  const place = (dt: number, t: number) => {
    const lp = lineGeo.attributes.position as THREE.BufferAttribute, la = lp.array as Float32Array;
    seeds.lines.forEach((d, i) => {
      if (dt) {
        if (kind === "wind") { d.x += d.v * 9 * dt; if (d.x > BOX.x) d.x -= 2 * BOX.x; d.y += Math.sin(t * 1.3 + d.ph) * 0.1 * dt; }
        else { d.y -= d.v * fall * dt; d.x += d.v * fall * slant * dt; if (d.y < -BOX.y) { d.y += 2 * BOX.y; d.x -= 2 * BOX.x * 0.05; } if (d.x > BOX.x) d.x -= 2 * BOX.x; }
      }
      const o = i * 6;
      if (kind === "wind") { la[o] = d.x; la[o + 1] = d.y; la[o + 2] = d.z; la[o + 3] = d.x - 1.6 * d.v; la[o + 4] = d.y; la[o + 5] = d.z; }
      else { la[o] = d.x; la[o + 1] = d.y; la[o + 2] = d.z; la[o + 3] = d.x - slant * len; la[o + 4] = d.y + len; la[o + 5] = d.z; }
    });
    lp.needsUpdate = true;
    const pp = pointGeo.attributes.position as THREE.BufferAttribute, pa = pp.array as Float32Array;
    seeds.points.forEach((d, i) => {
      if (dt) {
        if (kind === "snow") { d.y -= d.v * 0.75 * dt; d.x += Math.sin(t * 0.9 + d.ph) * 0.35 * dt; if (d.y < -BOX.y) d.y += 2 * BOX.y; }
        else if (kind === "heat") { d.y += d.v * 0.28 * dt; d.x += Math.sin(t * 1.4 + d.ph) * 0.18 * dt; if (d.y > BOX.y) d.y -= 2 * BOX.y; }
        else if (kind === "wind") { d.x += d.v * 6.2 * dt; d.y += Math.sin(t * 2.2 + d.ph) * 0.7 * dt; if (d.x > BOX.x) d.x -= 2 * BOX.x; }
      }
      pa[i * 3] = d.x; pa[i * 3 + 1] = d.y; pa[i * 3 + 2] = d.z;
    });
    pp.needsUpdate = true;
  };
  useEffect(() => { place(0, 0); }); // first and every re-render: lay the particles out once (reduced motion keeps this still picture)
  useFrame((_, dt) => {
    const f = fade.current ?? 0;
    if (lineMat.current) lineMat.current.opacity = st.lineOpacity * f;
    if (pointMat.current) pointMat.current.opacity = st.pointOpacity * f;
    if (calm) return;
    place(Math.min(dt, 0.05), performance.now() / 1000);
  });
  return (
    <>
      {nLines > 0 && <lineSegments geometry={lineGeo} frustumCulled={false}><lineBasicMaterial ref={lineMat} color={st.line} transparent opacity={0} depthWrite={false} /></lineSegments>}
      {nPoints > 0 && <points geometry={pointGeo} frustumCulled={false}><pointsMaterial ref={pointMat} map={dot} color={st.point} size={st.pointSize} sizeAttenuation transparent opacity={0} depthWrite={false} blending={st.additive ? THREE.AdditiveBlending : THREE.NormalBlending} /></points>}
    </>
  );
}

export default function Weather({ calm }: { calm: boolean }) {
  const kind = useSession((s) => s.weather?.kind ?? null);
  const hidden = useSession((s) => !!s.transit || !!s.scene);
  const { camera } = useThree();
  const group = useRef<THREE.Group>(null);
  const fade = useRef(0);
  const [shown, setShown] = useState<WeatherKind | null>(null);
  const want = hidden ? null : kind;
  useEffect(() => { if (want && want !== shown) { fade.current = 0; setShown(want); } }, [want, shown]);
  useFrame((_, dt) => {
    const g = group.current;
    if (g) { g.position.copy(camera.position); g.quaternion.copy(camera.quaternion); }
    const target = want && want === shown ? 1 : 0;
    fade.current += (target - fade.current) * Math.min(1, dt * (target ? 1.6 : 2.6));
    if (!target && fade.current < 0.01 && shown && !want) setShown(null);
  });
  if (!shown) return null;
  return <group ref={group} name="weather"><Layer key={shown} kind={shown} calm={calm} fade={fade} /></group>;
}
