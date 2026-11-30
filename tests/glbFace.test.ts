import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { blinkCurve, BLINK_GAP, BLINK_SEC, faceBand, FaceDriver, installFaceSwap, lcg, patchFaceShader, type FaceSink } from "@/lib/teacher/glbFace";

const sink = () => { const log: [number, number][] = []; const s: FaceSink = { set: (e, m) => log.push([e, m]), dispose: () => {} }; return { s, log }; };
const run = (d: FaceDriver, seconds: number, over: Partial<Parameters<FaceDriver["update"]>[0]> = {}) => {
  const dt = 1 / 60; for (let i = 0; i < seconds * 60; i++) d.update({ dt, speaking: false, level: null, reducedMotion: false, t: i * dt, ...over });
};

describe("glbFace: blink and mouth driver", () => {
  it("blink curve stays in [0,1], closes fast, holds, opens slower", () => {
    for (let u = -0.2; u <= 1.2; u += 0.01) { const v = blinkCurve(u); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    expect(blinkCurve(0)).toBe(0); expect(blinkCurve(0.35)).toBe(1); expect(blinkCurve(1)).toBe(0);
    expect(blinkCurve(0.15)).toBeCloseTo(0.5, 1); // passes the half-lid state on the way down
  });
  it("blinks at human intervals, and every teacher gets its own rhythm", () => {
    const { s, log } = sink(); const d = new FaceDriver(s, 3);
    run(d, 60);
    let blinks = 0, last = 0; const gaps: number[] = [];
    log.forEach(([e], i) => { if (e > 0.9 && last <= 0.9) { blinks++; gaps.push(i / 60); } last = e; });
    expect(blinks).toBeGreaterThan(8); expect(blinks).toBeLessThan(26);
    expect(Math.max(...log.map((l) => l[0]))).toBeGreaterThan(0.99);
    const other = sink(); run(new FaceDriver(other.s, 7), 60);
    expect(other.log.map((l) => l[0])).not.toEqual(log.map((l) => l[0]));
    expect(BLINK_GAP[0]).toBeGreaterThan(BLINK_SEC * 5);
  });
  it("mouth is closed unless speaking, follows the level while speaking, and settles closed afterwards", () => {
    const { s } = sink(); const d = new FaceDriver(s);
    run(d, 2); expect(d.mouth).toBe(0);
    run(d, 1, { speaking: true, level: 0.9 }); expect(d.mouth).toBeGreaterThan(0.25);
    const loud = d.mouth; const q = new FaceDriver(sink().s); run(q, 1, { speaking: true, level: 0 });
    expect(q.mouth).toBeLessThan(loud);
    run(d, 1, { speaking: true, level: null }); expect(d.mouth).toBeGreaterThan(0.05); // unknown level: steady flap
    run(d, 1); expect(d.mouth).toBe(0);
  });
  it("real silence (level 0) keeps the mouth shut for good; only an UNKNOWN level (null or NaN) flaps", () => {
    const quiet = new FaceDriver(sink().s); const log: number[] = [];
    for (let i = 0; i < 180; i++) { quiet.update({ dt: 1 / 60, speaking: true, level: 0, reducedMotion: false, t: i / 60 }); log.push(quiet.mouth); }
    expect(Math.max(...log)).toBe(0);
    const unknown = new FaceDriver(sink().s); let peak = 0;
    for (let i = 0; i < 180; i++) { unknown.update({ dt: 1 / 60, speaking: true, level: null, reducedMotion: false, t: i / 60 }); peak = Math.max(peak, unknown.mouth); }
    expect(peak).toBeGreaterThan(0.3);
    const nan = new FaceDriver(sink().s); let peakNaN = 0;
    for (let i = 0; i < 180; i++) { nan.update({ dt: 1 / 60, speaking: true, level: NaN, reducedMotion: false, t: i / 60 }); peakNaN = Math.max(peakNaN, nan.mouth); }
    expect(peakNaN).toBeGreaterThan(0.3);
  });
  it("NaN or infinite dt, level and clock never put NaN on the face", () => {
    const { s, log } = sink(); const d = new FaceDriver(s, 3);
    const bad = [NaN, Infinity, -Infinity, -5, 1e9];
    for (const x of bad) {
      d.update({ dt: x, speaking: true, level: x, reducedMotion: false, t: x });
      d.update({ dt: 1 / 60, speaking: true, level: 0.5, reducedMotion: false, t: x });
    }
    run(d, 3, { speaking: true, level: 0.5 });
    expect(log.every(([e, m]) => Number.isFinite(e) && Number.isFinite(m) && e >= 0 && e <= 1 && m >= 0 && m <= 1)).toBe(true);
    expect(Number.isFinite(d.blink) && Number.isFinite(d.mouth)).toBe(true);
  });
  it("reduced motion: eyes open and mouth closed, always, even while speaking", () => {
    const { s, log } = sink(); const d = new FaceDriver(s, 3);
    run(d, 30, { speaking: true, level: 1, reducedMotion: true });
    expect(log.every(([e, m]) => e === 0 && m === 0)).toBe(true);
    // The same seed blinks within the first 6 s when motion is allowed (gap <= 5.8 s), so the check above really bites.
    const live = sink(); run(new FaceDriver(live.s, 3), 6);
    expect(Math.max(...live.log.map((l) => l[0]))).toBeGreaterThan(0.9);
  });
  it("a huge frame gap cannot jump the state, and reset gives the neutral face", () => {
    const { s, log } = sink(); const d = new FaceDriver(s);
    d.update({ dt: 5, speaking: true, level: 1, reducedMotion: false, t: 1 });
    expect(log[0][0]).toBeLessThanOrEqual(1); expect(log[0][1]).toBeLessThan(0.7);
    d.reset(); expect(log.at(-1)).toEqual([0, 0]);
  });
  it("lcg is deterministic and in [0,1)", () => {
    const a = lcg(5), b = lcg(5); for (let i = 0; i < 100; i++) { const x = a(); expect(x).toBe(b()); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });
});

describe("glbFace: shader hook", () => {
  it("patches three's own standard fragment shader (fails loudly if a three upgrade changes the chunks)", () => {
    const out = patchFaceShader(THREE.ShaderLib.standard.fragmentShader);
    expect(out).toContain("uniform vec4 uFace"); expect(out).toContain("uv.x < uFaceU");
    expect(out).toContain("faceSample( vMapUv )");
    expect(out).not.toContain("texture2D( map, vMapUv )"); // the only base-colour sampling goes through faceSample
    expect(out).toContain("textureGrad"); // explicit gradients: no mip glitches at the branch
  });
  it("throws on a shader without the map chunks", () => { expect(() => patchFaceShader("void main(){}")).toThrow(); });
  it("rejects bad or missing strip metadata", () => {
    const m = new THREE.Mesh();
    expect(faceBand(m)).toBeNull();
    m.userData = { gleefulFace: { version: 1, states: 3, bandStart: 0.8, rowH: 0.06 } }; expect(faceBand(m)).not.toBeNull();
    m.userData = { gleefulFace: { version: 2, states: 3, bandStart: 0.8, rowH: 0.06 } }; expect(faceBand(m)).toBeNull();
    m.userData = { gleefulFace: { version: 1, states: 3, bandStart: 0.8, rowH: 0.3 } }; expect(faceBand(m)).toBeNull(); // would run off the texture
    m.userData = { gleefulFace: { version: 1, states: 3, bandStart: 1.5, rowH: 0.06 } }; expect(faceBand(m)).toBeNull();
    m.userData = { gleefulFace: { version: 1, states: 3, bandStart: 0.8, rowH: 0.06, eyeTileMaxU: 0.4 } }; expect(faceBand(m)!.eyeTileMaxU).toBe(0.4); // honoured, not hardcoded
    m.userData = { gleefulFace: { version: 1, states: 3, bandStart: 0.8, rowH: 0.06 } }; expect(faceBand(m)!.eyeTileMaxU).toBe(0.5); // default
    m.userData = { gleefulFace: { version: 1, states: 3, bandStart: 0.8, rowH: 0.06, eyeTileMaxU: 1.2 } }; expect(faceBand(m)).toBeNull();
  });
  it("installs a private material per rig (the cached file's material is untouched) and drives its uniform; no strip = no change", () => {
    const tex = new THREE.Texture();
    const shared = new THREE.MeshStandardMaterial({ map: tex });
    const mk = () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), shared); m.userData = { gleefulFace: { version: 1, states: 3, bandStart: 0.8, rowH: 0.06 } }; return m; };
    const a = mk(), b = mk();
    const sa = installFaceSwap(a)!, sb = installFaceSwap(b)!;
    expect(sa).not.toBeNull(); expect(a.material).not.toBe(shared); expect(a.material).not.toBe(b.material);
    expect((a.material as THREE.MeshStandardMaterial).map).toBe(tex);
    const shader = { uniforms: {} as Record<string, { value: THREE.Vector4 }>, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    (a.material as THREE.Material).onBeforeCompile(shader as never, null as never);
    sa.set(1, 0.5); expect(shader.uniforms.uFace.value.toArray()).toEqual([1, 0.5, 0.8, 0.06]);
    expect((shader.uniforms as unknown as Record<string, { value: number }>).uFaceU.value).toBe(0.5);
    sb.set(0.2, 0); expect(shader.uniforms.uFace.value.x).toBe(1); // b's uniform is not a's
    let texDisposed = false; tex.addEventListener("dispose", () => { texDisposed = true; });
    sa.dispose(); sb.dispose(); expect(texDisposed).toBe(false); // the shared texture belongs to the cached file
    const plain = new THREE.Mesh(new THREE.BufferGeometry(), shared); expect(installFaceSwap(plain)).toBeNull(); expect(plain.material).toBe(shared);
  });
});
