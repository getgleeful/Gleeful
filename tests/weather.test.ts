import { describe, expect, it } from "vitest";
import { parseSceneCommand, toolsFor } from "@/lib/scene/commands";
import { contextFor, WORLD_IDS } from "@/lib/worlds/registry";
import { MAX_WEATHER_PARTICLES, WEATHER_KINDS, WEATHER_LABEL, WEATHER_PARTICLES, WEATHER_SOUNDS, particleShare, weatherAllowed } from "@/lib/weather/spec";

describe("pretend weather: the validated command", () => {
  it("accepts each kind and clear in a place that can show it", () => {
    const ctx = contextFor("garden");
    for (const w of [...WEATHER_KINDS, "clear"]) expect(parseSceneCommand("setWeather", { weather: w }, ctx)).toEqual({ ok: true, command: { name: "setWeather", weather: w } });
  });
  it("rejects anything that is not on the list, and never reads other fields", () => {
    const ctx = contextFor("garden");
    for (const bad of ["tornado", "hurricane", "<script>", "", 3, null, ["rain"], "RAIN"]) expect(parseSceneCommand("setWeather", { weather: bad }, ctx).ok).toBe(false);
    expect(parseSceneCommand("setWeather", {}, ctx).ok).toBe(false);
    expect(parseSceneCommand("setWeather", { weather: "rain", url: "https://x.example" }, ctx)).toEqual({ ok: true, command: { name: "setWeather", weather: "rain" } });
  });
  it("does not teach something false: nothing on the Moon or the sea floor, only wind on Mars, nothing while travelling", () => {
    expect(weatherAllowed("moon")).toEqual([]);
    expect(weatherAllowed("ocean")).toEqual([]);
    expect(weatherAllowed("transit")).toEqual([]);
    expect(weatherAllowed("mars")).toEqual(["wind"]);
    expect(parseSceneCommand("setWeather", { weather: "rain" }, contextFor("moon")).ok).toBe(false);
    expect(parseSceneCommand("setWeather", { weather: "snow" }, contextFor("mars")).ok).toBe(false);
    expect(parseSceneCommand("setWeather", { weather: "wind" }, contextFor("mars")).ok).toBe(true);
    expect(parseSceneCommand("setWeather", { weather: "rain" }, contextFor("transit")).ok).toBe(false);
  });
  it("the tool lists only the kinds this world allows, and is absent where none is allowed", () => {
    const tool = (w: Parameters<typeof contextFor>[0]) => toolsFor(contextFor(w)).find((t) => t.name === "setWeather");
    expect(tool("classroom")).toBeUndefined(); expect(tool("market")).toBeUndefined(); // indoors: step outside first
    expect((tool("garden")!.input_schema.properties as { weather: { enum: string[] } }).weather.enum).toEqual([...WEATHER_KINDS, "clear"]);
    expect((tool("mars")!.input_schema.properties as { weather: { enum: string[] } }).weather.enum).toEqual(["wind", "clear"]);
    expect(tool("moon")).toBeUndefined();
    expect(tool("ocean")).toBeUndefined();
  });
});

describe("pretend weather: limits and honesty", () => {
  it("every kind has a label that says pretend, and a sound entry", () => {
    for (const k of WEATHER_KINDS) { expect(WEATHER_LABEL[k]).toMatch(/^Pretend /); expect(WEATHER_SOUNDS[k]).toBeDefined(); }
  });
  it("draws a capped number of particles at every size, fewer on a phone and in reduced motion", () => {
    for (const k of WEATHER_KINDS) {
      const { lines, points } = WEATHER_PARTICLES[k];
      expect(lines).toBeLessThanOrEqual(MAX_WEATHER_PARTICLES);
      expect(points).toBeLessThanOrEqual(MAX_WEATHER_PARTICLES);
    }
    expect(particleShare(390, false)).toBeLessThan(particleShare(1280, false));
    expect(particleShare(1280, true)).toBeLessThan(particleShare(1280, false));
    expect(particleShare(390, true)).toBeLessThan(particleShare(390, false));
  });
  it("every world either shows weather or is on the no-weather list on purpose", () => {
    const none = WORLD_IDS.filter((w) => weatherAllowed(w).length === 0);
    expect(none.sort()).toEqual(["classroom", "market", "moon", "ocean"]); // indoors, no air, under water
  });
});

import { buildReply } from "@/lib/brain/server/sanitize";

const text = (t: string) => ({ type: "text", text: t });
const tool = (name: string, input: unknown) => ({ type: "tool_use", id: "t", name, input });
const names = (r: ReturnType<typeof buildReply>) => r!.segments.flatMap((s) => (s.actions ?? []).map((a) => a.name));

describe("pretend weather: the server keeps it small and safe", () => {
  it("keeps one setWeather per reply, in the wire shape the browser validates again", () => {
    const r = buildReply([text("Rain falls from clouds."), tool("setWeather", { weather: "rain" }), tool("setWeather", { weather: "snow" })], "garden", { kind: "text", text: "what is rain?" })!;
    const acts = r.segments.flatMap((s) => s.actions ?? []).filter((a) => a.name === "setWeather");
    expect(acts).toEqual([{ name: "setWeather", args: { weather: "rain" } }]);
    expect(r.dropped).toBe(1);
  });
  it("drops weather the world cannot show, and anything on a sensitive topic", () => {
    expect(names(buildReply([text("Dusty."), tool("setWeather", { weather: "rain" })], "mars", { kind: "text", text: "x" }))).not.toContain("setWeather");
    expect(names(buildReply([text("Fine."), tool("setWeather", { weather: "rain" })], "garden", { kind: "text", text: "x" }, { sensitive: true }))).not.toContain("setWeather");
  });
});

import { existsSync, readFileSync } from "node:fs";
import { WEATHER_SOUND_FILES } from "@/lib/weather/spec";

describe("pretend weather: sound files", () => {
  const licences = readFileSync("ASSET_LICENSES.md", "utf8");
  it("every file a kind uses is listed, exists on disk, and has a licence row", () => {
    for (const k of WEATHER_KINDS) { const bed = WEATHER_SOUNDS[k].bed; if (bed) expect(WEATHER_SOUND_FILES).toContain(bed); }
    for (const f of WEATHER_SOUND_FILES) {
      expect(existsSync(`public/assets/audio/weather/${f}.mp3`), f).toBe(true);
      expect(licences).toContain(`public/assets/audio/weather/${f}.mp3`); // the full path, so a bare word in another row cannot pass
    }
  });
  it("only a thunderstorm has thunder", () => {
    expect(WEATHER_KINDS.filter((k) => WEATHER_SOUNDS[k].thunder)).toEqual(["storm"]);
  });
});
