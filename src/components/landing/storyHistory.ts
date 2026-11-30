/**
 * What the next /api/taste request carries as the tutor's story line. The server keeps at most HISTORY_CAP characters per
 * history line (its own rule; we do not change it), so a plain "answer + beats" string lost beats 2-3 and part 2 could
 * repeat them. Here every beat gets a fair share of the cap FIRST, then the short answer fills what is left.
 * Pure: no React, safe to unit-test.
 */
export const HISTORY_CAP = 280;
const ELL = "…";

function cut(s: string, n: number): string {
  const t = s.trim().replace(/\s+/g, " ");
  if (n <= 0) return "";
  if (t.length <= n) return t;
  return n <= 1 ? t.slice(0, n) : t.slice(0, n - 1).trimEnd() + ELL;
}

/** "Told so far: <beat 1> <beat 2> <beat 3> Answer: <reply>", always within `cap` characters, every beat present. */
export function storyDigest(reply: string, beats: readonly string[], cap = HISTORY_CAP): string {
  const head = "Told so far: ";
  const bs = beats.map((b) => b.trim().replace(/\s+/g, " ")).filter(Boolean);
  if (!bs.length) return cut(reply, cap);
  const room = cap - head.length - (bs.length - 1); // spaces between beats
  const full = bs.join(" ");
  let told: string;
  if (full.length <= room) told = full;
  else {
    // A fair share for each beat; short beats give their spare room to the long ones.
    const parts = [...bs];
    let left = room, todo = parts.map((_, i) => i);
    const out: string[] = new Array(parts.length).fill("");
    while (todo.length) {
      const share = Math.floor(left / todo.length);
      const fit = todo.filter((i) => parts[i].length <= share);
      if (!fit.length) { for (const i of todo) out[i] = cut(parts[i], share); break; }
      for (const i of fit) { out[i] = parts[i]; left -= parts[i].length; }
      todo = todo.filter((i) => !fit.includes(i));
    }
    told = out.join(" ");
  }
  const base = head + told;
  const tail = " Answer: ";
  const spare = cap - base.length - tail.length;
  return spare >= 12 ? base + tail + cut(reply, spare) : base.slice(0, cap);
}
