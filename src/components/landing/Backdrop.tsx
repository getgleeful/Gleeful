import AnimalPic from "./AnimalPic";
import { PLACEMENTS, type Beat } from "./animals";

/**
 * The richer backdrop (stage E): three layers per scene, all original SVG / CSS drawn for this project (ASSET_LICENSES.md "Backdrop scenery"):
 *   sky        stars that twinkle slowly, three planets and a soft nebula (`SkyLayer`)
 *   midground  jungle and palm silhouettes with small far pyramids, drifting a little as the page scrolls (`MidLayer`, parallax in ParallaxDriver)
 *   animals    clay animals rendered from our own models, standing at the bottom of the scene (animals.ts places them)
 * Everything is decorative (aria-hidden, pointer-events none) and sits BEHIND the words: the sky and midground use a negative z-index so a
 * beat's scrim covers them where text is, and the animals take only free corners. Reduced motion: no twinkle, no parallax (landing-fx.css).
 * Server-rendered, so it works with no JavaScript.
 */
const rnd = (i: number, k: number) => ((i * 9301 + k * 49297 + 233) % 233280) / 233280; // deterministic 0..1 (the same on the server and in the browser)

const planet = (cx: number, cy: number, r: number) => ({ cx, cy, r });

/** `planets`: which of the three planets to draw (ring, bands, moon) and where, in the 1440 x 500 box of the layer. */
export function SkyLayer({ uid, count = 70, planets = true }: { uid: string; count?: number; planets?: boolean }) {
  const u = (n: string) => `${uid}-${n}`;
  const ring = planet(1010, 120, 30), bands = planet(390, 92, 22), moon = planet(700, 62, 15);
  return (
    <svg className="lp-bd-sky" viewBox="0 0 1440 500" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={u("n1")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#8A74E0" stopOpacity=".42" /><stop offset="1" stopColor="#8A74E0" stopOpacity="0" /></radialGradient>
        <radialGradient id={u("n2")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#2FB5A8" stopOpacity=".3" /><stop offset="1" stopColor="#2FB5A8" stopOpacity="0" /></radialGradient>
        <radialGradient id={u("n3")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FF7AA8" stopOpacity=".28" /><stop offset="1" stopColor="#FF7AA8" stopOpacity="0" /></radialGradient>
        <radialGradient id={u("p1")} cx=".35" cy=".3" r=".85"><stop offset="0" stopColor="#FFE29A" /><stop offset="1" stopColor="#E0922E" /></radialGradient>
        <radialGradient id={u("p2")} cx=".35" cy=".3" r=".85"><stop offset="0" stopColor="#8FE3D6" /><stop offset="1" stopColor="#1E8F8A" /></radialGradient>
        <radialGradient id={u("p3")} cx=".35" cy=".3" r=".85"><stop offset="0" stopColor="#FFF6E3" /><stop offset="1" stopColor="#CDBFA8" /></radialGradient>
        <clipPath id={u("c2")}><circle cx={bands.cx} cy={bands.cy} r={bands.r} /></clipPath>
      </defs>
      <ellipse cx="300" cy="150" rx="420" ry="150" fill={`url(#${u("n1")})`} />
      <ellipse cx="1100" cy="230" rx="380" ry="140" fill={`url(#${u("n2")})`} />
      <ellipse cx="760" cy="60" rx="300" ry="90" fill={`url(#${u("n3")})`} />
      {[0, 1, 2].map((g) => (
        <g key={g} className={`lp-tw lp-tw${g + 1}`} fill="#FFFFFF">
          {Array.from({ length: Math.ceil(count / 3) }, (_, j) => {
            const i = j * 3 + g, r = i % 11 === 0 ? 2.2 : i % 4 === 0 ? 1.5 : 1.05;
            return <circle key={j} cx={Math.round(rnd(i, 1) * 1440)} cy={Math.round(rnd(i, 2) * 440) + 8} r={r} opacity={0.5 + rnd(i, 3) * 0.5} />;
          })}
        </g>
      ))}
      {planets && (
        <>
          {/* ringed planet: back half of the ring, the ball, then the front half of the ring */}
          <g transform={`rotate(-18 ${ring.cx} ${ring.cy})`}>
            <path d={`M${ring.cx - 58} ${ring.cy} a58 14 0 0 1 116 0`} fill="none" stroke="#F6D38A" strokeWidth="5" strokeOpacity=".7" />
            <circle cx={ring.cx} cy={ring.cy} r={ring.r} fill={`url(#${u("p1")})`} />
            <path d={`M${ring.cx - 58} ${ring.cy} a58 14 0 0 0 116 0`} fill="none" stroke="#F6D38A" strokeWidth="5" />
          </g>
          {/* banded planet */}
          <circle cx={bands.cx} cy={bands.cy} r={bands.r} fill={`url(#${u("p2")})`} />
          <g clipPath={`url(#${u("c2")})`} stroke="#FFFFFF" strokeOpacity=".35" strokeWidth="4">
            <line x1={bands.cx - 30} y1={bands.cy - 8} x2={bands.cx + 30} y2={bands.cy - 14} /><line x1={bands.cx - 30} y1={bands.cy + 6} x2={bands.cx + 30} y2={bands.cy + 2} /><line x1={bands.cx - 30} y1={bands.cy + 18} x2={bands.cx + 30} y2={bands.cy + 14} />
          </g>
          {/* a small moon with craters */}
          <circle cx={moon.cx} cy={moon.cy} r={moon.r} fill={`url(#${u("p3")})`} />
          <circle cx={moon.cx - 5} cy={moon.cy - 3} r="3.2" fill="#B9AB93" opacity=".6" /><circle cx={moon.cx + 5} cy={moon.cy + 5} r="2.4" fill="#B9AB93" opacity=".6" />
        </>
      )}
    </svg>
  );
}

/** A palm: a leaning trunk and six fronds. (x, ground y, height, lean). */
const palm = (x: number, y: number, h: number, lean: number) => {
  const tx = x + lean, ty = y - h;
  const fr = [-1.3, -0.75, -0.25, 0.25, 0.75, 1.3].map((a, k) => {
    const len = h * (0.42 + (k % 2) * 0.08), ex = tx + Math.sin(a) * len, ey = ty + 6 - Math.cos(a) * len * 0.22 + Math.abs(a) * len * 0.2;
    return `M${tx} ${ty} Q${(tx + ex) / 2} ${ty - len * 0.32} ${ex} ${ey} Q${(tx + ex) / 2} ${ty - len * 0.1} ${tx} ${ty + 4}Z`;
  }).join("");
  return `M${x - 3.5} ${y} Q${x + lean * 0.3} ${y - h * 0.5} ${tx - 2} ${ty} L${tx + 2} ${ty} Q${x + lean * 0.3 + 3} ${y - h * 0.5} ${x + 3.5} ${y}Z ${fr}`;
};
const canopy = (seed: number, base: number, amp: number) => {
  let d = `M0 ${base + 60} L0 ${base}`;
  for (let x = 0; x <= 1440; x += 48) d += ` Q${x + 12} ${base - amp * (0.4 + rnd(x / 48, seed))} ${x + 24} ${base - amp * 0.15 * rnd(x / 48, seed + 3)} T${x + 48} ${base}`;
  return d + ` L1440 ${base + 60}Z`;
};

/** Jungle and palm silhouettes with small far pyramids, in two depths. `tone`: warm dusk (the past) or deep night green (the Nile at night). */
export function MidLayer({ tone = "warm" }: { tone?: "warm" | "night" }) {
  const far = tone === "warm" ? "#7FA17A" : "#2B5A55", near = tone === "warm" ? "#3F7358" : "#17413F", pyr = tone === "warm" ? "#E3B67C" : "#3B4A6B";
  const palms = [770, 1405].map((x, i) => palm(x, 330, 150 + rnd(i, 4) * 40, (rnd(i, 5) - 0.5) * 40)).join(" ");
  return (
    <svg className="lp-bd-mid" viewBox="0 0 1440 340" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <g className="lp-bd-far">
        <path d="M980 250 L1050 170 L1120 250Z" fill={pyr} opacity=".7" /><path d="M1090 250 L1136 196 L1182 250Z" fill={pyr} opacity=".6" />
        <path d={canopy(1, 296, 30)} fill={far} opacity=".75" />
      </g>
      <g className="lp-bd-near">
        <path d={canopy(7, 318, 26)} fill={near} opacity=".9" />
        <path d={palms} fill={near} />
      </g>
    </svg>
  );
}

export function Backdrop({ beat }: { beat: Beat | "safe" }) {
  const animals = PLACEMENTS.filter((p) => p.beat === beat);
  return (
    <div className={`lp-bd lp-bd-${beat}`} aria-hidden="true" data-par data-testid={`backdrop-${beat}`}>
      {beat === "past" && <MidLayer tone="warm" />}
      {beat === "safe" && <SkyLayer uid="bd-s" count={90} />}
      {animals.map((a) => <AnimalPic key={a.id} id={a.id} />)}
    </div>
  );
}
