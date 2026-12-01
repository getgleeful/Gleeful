"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { eraById, SLOT_NAMES, type Era } from "@/lib/story/eras";
import { SETTINGS } from "@/lib/scene/frame";
import { propOf } from "@/lib/story/eras";
import { ERA_MIN_FPS } from "@/lib/story/eraGate";
import { WORLDS } from "@/lib/worlds/registry";
import { actors } from "./TeacherActor";
import { fx, TEST_HOOKS } from "./shared";
import { blockEra, buildProp, eraStatus, loadInfo, releaseEra, type PropInstance } from "./eraLoad";

/**
 * The time-travel scene (docs/TIME_TRAVEL.md step 3 + the warp of step 4): ONE group inside the existing Stage canvas, far off to
 * the side (fx.eraX), shown only while the store's `eraStage` names an era. Leo is `place()`d on the era ground; the camera is
 * CameraRig's era branch (wide / medium / close presets). Everything drawn is a file from the manifest or a shape from the fixed
 * kit; ids come from the validated store record. Props arrive per beat (pop / rise / fade), earlier ones stay. Leaving (or a
 * failure: fps below 22, context lost) disposes every prop and file, and the page falls back to the cards it always had.
 * Reduced motion (founder, 1 Dec): no streaks and no prop animation; a short colour dip, then a still 3D frame per beat.
 * Budget per era: <= 5 props + ground + sky + <= 6 blob shadows = 13 draw calls (+1 while the warp streaks show); no shadow maps.
 */
type Phase = "idle" | "in" | "on" | "out";
interface Live { x: number; z: number; inst: PropInstance; t0: number; enter: "pop" | "rise" | "fade"; base: number; blob?: THREE.Mesh }
const WARP_MS = 1600, WARP_QUICK_MS = 800, WARP_REDUCED_MS = 450;
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const backOut = (t: number) => { const c = 1.9, x = Math.min(1, Math.max(0, t)) - 1; return 1 + (c + 1) * x * x * x + c * x * x; };
const ENTER_MS = { pop: 380, rise: 650, fade: 550 } as const;
const STREAKS = 56;

function groundTexture(ground: string, sky: string) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, ground); r.addColorStop(0.5, ground); r.addColorStop(0.97, sky); r.addColorStop(1, sky);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Vertical sky: the horizon colour (matches the ground's edge), a light haze just above it, a pale blue overhead. One 4x128 canvas, one draw call. */
function skyTexture(horizon: string) {
  const c = document.createElement("canvas"); c.width = 4; c.height = 128;
  const g = c.getContext("2d")!;
  const haze = new THREE.Color(horizon).lerp(new THREE.Color("#ffffff"), 0.4).getStyle();
  const top = new THREE.Color(horizon).lerp(new THREE.Color("#8fc6ec"), 0.8).getStyle();
  const r = g.createLinearGradient(0, 0, 0, 128); // canvas y 0 = zenith (sphere v = 1), y 64 = horizon
  r.addColorStop(0, top); r.addColorStop(0.32, top); r.addColorStop(0.46, haze); r.addColorStop(0.5, horizon); r.addColorStop(1, horizon);
  g.fillStyle = r; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function blobTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(40,25,10,0.5)"); r.addColorStop(0.6, "rgba(40,25,10,0.22)"); r.addColorStop(1, "rgba(40,25,10,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function EraScene({ reducedMotion }: { reducedMotion: boolean }) {
  const { camera, scene, gl } = useThree();
  const kit = useMemo(() => {
    const root = new THREE.Group(); root.name = "era_scene"; root.visible = false;
    const groundGeo = new THREE.CircleGeometry(34, 48).rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshBasicMaterial({ map: groundTexture("#d2a766", "#f6dcae") });
    const ground = new THREE.Mesh(groundGeo, groundMat); ground.position.y = -0.002; ground.name = "era_ground";
    const bt = blobTexture();
    const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const blobMat = new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const leoBlob = new THREE.Mesh(blobGeo, blobMat); leoBlob.scale.set(1.5, 1, 1.1); leoBlob.position.y = 0.01;
    const props = new THREE.Group();
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTexture("#f6dcae"), side: THREE.BackSide, depthWrite: false, fog: false });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 16, 10), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; sky.name = "era_sky";
    root.add(ground, leoBlob, props);
    const sGeo = new THREE.BoxGeometry(1, 1, 1);
    const sMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, fog: false });
    const streaks = new THREE.InstancedMesh(sGeo, sMat, STREAKS); streaks.visible = false; streaks.frustumCulled = false; streaks.matrixAutoUpdate = false; streaks.renderOrder = 50;
    const seeds = Array.from({ length: STREAKS }, (_, i) => ({ a: (i * 2.399963) % (Math.PI * 2), r: 0.45 + ((i * 0.6180339) % 1) * 2.4, q: (i * 0.381966) % 1 }));
    return { root, sky, skyMat, ground, groundMat, bt, blobGeo, blobMat, leoBlob, props, streaks, sGeo, sMat, seeds };
  }, []);
  const S = useRef({
    phase: "idle" as Phase, t0: 0, dur: 0, swapped: false, era: null as Era | null, quick: false, key: -1,
    live: new Map<string, Live>(), enterAt: 0, measure: null as null | { t: number; n: number }, lastCam: "medium", fps: 0, snapNext: false,
  });
  const want = useRef(useSession.getState().eraStage);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q0 = useMemo(() => new THREE.Quaternion(), []);
  const v0 = useMemo(() => new THREE.Vector3(), []);
  const v1 = useMemo(() => new THREE.Vector3(), []);
  const force = useMemo(() => TEST_HOOKS && /[?&]era=on(&|$)/.test(window.location.search), []);

  useEffect(() => {
    kit.root.position.set(fx.eraX, 0, 0);
    scene.add(kit.root, kit.streaks);
    kit.root.add(kit.sky);
    const off = useSession.subscribe((s) => { want.current = s.eraStage; });
    // A lost WebGL context ends the scene for this session (the page keeps its cards).
    const lost = () => { blockEra(); session.tasteEra(null); };
    gl.domElement.addEventListener("webglcontextlost", lost);
    return () => {
      off(); gl.domElement.removeEventListener("webglcontextlost", lost);
      clearProps(); leave(true);
      scene.remove(kit.root, kit.streaks);
      kit.skyMat.map?.dispose(); kit.skyMat.dispose(); kit.sky.geometry.dispose(); kit.groundMat.map?.dispose(); kit.groundMat.dispose(); kit.ground.geometry.dispose(); kit.bt.dispose(); kit.blobGeo.dispose(); kit.blobMat.dispose(); kit.sGeo.dispose(); kit.sMat.dispose(); kit.streaks.dispose();
      fx.eraOn = false; fx.sky = null; fx.warp = 0; fx.warpFlash = 0; fx.eraInset = 0;
      releaseEra();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function clearProps() {
    const s = S.current;
    for (const l of s.live.values()) { kit.props.remove(l.inst.root); if (l.blob) kit.props.remove(l.blob); disposeInstance(l.inst); }
    s.live.clear();
  }
  /** Files stay in the era cache (released with the era); kit shapes own their geometry and material. */
  function disposeInstance(i: PropInstance) { if (i.kind === "prim") i.root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); for (const m of i.mats) if (i.kind === "prim") m.dispose(); }

  function leave(hard: boolean) {
    fx.eraOn = false; fx.sky = null; fx.warp = 0; fx.warpFlash = 0; fx.eraSnap = true;
    kit.root.visible = false; kit.streaks.visible = false;
    clearProps();
    if (hard) return;
  }

  function placeLeo(x: number, z: number) {
    const t = useSession.getState().teacher;
    const a = t ? actors[t] : undefined;
    if (a) a.animator.place(x, z);
  }

  function enterWorld(era: Era) {
    const set = SETTINGS[era.setting];
    kit.groundMat.map?.dispose();
    kit.groundMat.map = groundTexture(set.ground, set.sky); kit.groundMat.needsUpdate = true;
    kit.skyMat.map?.dispose(); kit.skyMat.map = skyTexture(set.sky); kit.skyMat.needsUpdate = true;
    kit.root.position.set(fx.eraX, 0, 0);
    kit.root.visible = true;
    fx.sky = set.sky; fx.eraOn = true; fx.eraSnap = true;
    placeLeo(fx.eraX, 0);
  }

  function syncProps(era: Era, ids: readonly string[], now: number, reduced: boolean) {
    const s = S.current;
    for (const [id, l] of s.live) if (!ids.includes(id)) { kit.props.remove(l.inst.root); if (l.blob) kit.props.remove(l.blob); disposeInstance(l.inst); s.live.delete(id); }
    for (const id of ids) {
      if (s.live.has(id)) continue;
      const def = propOf(era, id);
      const inst = def ? buildProp(era.id, id) : null;
      if (!def || !inst) continue;
      const [x, z, k] = era.slots[def.slot];
      inst.root.position.set(x, 0, z); // x is rescaled per frame (animateProps)
      inst.root.scale.setScalar(reduced ? k : 0.0001);
      kit.props.add(inst.root);
      let blob: THREE.Mesh | undefined;
      if (inst.height <= 3) { // big backdrops need no contact shadow
        blob = new THREE.Mesh(kit.blobGeo, kit.blobMat);
        const w = Math.max(0.7, Math.min(2.2, inst.height * 0.8)) * k;
        blob.scale.set(w, 1, w); blob.position.set(x, 0.01, z); kit.props.add(blob);
      }
      s.live.set(id, { x, z, inst, t0: reduced ? now - 10_000 : Math.max(now, s.enterAt), enter: def.enter, base: k, blob });
      if (reduced) for (const m of inst.mats) m.opacity = 1;
      else for (const m of inst.mats) m.opacity = def.enter === "pop" ? 1 : 0;
    }
  }

  function animateProps(now: number, reduced: boolean, xs: number) {
    for (const l of S.current.live.values()) {
      // A narrow (phone) screen sees little sideways: the side slots move in toward Leo, so every prop is in view.
      l.inst.root.position.x = l.x * xs; if (l.blob) l.blob.position.x = l.x * xs;
      const a = reduced ? 1 : (now - l.t0) / ENTER_MS[l.enter];
      const r = l.inst.root;
      if (a >= 1) { if (r.scale.x !== l.base) r.scale.setScalar(l.base); r.position.y = 0; if (l.blob) l.blob.visible = true; for (const m of l.inst.mats) m.opacity = 1; continue; }
      if (a < 0) { r.scale.setScalar(0.0001); if (l.blob) l.blob.visible = false; continue; }
      if (l.blob) l.blob.visible = true;
      if (l.enter === "pop") r.scale.setScalar(Math.max(0.0001, backOut(a) * l.base));
      else if (l.enter === "rise") { r.scale.setScalar(l.base); r.position.y = -l.inst.height * (1 - easeOut(a)); for (const m of l.inst.mats) m.opacity = easeOut(a); }
      else { r.scale.setScalar(l.base); for (const m of l.inst.mats) m.opacity = easeOut(a); }
    }
  }

  function streaks(t: number, w: number, reduced: boolean) {
    const on = !reduced && w > 0.02;
    kit.streaks.visible = on;
    if (!on) return;
    kit.streaks.matrix.copy(camera.matrixWorld); kit.streaks.matrixWorldNeedsUpdate = true;
    kit.sMat.opacity = 0.85 * w;
    kit.seeds.forEach((sd, i) => {
      const p = (sd.q + t * 1.7) % 1;
      const len = 1.2 + w * 5;
      v0.set(Math.cos(sd.a) * sd.r, Math.sin(sd.a) * sd.r, -(0.8 + p * 12));
      v1.set(0.012 + w * 0.02, 0.012 + w * 0.02, len);
      m4.compose(v0, q0, v1);
      kit.streaks.setMatrixAt(i, m4);
    });
    kit.streaks.instanceMatrix.needsUpdate = true;
  }

  useFrame((state, dtRaw) => {
    const s = S.current;
    const now = performance.now();
    const w = want.current;
    const reduced = reducedMotion;
    const dt = Math.min(dtRaw, 1);

    // ---- state machine
    if (s.phase === "idle" && w) {
      const era = eraById(w.era);
      if (!era || eraStatus(era.id) !== "ready") {
        session.tasteEra(null); // files not ready (or a bad id): never wait, the page shows its cards
      } else {
        s.era = era; s.quick = w.quick; s.key = w.key; s.phase = "in"; s.t0 = now; s.swapped = false;
        s.dur = reduced ? WARP_REDUCED_MS : w.quick ? WARP_QUICK_MS : WARP_MS;
        fx.warpColor = SETTINGS[era.setting].sky;
      }
    } else if (s.phase === "on" && (!w || (s.era && w.era !== s.era.id))) {
      s.phase = "out"; s.t0 = now; s.swapped = false; s.dur = reduced ? WARP_REDUCED_MS : s.quick ? WARP_QUICK_MS : WARP_MS;
      fx.warpColor = "#f3e7d3";
    }

    if (s.phase === "in" || s.phase === "out") {
      const p = THREE.MathUtils.clamp((now - s.t0) / s.dur, 0, 1);
      fx.warpFlash = (reduced ? 0.9 : 1) * smooth(0, 0.42, p) * (1 - smooth(0.58, 1, p));
      fx.warp = reduced ? 0 : Math.sin(Math.PI * p);
      if (!s.swapped && p >= 0.5 && s.phase === "in" && !want.current) { // the story ended or was interrupted before the swap: cancel, stay in the classroom
        s.phase = "idle"; s.era = null; fx.warp = 0; fx.warpFlash = 0; kit.streaks.visible = false;
      } else if (!s.swapped && p >= 0.5) {
        s.swapped = true;
        if (s.phase === "in" && s.era) { enterWorld(s.era); s.enterAt = s.t0 + s.dur * 0.82; }
        else { leave(false); placeLeo(WORLDS.classroom.spots.center[0], WORLDS.classroom.spots.center[1]); if (s.era) releaseEra(s.era.id); }
      }
      if (p >= 1) {
        fx.warp = 0; fx.warpFlash = 0;
        if (s.phase === "in") { s.phase = "on"; s.measure = force ? null : { t: 0, n: 0 }; }
        else { s.phase = "idle"; s.era = null; }
      }
    } else { fx.warp = 0; fx.warpFlash = 0; }
    if (kit.root.visible) kit.sky.position.set(camera.position.x - kit.root.position.x, 0, camera.position.z - kit.root.position.z); // the sky stays around the viewer
    streaks(state.clock.elapsedTime, fx.warp, reduced);

    // ---- while inside: props follow the store beat by beat, the camera preset follows the beat
    if ((s.phase === "on" || (s.phase === "in" && s.swapped)) && s.era && w && w.era === s.era.id) {
      syncProps(s.era, w.props, now, reduced);
      if (w.cam !== fx.eraCam) { fx.eraCam = w.cam; if (reduced) fx.eraSnap = true; } // still frames: cut, do not glide
    }
    if (s.live.size) animateProps(now, reduced, state.size.width / state.size.height < 0.9 ? 0.36 : 1);

    // ---- the 22 fps check, once per scene, after the warp. Software GL in tests (era=on) skips it.
    if (s.phase === "on" && s.measure && dtRaw < 1) {
      s.measure.t += dtRaw; s.measure.n++;
      if (s.measure.t >= 2) {
        const fps = s.measure.n / s.measure.t; s.fps = fps; s.measure = null;
        if (fps < ERA_MIN_FPS) { blockEra(); session.tasteEra(null); }
      }
    }
    void dt;
  });

  useEffect(() => {
    if (!TEST_HOOKS) return;
    (window as unknown as { __era: () => unknown }).__era = () => {
      const s = S.current;
      return { phase: s.phase, era: s.era?.id ?? null, props: [...s.live.keys()], kinds: [...s.live.values()].map((l) => `${l.inst.id}:${l.inst.kind}`), cam: fx.eraCam, on: fx.eraOn, sky: fx.sky, warp: fx.warp, inset: fx.eraInset, load: loadInfo(), fps: s.fps, status: s.era ? eraStatus(s.era.id) : null, slots: SLOT_NAMES.length };
    };
    return () => { delete (window as unknown as { __era?: unknown }).__era; };
  }, []);
  return null;
}
