// Shared by scripts/build-characters.mjs and tests/characters.test.ts (no side effects here).
export const CAPS = { character: 4 * 1024 * 1024, clips: 1200 * 1024 };

/**
 * What to keep of each source clip. start/end in source seconds (a long clip is cut to the part we play).
 * flattenRise: remove the net climb/fall of the hips (the clip was made to travel up a ladder; we climb in place).
 */
export const CLIPS = {
  idle: { start: 0, end: 15.3 },
  walk: {},
  run: {},
  jump: {},
  jump_down: {},
  run_upstairs: {},
  sit: { start: 0, end: 4 },
  look_around: { start: 0, end: 8 },
  bow: {},
  swim: { start: 0, end: 4.6 },
  laugh_01: {},
  greet_01: {},
  cheer: { start: 0, end: 5 },
  agree: {},
  climb: { flattenRise: true },
  clap: { start: 0, end: 5 },
  wave_goodbye_01: { start: 0, end: 5 },
};

/**
 * Tripo "describe a motion" clips baked into leo.glb / mia.glb as animations (scripts/bake-motions.mjs). id -> which source clip (name prefix in the
 * Tripo export) and which part of it, in source seconds. Prompts used in Tripo Studio (Animate > AI Animation, 5 s, "stay in place"), 6 Dec 2026:
 * "thinking", "waving hello", "explaining with open hands", "cheering with both arms up", "laughing", "hops happily on the spot three times".
 */
export const MOTIONS = {
  t_think: { src: "thinking.001", exact: true, start: 0.1, end: 3.9 },
  // Only the hand-high stretch of each tutor's Tripo wave (6 Dec 2026), played back and forth at runtime (glbClips: pingpong). Per tutor: the clips differ.
  t_wave: { src: "Raising right hand high", start: 0.2, end: 3.8, per: { leo: { src: "Friendly hello wave", start: 2.74, end: 2.93 }, mia: { src: "Waving to a friend", start: 1.42, end: 1.61 } } },
  t_explain: { src: "explaining with open hands", start: 0.1, end: 4.6 },
  t_cheer: { src: "cheering with both arms up", start: 0.1, end: 4.8 },
  t_laugh: { src: "laughing", start: 0.1, end: 4.9 },
  t_hop: { src: "The character hops", start: 0.15, end: 2.0 },
  // Tripo AI idle (7 Dec 2026, "Relaxed Idle Standing", generated once and used for both tutors): "Standing idle in a relaxed natural posture, arms hanging relaxed at the sides with a small gap between each arm and the body, hands a few centimetres away from the hips, shoulders down, hands soft with fingers gently together, slow gentle breathing, very small weight shift, calm and friendly". Played back and forth (glbClips) so the loop has no seam.
  t_idle: { src: "Standing idle in a relaxed natural posture, arms hanging relaxe", start: 0.1, end: 4.9 },
};
