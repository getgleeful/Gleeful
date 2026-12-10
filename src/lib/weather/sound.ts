/**
 * Weather sounds (browser only): a quiet looping bed under the pretend weather and, for a thunderstorm, an occasional thunderclap.
 * The files are ElevenLabs sound effects in public/assets/audio/weather/ (rain, wind, thunder; see ASSET_LICENSES.md).
 * Always fails quietly: a missing file or an audio context the browser keeps suspended (not tested on iOS) means silence, never an error
 * on screen. Same audio context as the tutor's voice. Not tested by ear on a phone yet; the bed and thunder are kept low.
 */
import { primeAudio } from "@/lib/voice/elevenPlayer";
import { WEATHER_SOUNDS, type WeatherKind } from "./spec";

export const WEATHER_AUDIO_BASE = "/assets/audio/weather/";
export const WEATHER_BED_VOLUME = 0.22;
export const WEATHER_THUNDER_VOLUME = 0.4;
const FADE_S = 1.2;

const buffers = new Map<string, Promise<AudioBuffer | null>>();
function load(ac: AudioContext, name: string): Promise<AudioBuffer | null> {
  let p = buffers.get(name);
  if (!p) {
    p = fetch(`${WEATHER_AUDIO_BASE}${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => ac.decodeAudioData(b))
      .catch(() => { buffers.delete(name); return null; }); // a failed load can be retried by the next tap
    buffers.set(name, p);
  }
  return p;
}

let bed: { name: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;
let want: string | null = null;
let activeKind: WeatherKind | null = null;
const claps = new Set<AudioBufferSourceNode>(); // thunder that is queued or sounding, stopped when the weather ends

function stopBed(ac: AudioContext) {
  const b = bed;
  bed = null;
  if (!b) return;
  try {
    b.gain.gain.cancelScheduledValues(ac.currentTime);
    b.gain.gain.setValueAtTime(b.gain.gain.value, ac.currentTime);
    b.gain.gain.linearRampToValueAtTime(0, ac.currentTime + FADE_S);
    b.src.stop(ac.currentTime + FADE_S + 0.05);
  } catch { /* already stopped */ }
}

/** Start the bed for this weather, or fade everything out (null). */
export function setWeatherSound(kind: WeatherKind | null): void {
  const name = kind ? WEATHER_SOUNDS[kind].bed : null;
  want = name;
  activeKind = kind;
  const ac = primeAudio();
  if (!ac) return;
  if (!kind) { for (const c of claps) { try { c.stop(); } catch { /* not started or already ended */ } } claps.clear(); }
  if (bed && bed.name === name) return;
  stopBed(ac);
  if (!name) return;
  void load(ac, name).then((buf) => {
    if (!buf || want !== name || bed) return; // gone, changed its mind, or another bed already started
    const src = ac.createBufferSource(), gain = ac.createGain();
    src.buffer = buf; src.loop = true;
    gain.gain.setValueAtTime(0, ac.currentTime);
    gain.gain.linearRampToValueAtTime(WEATHER_BED_VOLUME, ac.currentTime + FADE_S);
    src.connect(gain); gain.connect(ac.destination);
    src.start();
    bed = { name, src, gain };
  });
}

/** One thunderclap, a moment after a lightning flash. */
export function playThunder(delayS: number): void {
  const ac = primeAudio();
  if (!ac) return;
  void load(ac, "thunder").then((buf) => {
    if (!buf || !activeKind || !WEATHER_SOUNDS[activeKind].thunder) return; // the storm ended while it loaded
    if (ac.state === "closed") return;
    const src = ac.createBufferSource(), gain = ac.createGain();
    src.buffer = buf; gain.gain.value = WEATHER_THUNDER_VOLUME;
    src.connect(gain); gain.connect(ac.destination);
    claps.add(src); src.onended = () => claps.delete(src);
    src.start(ac.currentTime + delayS);
  });
}
