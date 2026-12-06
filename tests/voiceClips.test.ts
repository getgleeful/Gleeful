import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { VOICE_LINES, VOICE_STEMS, voiceStemFor } from "@/lib/sound/voice";
import { EGYPT_COPY, MARKET_COPY, PHASE_SAY, SPACE_COPY, STORY_COPY } from "@/components/landing/trip/copy";

/**
 * The field trip's recorded tutor lines (voice.ts): the table is keyed by the exact words in the speech bubbles, every clip exists in both
 * formats, nothing else sits in the folder, every file has a licence row. A copy edit without a new recording must fail HERE, not ship silently
 * with the old voice saying the old words.
 */
const DIR = "public/assets/audio/landing/voice/";
const licences = readFileSync("ASSET_LICENSES.md", "utf8");

describe("tutor voice clips", () => {
  it("there are 16 lines, each with its own stem, and every key is a line the page really shows", () => {
    expect(Object.keys(VOICE_LINES)).toHaveLength(16);
    expect(new Set(VOICE_STEMS).size).toBe(16);
    const shown = new Set<string>([EGYPT_COPY.line, EGYPT_COPY.say2, EGYPT_COPY.note, SPACE_COPY.line, MARKET_COPY.line, MARKET_COPY.sayEnd, STORY_COPY.say, STORY_COPY.clue, ...Object.values(PHASE_SAY)]);
    for (const text of Object.keys(VOICE_LINES)) expect(shown.has(text), text).toBe(true);
    for (const text of shown) expect(voiceStemFor(text), `no clip for: ${text}`).not.toBeNull();
  });
  it("Leo says the Egypt and space lines, Mia the market and story lines (the voice matches the tutor in the bubble)", () => {
    for (const t of [EGYPT_COPY.line, EGYPT_COPY.say2, EGYPT_COPY.note, SPACE_COPY.line, ...Object.values(PHASE_SAY)]) expect(voiceStemFor(t)).toMatch(/^leo-/);
    for (const t of [MARKET_COPY.line, MARKET_COPY.sayEnd, STORY_COPY.say, STORY_COPY.clue]) expect(voiceStemFor(t)).toMatch(/^mia-/);
  });
  it("lines without a recording (and odd keys) play nothing", () => {
    expect(voiceStemFor("3 shared out so far. Keep going.")).toBeNull();
    expect(voiceStemFor("__proto__")).toBeNull();
    expect(voiceStemFor("constructor")).toBeNull();
    expect(voiceStemFor("")).toBeNull();
  });
  it("every stem exists as .mp3 AND .ogg, nothing else is in the folder, and each file is small and not empty", () => {
    const files = readdirSync(DIR).sort();
    expect(files).toEqual(VOICE_STEMS.flatMap((s) => [`${s}.mp3`, `${s}.ogg`]).sort());
    for (const s of VOICE_STEMS) for (const ext of ["mp3", "ogg"]) {
      expect(existsSync(`${DIR}${s}.${ext}`), `${s}.${ext}`).toBe(true);
      const n = statSync(`${DIR}${s}.${ext}`).size;
      expect(n, `${s}.${ext}`).toBeGreaterThan(3000);
      expect(n, `${s}.${ext}`).toBeLessThan(120 * 1024);
    }
    const total = files.reduce((a, f) => a + statSync(DIR + f).size, 0);
    expect(total / 2).toBeLessThan(600 * 1024); // one format is about 450 KB: the whole set stays under 600 KB
  });
  it("every clip has a licence row that names the vendor terms and says pending lawyer review", () => {
    for (const s of VOICE_STEMS) {
      const row = licences.split("\n").find((l) => l.includes(`Tutor voice clip \`${s}\``));
      expect(row, `ASSET_LICENSES.md row for ${s}`).toBeTruthy();
      expect(row).toContain(`voice/${s}.mp3`); expect(row).toContain(`voice/${s}.ogg`);
      expect(row).toMatch(/ElevenLabs/); expect(row).toMatch(/pending lawyer review/);
    }
  });
});
