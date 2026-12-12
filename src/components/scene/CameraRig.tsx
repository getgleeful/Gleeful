"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { useSession } from "@/lib/session/store";
import { footprintOf, fx } from "./shared";
import { BEHIND_TUTOR, focusShot, standBeside, type Shot } from "@/lib/scene/focus";
import { actors } from "./TeacherActor";
import { stationOf } from "./KitTable";
import { diagramOnStage } from "@/lib/kit/diagramStage";
import { CAMS, isCamId } from "@/lib/story/eras";

/**
 * Frames the teacher for landscape and portrait screens and follows gently.
 * Shots: classroom (close, warm), space (wider, the planet behind the teacher),
 * mars (a little higher and wider so the landscape reads).
 */
const pos = new THREE.Vector3(), look = new THREE.Vector3(), end = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();

/** Per-orientation value: [portrait, landscape]. */
type PL = readonly [number, number];
const pick = (v: PL, portrait: boolean) => (portrait ? v[0] : v[1]);

/** Named framing numbers per shot (metres in world space). Tweak framing here, not inline. */
const SHOT = {
  /** Start screen: teachers in front of the board; landscape-wide pushes them left of the picker card. */
  onboarding: { wideX: 0.75, x: -0.1, camY: [1.3, 1.35] as PL, camZ: [4.4, 3.4] as PL, lookY: [0.4, 1.0] as PL, lookZ: -0.85 },
  /** Landing phone start screen: the choose card is short, so the teachers come closer and stand lower (bigger, feet above the card). */
  onboardingLanding: { camZ: 3.45, lookY: 0.95 },
  /** Flight: off to the right so the planet (upper left) and the teacher are both in view. */
  space: { camX: 1.1, camY: 1.55, camZ: [5.0, 4.1] as PL, lookX: -0.9, lookY: 1.6, lookZ: -4 },
  /** Outdoor walk: camera leads from the side and a little ahead so her face shows while she talks. */
  walk: { minDistance: 0.6, ahead: [0.9, 1.3] as PL, out: [3.4, 4.4] as PL, lead: [0.5, 1.6] as PL, camY: 1.55, lookY: 1.05 },
  /** Outdoor, standing at a stop. */
  stop: { followX: 0.75, offsetX: 0.2, camY: 1.65, camZ: [4.1, 3.7] as PL, lookFollowX: 0.9, lookY: 1.05, lookZ: -1.6 },
  /** Classroom: near head height so the board's words sit clearly above her head. */
  /** Show table (src/components/scene/KitTable.tsx): higher and looking down a little, so the table top and the tutor behind it are both in view above the controls. */
  kit: { x: -0.1, tableZ: 0.55, halfWidth: 1.12, minDist: 2.5, camY: [2.05, 1.9] as PL, lookY: [0.86, 0.98] as PL, lookZ: 0.25 },
  classroom: { followX: [0.5, 0.35] as PL, camY: [1.62, 1.66] as PL, camZ: [4.1, 4.0] as PL, depthFollow: 0.35, depthOrigin: 0.8, lookFollowX: [0.85, 0.6] as PL, lookY: [1.0, 1.05] as PL },
} as const;

/** Landing stage (step 2): with the headline on the left, the landscape start screen puts the tutors right of centre (camera x, metres). */
const LANDING = { textLeftX: -0.85 } as const;

/** The classroom board's face in world space and the chalk pyramid drawn on it (Classroom.tsx `Board`): its height and the height of its middle above the board's middle, in metres. */
export const TRIP_BOARD = { x: 0.25, y: 2.12, z: -2.928, pyramidH: 0.3, pyramidW: 0.5, pyramidY: -0.21 } as const;

/** The open storybook on the landing's desk (Classroom.tsx `Storybook`): its middle in world space, its width (both pages), and how far the camera leans toward the visitor when it looks down at it. */
export const TRIP_STORYBOOK = { x: 1.63, y: 0.825, z: -1.12, w: 0.5, d: 0.5 / 3, tilt: 0.2 } as const;

/** Time-travel scenes: Leo is framed in the part of the canvas the page's card leaves free (fx.eraInset), with the era's wide / medium / close preset. */
const ERA_FOV: PL = [54, 38];

export default function CameraRig({ reducedMotion }: { reducedMotion: boolean }) {
  const { camera, size } = useThree();
  const inset = useRef(0);
  const lookAt = useRef(new THREE.Vector3(0, 1.2, -1));
  const lastShot = useRef(fx.shot);
  const dollied = useRef(false);
  // Looking at a thing (lib/scene/focus.ts): how far into the focus shot we are (0..1), the shot itself, and where the tutor will stand.
  const focusW = useRef(0);
  const focusTo = useRef<Shot | null>(null);
  const focusKey = useRef("");
  const focusStand = useRef<[number, number] | null>(null);
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    const portrait = size.width / size.height < 0.9;
    const s = useSession.getState();
    let st: ReturnType<typeof stationOf> = null;
    const onboarding = s.status === "disconnected";
    const era = fx.eraOn;
    let fov = era ? pick(ERA_FOV, portrait) + fx.warp * 9 : portrait ? 60 : fx.shot === "space" ? 46 : 42; // the warp punches the field of view
    const baseFov = fov;
    // The lens zooms on a far thing the lesson is looking at (set further down, used next frame: one frame late is invisible).
    if (focusW.current > 0.001 && focusTo.current) fov = baseFov + (Math.min(baseFov, focusTo.current.fov) - baseFov) * focusW.current;
    if (fx.warp > 0.001 || Math.abs(cam.fov - fov) > 0.05) { cam.fov = fx.warp > 0.001 || fx.eraSnap ? fov : cam.fov + (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
    // The page's card covers the bottom of the canvas: shift the projection so the era shot is centred in what is left above it.
    inset.current += ((era ? fx.eraInset - fx.eraTop : 0) - inset.current) * (reducedMotion || fx.eraSnap ? 1 : Math.min(1, dt * 4));
    if (Math.abs(inset.current) > 0.002) { cam.setViewOffset(size.width, size.height, 0, Math.round(inset.current * size.height * 0.5), size.width, size.height); }
    else if (cam.view) { cam.clearViewOffset(); }

    const t = s.teacher ? actors[s.teacher]?.rig.root.position : undefined;
    const tx = !onboarding && t ? t.x : -0.1;
    const tz = !onboarding && t ? t.z : -0.85;
    const ty = !onboarding && t ? t.y : 0;
    if (era) {
      const [dist, lookY] = CAMS[isCamId(fx.eraCam) ? fx.eraCam : "medium"][portrait ? 0 : 1];
      const aspect = size.width / size.height;
      // Landscape: Leo on the left third of the free area, the props to his right. Portrait: Leo in the middle, large.
      const third = portrait ? 0 : Math.tan((pick(ERA_FOV, portrait) * Math.PI) / 360) * dist * aspect * 0.34;
      const x0 = t ? t.x : fx.eraX, z0 = t ? t.z : 0;
      pos.set(x0 + third, lookY + 0.28, z0 + dist);
      look.set(x0 + third, lookY, z0);
    } else if (onboarding) {
      // Landscape: teachers left of centre, picker card on the right.
      const wide = size.width >= 760 && !portrait;
      const o = SHOT.onboarding, x = wide ? (fx.landingTextLeft ? LANDING.textLeftX : o.wideX) : o.x;
      const near = portrait && fx.startFrame === "landing";
      pos.set(x, pick(o.camY, portrait), near ? SHOT.onboardingLanding.camZ : pick(o.camZ, portrait));
      look.set(x, near ? SHOT.onboardingLanding.lookY : pick(o.lookY, portrait), o.lookZ);
    } else if (fx.shot === "space") {
      const o = SHOT.space;
      pos.set(o.camX, o.camY, pick(o.camZ, portrait));
      look.set(o.lookX, o.lookY, o.lookZ);
    } else if (fx.shot === "outdoor") {
      const to = s.teacher ? actors[s.teacher]?.animator.walkTarget() : null;
      if (to && t && !s.focus && Math.hypot(to.x - tx, to.z - tz) > SHOT.walk.minDistance) { // (walking over to a thing he is showing: the focus shot frames it, no side-on walk shot)
        // Lead the walk from the front and to one side: the child sees the teacher's
        // face while she talks, and where she is going, instead of her back.
        dir.set(to.x - tx, 0, to.z - tz).normalize();
        side.set(-dir.z, 0, dir.x);
        if (side.z < 0) side.negate(); // stay on the camera's side of the path
        // Mostly from the side and a little ahead: her face turns to the child while she
        // talks, and there is room in the frame in the direction she is walking.
        const w = SHOT.walk, ahead = pick(w.ahead, portrait), out = pick(w.out, portrait), lead = pick(w.lead, portrait);
        pos.set(tx + dir.x * ahead + side.x * out, ty + w.camY, tz + dir.z * ahead + side.z * out);
        look.set(tx + dir.x * lead, ty + w.lookY, tz + dir.z * lead);
      } else {
        const o = SHOT.stop;
        pos.set(tx * o.followX + o.offsetX, ty + o.camY, tz + pick(o.camZ, portrait));
        look.set(tx * o.lookFollowX, ty + o.lookY, tz + o.lookZ);
      }
    } else if ((s.kit || (s.widget?.spec.kind === "diagram" && diagramOnStage(s.widget.spec, s.world, s))) && !s.transit && (st = stationOf(s.world))) {
      // As close as the screen's width allows with the whole station in view (a narrow phone stands further back than a wide window).
      // Same framing in every world, measured from where that world's station stands (classroom table, market counter, rover tray).
      const o = SHOT.kit;
      const half = Math.atan(Math.tan((fov * Math.PI) / 360) * (size.width / size.height));
      const dist = Math.max(o.minDist, o.halfWidth / Math.tan(half));
      pos.set(st.x, st.y + pick(o.camY, portrait), st.z + dist);
      look.set(st.x, st.y + pick(o.lookY, portrait), st.z - (o.tableZ - o.lookZ));
    } else {
      const o = SHOT.classroom;
      pos.set(tx * pick(o.followX, portrait), pick(o.camY, portrait), pick(o.camZ, portrait) + (tz + o.depthOrigin) * o.depthFollow);
      look.set(tx * pick(o.lookFollowX, portrait), pick(o.lookY, portrait), tz);
    }
    // Looking at the thing the lesson is about: in the ordinary standing shots only (not the show table, a story scene, a flight or the start screen).
    const plain = !era && !onboarding && fx.shot !== "space" && !st && !s.transit && !(s.kit || s.game);
    const fb = plain && s.focus ? footprintOf(s.focus.target) : null;
    if (fb && s.focus) {
      const key = `${s.world}:${s.focus.target}`;
      // Where he will stand is worked out once per focus (from where he is when it starts), so the shot does not drift as he walks in.
      if (key !== focusKey.current) { focusKey.current = key; focusStand.current = standBeside(fb, { x: tx, z: tz }) ?? (Math.hypot(fb.x - tx, fb.z - tz) < 2.2 && fb.lift <= 0.6 && fb.h <= 2.8 ? [tx, tz] : null); }
      focusTo.current = focusShot(fb, focusStand.current, { px: pos.x, py: pos.y, pz: pos.z, lx: look.x, ly: look.y, lz: look.z, fov: baseFov }, size.width / size.height);
    } else if (!s.focus) focusKey.current = "";
    if (!plain) focusW.current = 0; // a flight, a story scene or the show table has its own camera: no pull toward the old thing
    else focusW.current += ((fb ? 1 : 0) - focusW.current) * (reducedMotion ? 1 : Math.min(1, dt * 2.4));
    if (focusW.current > 0.001 && focusTo.current) {
      const f = focusTo.current, w = focusW.current * focusW.current * (3 - 2 * focusW.current); // ease in and out
      // While he walks over, the camera follows behind him and only then settles (it never passes through him).
      const fz = focusStand.current && fb ? Math.max(f.pz, tz + BEHIND_TUTOR) : f.pz;
      pos.set(pos.x + (f.px - pos.x) * w, pos.y + (f.py - pos.y) * w, pos.z + (fz - pos.z) * w);
      look.set(look.x + (f.lx - look.x) * w, look.y + (f.ly - look.y) * w, look.z + (f.lz - look.z) * w);
    }
    // Landing field trip: the scroll position moves the camera to the chalkboard, square on, until the chalk pyramid sits exactly where the
    // page's drawn pyramid starts (fx.tripAlign). Straight from the scroll value (no easing in time), so scrolling back retraces the path.
    const trip = fx.startFrame === "landing"; // the trip's camera paths exist on the landing only
    const dolly = trip ? fx.tripDolly : 0;
    if (dolly > 0) {
      const visible = TRIP_BOARD.pyramidH / fx.tripAlign.hFrac; // metres of board the screen shows, top to bottom
      const dist = visible / (2 * Math.tan((fov * Math.PI) / 360));
      const cy = TRIP_BOARD.y + TRIP_BOARD.pyramidY + (fx.tripAlign.cyFrac - 0.5) * visible;
      // Aim first, then push in: the camera lines up with the drawing early (so the tutors and the room slide off to the sides) and covers most of the distance late.
      const aim = 1 - Math.pow(1 - dolly, 2.2), push = Math.pow(dolly, 1.5);
      pos.set(pos.x + (TRIP_BOARD.x - pos.x) * aim, pos.y + (cy - pos.y) * aim, pos.z + (TRIP_BOARD.z + dist - pos.z) * push);
      look.set(look.x + (TRIP_BOARD.x - look.x) * aim, look.y + (cy - look.y) * aim, look.z + (TRIP_BOARD.z - look.z) * push);
    }
    // The way back: the camera starts above the storybook on the desk (the open book exactly `wf` of the screen wide, as the page's drawn book is at
    // the hand-over) and flies to the shot computed above. Straight from the scroll value.
    const back = trip && fx.tripBook.on;
    if (back) {
      const B = TRIP_STORYBOOK, t = fx.tripBook.t;
      const dist = B.w / (fx.tripBook.wf * 2 * Math.tan((fov * Math.PI) / 360) * (size.width / size.height));
      end.set(B.x, B.y + dist * Math.cos(B.tilt), B.z + dist * Math.sin(B.tilt));
      pos.lerpVectors(end, pos, t);
      end.set(B.x, B.y, B.z);
      look.lerpVectors(end, look, 1 - Math.pow(1 - t, 2)); // turn toward the room early, travel later
    }
    const tripSnap = dolly > 0 || dollied.current || back;
    dollied.current = dolly > 0 || back;
    // Snap on a world swap (hidden by the flash) so the camera never sweeps across a new world.
    const snap = (fx.shot !== lastShot.current && lastShot.current === "space") || fx.eraSnap || tripSnap;
    lastShot.current = fx.shot;
    if (fx.eraSnap) { fx.eraSnap = false; if (reducedMotion || !fx.warp) { /* a jump is fine: the flash hides it, or the still frame is meant to cut */ } }
    const k = snap ? 1 : 1 - Math.exp(-(reducedMotion ? 4 : 2.2) * dt);
    cam.position.lerp(pos, k);
    lookAt.current.lerp(look, k);
    cam.lookAt(lookAt.current);
  });
  return null;
}
