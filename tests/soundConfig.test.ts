import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { ALL_STEMS, AUDIO_BASE, BEAT_MIX, FINAL_BEAT, FINAL_BEAT_MAX_GAIN, LOOP_IDS, MUSIC_VOLUME, SFX_IDS, SFX_VOLUME, SOUNDS, SFX_GAP_MS } from "@/lib/sound/config";
import { ANIMAL_FILES } from "@/components/landing/animalFiles";
import { PLACEMENTS } from "@/components/landing/animals";
import { BEATS } from "@/components/landing/scenes";

/**
 * Stage E: the sound table is ONE file (src/lib/sound/config.ts). Every sound id maps to a file that exists in both formats, every file on
 * disk has a licence row, the beats are all mixed, and the last beat is nearly silent.
 */
const DIR = "public/assets/audio/landing/";
const licences = readFileSync("ASSET_LICENSES.md", "utf8");

describe("sound config", () => {
  it("covers every sound id, and every id points at a stem that exists as .ogg AND .mp3 on disk", () => {
    expect(Object.keys(SOUNDS).sort()).toEqual([...LOOP_IDS, ...SFX_IDS].sort());
    for (const [id, stem] of Object.entries(SOUNDS)) {
      expect(ALL_STEMS, `${id} -> ${stem}`).toContain(stem);
      for (const ext of ["ogg", "mp3"]) expect(existsSync(`${DIR}${stem}.${ext}`), `${stem}.${ext}`).toBe(true);
    }
    expect(AUDIO_BASE).toBe("/assets/audio/landing/");
  });
  it("the stems list equals the files on disk (nothing unlisted, nothing missing): 17 sounds in two formats", () => {
    const files = readdirSync(DIR).filter((f) => /\.(ogg|mp3)$/.test(f)).sort();
    expect(files).toEqual(ALL_STEMS.flatMap((s) => [`${s}.mp3`, `${s}.ogg`]).sort());
    expect(ALL_STEMS).toHaveLength(17);
    for (const f of files) expect(statSync(DIR + f).size, f).toBeGreaterThan(500);
  });
  it("every sound file and every backdrop animal file has a licence row, marked pending lawyer review where the vendor terms are on the list", () => {
    for (const f of readdirSync(DIR)) expect(licences, `ASSET_LICENSES.md names ${f}`).toContain(f);
    for (const [name, a] of Object.entries(ANIMAL_FILES)) {
      for (const w of a.widths) for (const ext of ["avif", "webp"]) {
        const file = `${a.base.split("/").pop()}-${w}.${ext}`;
        expect(existsSync(`public/assets/landing/animals/${file}`), file).toBe(true);
        expect(licences, `ASSET_LICENSES.md names ${file}`).toContain(file);
      }
      expect(licences).toContain(`Backdrop animal cut-out \`${name}\``);
    }
    for (const row of licences.split("\n").filter((l) => /public\/assets\/audio\/landing|Backdrop animal cut-out/.test(l))) expect(row).toMatch(/pending lawyer review/);
  });
  it("animal cut-outs stay small (each file <= 45 KB) and no raw GLB is in public/", () => {
    for (const f of readdirSync("public/assets/landing/animals")) expect(statSync(`public/assets/landing/animals/${f}`).size, f).toBeLessThanOrEqual(45 * 1024);
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
    const glbs = walk("public").filter((f) => /\/(frog|croc|cat|camel|ibis)\.glb$/.test(f));
    expect(glbs).toEqual([]);
  });
  it("animals are placed on a beat that exists, each id once, ibis dropped", () => {
    expect(new Set(PLACEMENTS.map((p) => p.id)).size).toBe(PLACEMENTS.length);
    for (const p of PLACEMENTS) expect(ANIMAL_FILES[p.id]).toBeTruthy();
    expect(Object.keys(ANIMAL_FILES).sort()).toEqual(["camel", "cat", "croc", "frog"]);
  });
  it("every beat has a mix, only known beds, shares in 0..1; the last beat is very quiet and carries only the river at night", () => {
    for (const b of BEATS) {
      const mix = BEAT_MIX[b.n];
      expect(mix, `beat ${b.n}`).toBeTruthy();
      for (const [id, v] of Object.entries(mix)) { expect(LOOP_IDS).toContain(id); expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(1); }
    }
    expect(FINAL_BEAT).toBe(BEATS.length);
    expect(Object.keys(BEAT_MIX[FINAL_BEAT])).toEqual(["amb-nile-night"]);
    for (const v of Object.values(BEAT_MIX[FINAL_BEAT])) expect(MUSIC_VOLUME * v).toBeLessThanOrEqual(FINAL_BEAT_MAX_GAIN);
    // the brief: hello = classroom music; the past = egypt music + desert wind; math = classroom, lower; safe = night, quietly
    expect(Object.keys(BEAT_MIX[1])).toEqual(["music-classroom"]);
    expect(Object.keys(BEAT_MIX[2]).sort()).toEqual(["amb-desert-wind", "music-egypt"]);
    expect(BEAT_MIX[3]["music-classroom"]).toBeLessThan(BEAT_MIX[1]["music-classroom"] ?? 0);
    expect(Object.keys(BEAT_MIX[4])).toEqual(["music-night"]);
    expect(BEAT_MIX[4]["music-night"]).toBeLessThanOrEqual(0.5);
  });
  it("master levels are low and every effect has a rate limit", () => {
    expect(MUSIC_VOLUME).toBeCloseTo(0.25, 5);
    expect(SFX_VOLUME).toBeCloseTo(0.35, 5);
    for (const id of SFX_IDS) expect(SFX_GAP_MS[id]).toBeGreaterThan(0);
  });
});
