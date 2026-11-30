import * as THREE from "three";

/**
 * Face for the GLB teachers: painted states, switched by UV offset in one shader. No morph targets, no extra geometry on top of the head.
 *
 * leo.glb / mia.glb carry the eye and mouth patches of the head as their own small islands in a strip under the colour atlas
 * (scripts/blender/, docs/ARCHITECTURE.md "Face states"). The strip holds three painted states per tile: eyes open / half-lid / closed
 * (left half of the strip) and mouth closed / small open / wide open (right half). The material is cloned per rig and its fragment shader
 * offsets the texture row for fragments that sample the strip, blending between neighbouring states. One material, one draw call.
 * mesh.userData.gleefulFace (from the glTF mesh extras) says where the strip starts; files without it have no face movement.
 *
 * Honest limits: this is NOT lip sync. While speaking, the mouth opens and closes with the measured voice level (a steady flap stands in when
 * no level is available); it does not follow phonemes. Reduced motion: both stay at their neutral state (eyes open, mouth closed).
 */
export interface FaceBand { version: number; bandStart: number; rowH: number; states: number; /** Strip UVs with u below this are eye tiles, the rest mouth tiles. Default 0.5. */ eyeTileMaxU: number }

/** Place where the face is driven from (the shader uniform in the app; a plain object in tests). */
export interface FaceSink { set(eye: number, mouth: number): void; dispose(): void }

export function faceBand(mesh: THREE.Object3D): FaceBand | null {
  const f = (mesh.userData as { gleefulFace?: Partial<FaceBand> } | undefined)?.gleefulFace;
  if (!f || f.version !== 1 || f.states !== 3 || !(f.bandStart! > 0 && f.bandStart! < 1) || !(f.rowH! > 0 && f.bandStart! + f.rowH! * 3 <= 1.0001)) return null; // the three states must fit inside the texture
  const eyeU = f.eyeTileMaxU === undefined ? 0.5 : f.eyeTileMaxU;
  if (!(eyeU > 0 && eyeU < 1)) return null;
  return { version: 1, bandStart: f.bandStart!, rowH: f.rowH!, states: 3, eyeTileMaxU: eyeU };
}

/** GLSL: sample the base atlas, or (for fragments whose UVs lie in the strip) the painted state row(s) chosen by the eye / mouth weight. */
export const FACE_PARS = /* glsl */ `
#ifdef USE_MAP
uniform float uFaceU; // strip UVs with u below this are eye tiles
uniform vec4 uFace; // x eye 0..1 (open..closed), y mouth 0..1 (closed..wide), z strip start (v), w row height (v)
vec4 faceSample( vec2 uv ) {
	vec2 gx = dFdx( uv ), gy = dFdy( uv ); // gradients taken before any branch so mip selection stays valid
	if ( uv.y < uFace.z ) return textureGrad( map, uv, gx, gy );
	float w = clamp( uv.x < uFaceU ? uFace.x : uFace.y, 0.0, 1.0 ) * 2.0;
	float k = min( floor( w ), 1.0 );
	float f = w - k;
	vec4 a = textureGrad( map, uv + vec2( 0.0, k * uFace.w ), gx, gy );
	if ( f < 0.002 ) return a;
	vec4 b = textureGrad( map, uv + vec2( 0.0, ( k + 1.0 ) * uFace.w ), gx, gy );
	return mix( a, b, f );
}
#endif
`;

/** Patch a standard-material fragment shader. Throws if three's chunks changed shape (a test runs this against the installed three). */
export function patchFaceShader(fragmentShader: string): string {
  const parsInc = "#include <map_pars_fragment>", mapInc = "#include <map_fragment>";
  if (!fragmentShader.includes(parsInc) || !fragmentShader.includes(mapInc)) throw new Error("face shader: map chunks not found");
  const mapFrag = THREE.ShaderChunk.map_fragment;
  if (!mapFrag.includes("texture2D( map, vMapUv )")) throw new Error("face shader: map_fragment changed");
  return fragmentShader
    .replace(parsInc, parsInc + "\n" + FACE_PARS)
    .replace(mapInc, mapFrag.replace("texture2D( map, vMapUv )", "faceSample( vMapUv )"));
}

/** Give this rig its own material with the face shader. Returns null (and changes nothing) when the file has no face strip. */
export function installFaceSwap(mesh: THREE.Mesh): FaceSink | null {
  const band = faceBand(mesh);
  const src = mesh.material;
  if (!band || Array.isArray(src) || !(src as THREE.MeshStandardMaterial).map) return null;
  const mat = (src as THREE.MeshStandardMaterial).clone();
  const uFace = { value: new THREE.Vector4(0, 0, band.bandStart, band.rowH) };
  const uFaceU = { value: band.eyeTileMaxU };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFace = uFace;
    shader.uniforms.uFaceU = uFaceU;
    shader.fragmentShader = patchFaceShader(shader.fragmentShader);
  };
  mat.customProgramCacheKey = () => "gleeful-face-2";
  mesh.material = mat;
  return {
    set(eye, mouth) { uFace.value.x = eye; uFace.value.y = mouth; },
    dispose() { mat.dispose(); }, // the texture is shared with the cached file and is NOT disposed here
  };
}

/** Blink shape over u in [0, 1]: quick close (first third), short hold, slower open. Never leaves [0, 1]. Passes the half-lid state on the way. */
export function blinkCurve(u: number): number {
  if (u <= 0 || u >= 1) return 0;
  if (u < 0.3) { const k = u / 0.3; return k * k * (3 - 2 * k); }
  if (u < 0.42) return 1;
  const k = (u - 0.42) / 0.58;
  return 1 - k * k * (3 - 2 * k);
}

/** Small deterministic generator (tests and every teacher get their own, so two teachers never blink in step). */
export function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

export const BLINK_SEC = 0.22;
/** Seconds between blinks: 2.4 to 5.8. */
export const BLINK_GAP: readonly [number, number] = [2.4, 5.8];

export interface FaceInput {
  dt: number;
  speaking: boolean;
  /** Measured voice level 0..1 (already scaled). 0 is real silence: the mouth closes. null (or NaN) = the level is UNKNOWN (scripted or simulated speech): only then does a steady flap stand in. */
  level: number | null;
  reducedMotion: boolean;
  /** Seconds clock, used only for the flap when no level is available. */
  t: number;
}

export class FaceDriver {
  /** 0 = eyes open .. 1 = closed. */
  blink = 0;
  /** 0 = mouth closed .. 1 = wide open. */
  mouth = 0;
  private next: number;
  private age = -1;
  private readonly rnd: () => number;
  constructor(private sink: FaceSink, seed = 1) {
    this.rnd = lcg(seed);
    this.next = BLINK_GAP[0] + this.rnd() * (BLINK_GAP[1] - BLINK_GAP[0]);
  }

  update(f: FaceInput) {
    const dt = Number.isFinite(f.dt) ? Math.min(Math.max(f.dt, 0), 0.1) : 0;
    const lv = f.level === null || !Number.isFinite(f.level) ? -1 : Math.min(Math.max(f.level, 0), 1); // -1 = unknown
    const tt = Number.isFinite(f.t) ? f.t : 0;
    if (f.reducedMotion) {
      // Static neutral face: eyes open, mouth closed.
      this.blink = 0; this.mouth = 0; this.age = -1;
    } else {
      if (this.age < 0) {
        this.next -= dt;
        if (this.next <= 0) this.age = 0;
      }
      if (this.age >= 0) {
        this.age += dt;
        this.blink = blinkCurve(this.age / BLINK_SEC);
        if (this.age >= BLINK_SEC) {
          this.age = -1; this.blink = 0;
          // One blink in six is a double blink.
          this.next = this.rnd() < 0.17 ? 0.12 : BLINK_GAP[0] + this.rnd() * (BLINK_GAP[1] - BLINK_GAP[0]);
        }
      }
      // Mouth: open amount follows the voice level; a steady flap stands in when the level is unknown. Smoothed so it never jitters.
      let target = 0;
      if (f.speaking) {
        const flap = 0.5 + 0.5 * Math.sin(tt * 11);
        target = lv < 0 ? 0.25 + 0.45 * flap : lv < 0.001 ? 0 : Math.min(1, 0.12 + lv * 0.95) * (0.65 + 0.35 * flap);
      }
      const k = 1 - Math.exp(-(target > this.mouth ? 28 : 16) * dt);
      this.mouth += (target - this.mouth) * k;
      if (this.mouth < 0.004) this.mouth = 0;
    }
    this.sink.set(this.blink, this.mouth);
  }

  /** Back to the neutral face (a discarded animator must not leave a shared material with its eyes shut). */
  reset() { this.blink = this.mouth = 0; this.age = -1; this.sink.set(0, 0); }
}
