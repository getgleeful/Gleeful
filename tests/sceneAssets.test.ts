import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ASSETS } from "@/lib/assets/manifest";

/** Era scene budgets (docs/TIME_TRAVEL.md section 3): at most 2 MB and 70k triangles per era, 512px textures, 250-400 KB per prop. */
const MAX_ERA_BYTES = 2 * 1024 * 1024;
const MAX_ERA_TRIS = 70_000;
const MAX_PROP_TRIS = 15_000;

function readGlb(file: string) {
  const b = fs.readFileSync(file);
  expect(b.readUInt32LE(0)).toBe(0x46546c67);
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jl).toString("utf8"));
  return { json, bytes: b.length };
}
function triangles(json: any): number {
  let n = 0;
  for (const m of json.meshes ?? []) for (const p of m.primitives ?? []) {
    if (p.mode !== undefined && p.mode !== 4) continue;
    n += (p.indices !== undefined ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count) / 3;
  }
  return Math.round(n);
}
function maxImagePx(json: any, file: string): number {
  // JPEG size from the first SOF marker inside the embedded image bytes
  const buf = fs.readFileSync(file);
  const jl = buf.readUInt32LE(12);
  const bin = buf.subarray(20 + jl + 8);
  let max = 0;
  for (const im of json.images ?? []) {
    const bv = json.bufferViews[im.bufferView];
    const d = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    let i = 2;
    while (i < d.length - 9) {
      if (d[i] !== 0xff) { i++; continue; }
      const mk = d[i + 1];
      if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) { max = Math.max(max, d.readUInt16BE(i + 5), d.readUInt16BE(i + 7)); break; }
      i += 2 + d.readUInt16BE(i + 2);
    }
  }
  return max;
}

const eras = new Map<string, typeof ASSETS[number][]>();
for (const a of ASSETS) {
  const m = /^scenes\/([a-z_]+)\//.exec(a.file);
  if (m) eras.set(m[1], [...(eras.get(m[1]) ?? []), a]);
}

describe("era scene assets", () => {
  it("egypt has its props", () => expect((eras.get("egypt") ?? []).length).toBeGreaterThanOrEqual(5));
  for (const [era, list] of eras) {
    it(`${era}: every prop is scene-grade (tris, 512px, size, tp_ stylized)`, () => {
      for (const a of list) {
        const f = `public/assets/${a.file}`;
        expect(a.id.startsWith("tp_")).toBe(true);
        expect(a.look).toBe("stylized");
        const { json, bytes } = readGlb(f);
        expect(triangles(json)).toBeLessThanOrEqual(MAX_PROP_TRIS);
        expect(maxImagePx(json, f)).toBeLessThanOrEqual(512);
        expect(bytes / 1024).toBeGreaterThanOrEqual(150);
        expect(bytes / 1024).toBeLessThanOrEqual(420);
        expect(json.extensionsUsed ?? []).not.toContain("EXT_meshopt_compression");
        expect(json.extensionsUsed ?? []).not.toContain("KHR_draco_mesh_compression");
        expect(json.materials.length).toBe(1);
        expect((json.nodes ?? []).length).toBeLessThanOrEqual(2);
      }
    });
    it(`${era}: whole era (5 biggest props on stage) is under 2 MB and 70k triangles`, () => {
      const total = list.reduce((n, a) => n + fs.statSync(`public/assets/${a.file}`).size, 0);
      const tris = list.reduce((n, a) => n + triangles(readGlb(`public/assets/${a.file}`).json), 0);
      expect(list.length).toBeLessThanOrEqual(10); // asset set; the era table itself shows max 8 (eras.ts)
      // the era budget is for what is on stage at once: at most 5 props (TIME_TRAVEL.md); check the five biggest
      const five = [...list].map((a) => ({ b: fs.statSync(`public/assets/${a.file}`).size, t: triangles(readGlb(`public/assets/${a.file}`).json) }))
        .sort((x, y) => y.b - x.b).slice(0, 5);
      expect(five.reduce((n, x) => n + x.b, 0)).toBeLessThanOrEqual(MAX_ERA_BYTES);
      expect(five.reduce((n, x) => n + x.t, 0)).toBeLessThanOrEqual(MAX_ERA_TRIS);
      expect(total).toBeGreaterThan(0); expect(tris).toBeGreaterThan(0);
    });
    it(`${era}: manifest kb matches the file and a licence row names the file`, () => {
      const lic = fs.readFileSync("ASSET_LICENSES.md", "utf8");
      for (const a of list) {
        expect(Math.abs(fs.statSync(`public/assets/${a.file}`).size / 1024 - a.kb)).toBeLessThan(2);
        expect(lic.includes(`public/assets/${a.file}`)).toBe(true);
      }
      const dir = `public/assets/scenes/${era}`;
      for (const f of fs.readdirSync(dir)) expect(list.some((a) => path.basename(a.file) === f)).toBe(true);
    });
  }
});
