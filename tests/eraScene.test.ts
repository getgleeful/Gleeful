import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ERAS, GENERIC, CAMS, CAM_IDS, MAX_PROPS_ON_STAGE, PRIM_COLORS } from "@/lib/story/eras";
import { eraFiles, propDraw, eraHasFiles, PRIM_H, ERA_MAX_KB } from "@/lib/story/eraAssets";
import { eraSceneVerdict, resolveEraOptIn, parseEraParam, ERA_STORAGE_KEY } from "@/lib/story/eraGate";
import { eraShotFor } from "@/lib/story/eraStage";
import { ASSETS } from "@/lib/assets/manifest";
import { initialStore, useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";

describe("era assets are manifest driven", () => {
  it("Egypt files exist in the manifest and on disk, within the caps (2 MB, 70k triangles, 20 draw calls)", () => {
    const files = eraFiles("egypt");
    expect(files.length).toBe(7); // 9 Egypt files exist (2.51 MB); the first 7 by priority fit the 2 MB budget
    let bytes = 0, meshes = 0;
    const tris: number[] = [];
    for (const f of files) {
      const a = ASSETS.find((x) => x.id === f.asset)!;
      expect(a).toBeTruthy();
      const b = fs.readFileSync(path.join(process.cwd(), "public/assets", a.file));
      bytes += b.length;
      const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
      let t = 0;
      for (const m of json.meshes) for (const p of m.primitives) { meshes++; t += json.accessors[p.indices].count / 3; }
      tris.push(t);
    }
    expect(bytes).toBeLessThan(2 * 1024 * 1024);
    expect(bytes / 1024).toBeLessThanOrEqual(ERA_MAX_KB);
    expect(ERA_MAX_KB).toBe(2048); // the cap is fixed: change the load order, never the budget
    // triangles: at most MAX_PROPS_ON_STAGE (5) props on stage at once, so the 5 biggest loaded files count
    expect([...tris].sort((x, y) => y - x).slice(0, MAX_PROPS_ON_STAGE).reduce((n, t) => n + t, 0)).toBeLessThan(70_000);
    // worst case on stage: 5 props (a file may hold several meshes) + ground + 5 blobs + Leo's blob + warp streaks
    expect(meshes / files.length).toBeLessThanOrEqual(1.01 * 2);
    expect(5 * Math.ceil(meshes / files.length) + 1 + 5 + 1 + 1).toBeLessThanOrEqual(20);
  });
  it("a prop without a file is drawn by code (kit shape), never a hole", () => {
    for (const id of ["pyramid", "sphinx", "pharaoh", "obelisk", "palm_tree", "reed_boat", "treasure_chest"]) expect(propDraw("egypt", id)).toMatchObject({ kind: "file", asset: `tp_eg_${id}` });
    for (const id of ["basket", "map_scroll"]) expect(propDraw("egypt", id)).toMatchObject({ kind: "prim", shape: "box" }); // over the 2 MB budget: kit stand-in
    expect(propDraw("rome", "colosseum")).toMatchObject({ kind: "prim", shape: "tower" });
    expect(propDraw("generic", "tree")).toMatchObject({ kind: "prim", shape: "tree" });
    expect(propDraw("egypt", "tower")).toMatchObject({ kind: "prim" }); // the generic kit is allowed in any era
    for (const e of [...ERAS, GENERIC]) for (const p of e.props) { const d = propDraw(e.id, p.id)!; expect(d).toBeTruthy(); expect(d.h).toBeGreaterThan(0); }
  });
  it("unknown, prototype and wrong-era ids draw nothing", () => {
    for (const bad of ["__proto__", "constructor", "toString", "", 5, null, {}]) { expect(propDraw("egypt", bad)).toBeNull(); expect(propDraw(bad, "pyramid")).toBeNull(); }
    expect(propDraw("egypt", "colosseum")).toBeNull();
    expect(propDraw("generic", "pyramid")).toBeNull();
  });
  it("only Egypt claims files, and the flag agrees with the table", () => {
    for (const e of ERAS) expect(eraHasFiles(e)).toBe(e.assets);
    expect(Object.keys(PRIM_COLORS).length).toBeGreaterThan(5);
    expect(Object.values(PRIM_H).every((h) => h > 0)).toBe(true);
  });
  it("camera presets: wide pulls back more than medium, medium more than close, in both orientations", () => {
    expect([...CAM_IDS]).toEqual(["wide", "medium", "close"]);
    for (const o of [0, 1]) expect(CAMS.wide[o][0]).toBeGreaterThan(CAMS.medium[o][0]);
    for (const o of [0, 1]) expect(CAMS.medium[o][0]).toBeGreaterThan(CAMS.close[o][0]);
  });
});

describe("gate: when the stage may try 3D at all", () => {
  const ok = { optIn: true, webgl: true, saveData: false, cores: 8, memoryGb: 8 };
  it("allows a normal phone", () => expect(eraSceneVerdict(ok)).toEqual({ ok: true }));
  it.each([
    [{ ...ok, webgl: false }, "no_webgl"], [{ ...ok, saveData: true }, "save_data"], [{ ...ok, cores: 2 }, "low_end"], [{ ...ok, memoryGb: 2 }, "low_end"],
    [{ ...ok, killSwitch: "0" }, "kill_switch"], [{ ...ok, killSwitch: " OFF " }, "kill_switch"],
  ])("says no: %j", (env, why) => expect(eraSceneVerdict(env)).toEqual({ ok: false, why }));
  it("unknown cores or memory (Safari, Firefox) do not block; the test override never beats the kill switch or no WebGL", () => {
    expect(eraSceneVerdict({ optIn: true, webgl: true, saveData: false })).toEqual({ ok: true });
    expect(eraSceneVerdict({ ...ok, cores: 2, force: true })).toEqual({ ok: true });
    expect(eraSceneVerdict({ ...ok, force: true, killSwitch: "0" })).toEqual({ ok: false, why: "kill_switch" });
    expect(eraSceneVerdict({ ...ok, force: true, webgl: false })).toEqual({ ok: false, why: "no_webgl" });
  });
});

describe("staged rollout: off unless the browser opted in", () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; };
  it("default is off; the verdict says not_enabled even on a fine device", () => {
    expect(resolveEraOptIn("", mem())).toBe(false);
    expect(resolveEraOptIn(null, null)).toBe(false);
    expect(eraSceneVerdict({ optIn: false, webgl: true, saveData: false, cores: 8, memoryGb: 8 })).toEqual({ ok: false, why: "not_enabled" });
  });
  it("?era=on opts in and is remembered; ?era=off clears it", () => {
    const s = mem();
    expect(resolveEraOptIn("?era=on&perf=1", s)).toBe(true);
    expect(s.m.get(ERA_STORAGE_KEY)).toBe("on");
    expect(resolveEraOptIn("", s)).toBe(true); // a later page view in the same browser session
    expect(resolveEraOptIn("?era=off", s)).toBe(false);
    expect(resolveEraOptIn("", s)).toBe(false);
  });
  it("only exact words count; storage junk is not believed; storage that throws falls back to the URL", () => {
    for (const bad of ["?era=ON", "?era=1", "?era=true", "?era=on%20", "?era[]=on", "?xera=on"]) expect(resolveEraOptIn(bad, mem())).toBe(false);
    const j = mem(); j.m.set(ERA_STORAGE_KEY, "yes"); expect(resolveEraOptIn("", j)).toBe(false);
    const boom = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
    expect(resolveEraOptIn("?era=on", boom)).toBe(true);
    expect(resolveEraOptIn("", boom)).toBe(false);
    expect(parseEraParam("?era=try")).toBe("try");
  });
  it("?era=try works only in test builds and never remembers", () => {
    const s = mem();
    expect(resolveEraOptIn("?era=try", s, false)).toBe(false);
    expect(resolveEraOptIn("?era=try", s, true)).toBe(true);
    expect(s.m.size).toBe(0);
  });
  it("production keeps every device check even with ?era=on (only a test build sets force); the kill switch beats the opt-in", () => {
    const base = { optIn: true, webgl: true, saveData: false };
    expect(eraSceneVerdict({ ...base, cores: 2 })).toEqual({ ok: false, why: "low_end" });
    expect(eraSceneVerdict({ ...base, saveData: true })).toEqual({ ok: false, why: "save_data" });
    expect(eraSceneVerdict({ ...base, killSwitch: "0" })).toEqual({ ok: false, why: "kill_switch" });
  });
});

describe("beat to picture", () => {
  const beats = [{ text: "a", visual: "title_card", props: ["pyramid", "pharaoh"] }, { text: "b", visual: "title_card", props: ["basket", "sphinx"], cam: "close" as const }, { text: "c", visual: "title_card", props: ["palm_tree", "obelisk"] }];
  it("props accumulate, the first beat is wide, a beat may ask for close", () => {
    const st = { era: "egypt", beats };
    expect(eraShotFor(st, 0)).toEqual({ era: "egypt", props: ["pyramid", "pharaoh"], cam: "wide", beat: 0 });
    expect(eraShotFor(st, 1)).toMatchObject({ props: ["pyramid", "pharaoh", "basket", "sphinx"], cam: "close" });
    const last = eraShotFor(st, 2)!;
    expect(last.props).toHaveLength(MAX_PROPS_ON_STAGE);
    expect(last.cam).toBe("medium");
  });
  it("no era, unknown era or out of range = no scene (cards)", () => {
    expect(eraShotFor({ beats }, 0)).toBeNull();
    expect(eraShotFor({ era: "__proto__", beats }, 0)).toBeNull();
    expect(eraShotFor({ era: "egypt", beats }, 9)).toBeNull();
  });
});

describe("store: tasteEra validates again", () => {
  const reset = () => useSession.setState({ eraStage: null });
  it("keeps good ids, drops bad ones, caps at 5, and clears", () => {
    reset();
    session.tasteEra({ era: "egypt", props: ["pyramid", "__proto__", "pyramid", "nope", 4, "pharaoh", "basket", "treasure_chest", "map_scroll", "sphinx"], cam: "wide", beat: 0 });
    const s = useSession.getState().eraStage!;
    expect(s.props).toEqual(["pyramid", "pharaoh", "basket", "treasure_chest", "map_scroll"]);
    expect(s.cam).toBe("wide");
    session.tasteEra({ era: "egypt", props: [], cam: "zoom", beat: -3 });
    expect(useSession.getState().eraStage).toMatchObject({ cam: "medium", beat: 0 });
    session.tasteEra(null);
    expect(useSession.getState().eraStage).toBeNull();
  });
  it("an unknown era clears the scene instead of loading anything", () => {
    for (const bad of ["__proto__", "constructor", "mars", "", 3, null]) { session.tasteEra({ era: "egypt" }); session.tasteEra({ era: bad }); expect(useSession.getState().eraStage).toBeNull(); }
  });
  it("tasteClose ends the scene", () => { session.tasteEra({ era: "generic", props: ["tree"] }); session.tasteClose(); expect(useSession.getState().eraStage).toBeNull(); useSession.setState(initialStore()); });
});
