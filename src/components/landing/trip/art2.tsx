import { Layer, Sprite, Orange } from "./art";
import { BOOK, SPACE, orbitPoint, phasePath, spaceLabels, spaceSpots, storySpots } from "./layout";

/**
 * The later scenes of the field trip (ASSET_LICENSES.md "Field-trip scenery"): outer space, the storybook page and the Moon that carries
 * the eye from the market's last orange, through space, onto the page. All original SVG drawn for this page.
 * Server-rendered in the settled state (wide layout); FieldTrip.tsx places things for the screen's shape and moves them when pinned.
 */
const rnd = (i: number, k: number) => ((i * 9301 + k * 49297 + 233) % 233280) / 233280;

/** The Moon's face in a 60 x 60 box (radius 21, like the orange it grows out of). */
export function MoonFace({ uid }: { uid: string }) {
  return (
    <g>
      <defs>
        <radialGradient id={`${uid}-g`} cx=".4" cy=".36" r=".75"><stop offset="0" stopColor="#FFFBEA" /><stop offset=".7" stopColor="#F1E6C4" /><stop offset="1" stopColor="#D9CBA3" /></radialGradient>
        <clipPath id={`${uid}-c`}><circle r="21" /></clipPath>
      </defs>
      <circle r="21" fill={`url(#${uid}-g)`} />
      <g fill="#CDBE95" opacity=".75" clipPath={`url(#${uid}-c)`}>
        <circle cx="-8" cy="-6" r="4.6" /><circle cx="7" cy="3" r="3.4" /><circle cx="-3" cy="9" r="2.6" /><circle cx="10" cy="-9" r="2.2" /><circle cx="-13" cy="5" r="1.8" /><circle cx="2" cy="-13" r="1.6" />
      </g>
    </g>
  );
}

/** The carrier: one element that is the last orange, then the Moon in space, then (handed over) the Moon on the page. Pinned only; FieldTrip.tsx places it. */
export function Carrier() {
  return (
    <svg className="tr-carrier" data-trip="carrier" viewBox="-30 -30 60 60" aria-hidden="true" focusable="false">
      <defs><radialGradient id="cr-glow" cx=".5" cy=".5" r=".5"><stop offset=".62" stopColor="#FFF3C4" stopOpacity=".5" /><stop offset="1" stopColor="#FFF3C4" stopOpacity="0" /></radialGradient></defs>
      <circle data-trip="carrier-glow" r="30" fill="url(#cr-glow)" />
      <g data-trip="carrier-moon"><MoonFace uid="cr-m" /></g>
      {/* the half that faces away from the Sun (the Sun is to the left) */}
      <path data-trip="carrier-shade" d="M0 -21 A21 21 0 0 1 0 21 Z" fill="#141B3A" opacity=".86" />
      <g data-trip="carrier-orange"><Orange /></g>
    </svg>
  );
}

const STARS = [
  { n: 90, seed: 1, r: [1.1, 2.2], fill: "#FFFFFF" },
  { n: 46, seed: 5, r: [1.8, 3.4], fill: "#8FD3FF" },
  { n: 34, seed: 9, r: [2, 3.8], fill: "#FFD66B" },
] as const;
function Stars({ group, from = -900, to = 2500, top = -500, bottom = 1500 }: { group: number; from?: number; to?: number; top?: number; bottom?: number }) {
  const g = STARS[group];
  return (
    <g className={`tr-tw tr-tw${group + 1}`} fill={g.fill}>
      {Array.from({ length: g.n }, (_, i) => {
        const x = from + rnd(i, g.seed) * (to - from), y = top + rnd(i, g.seed + 1) * (bottom - top), r = g.r[0] + rnd(i, g.seed + 2) * (g.r[1] - g.r[0]);
        return group === 0 ? <circle key={i} cx={x.toFixed(0)} cy={y.toFixed(0)} r={r.toFixed(1)} opacity={(0.45 + rnd(i, 4) * 0.55).toFixed(2)} />
          : <path key={i} d={`M${x.toFixed(0)} ${(y - r * 2.4).toFixed(1)} q${(r * 0.35).toFixed(1)} ${(r * 2.05).toFixed(1)} ${(r * 2.4).toFixed(1)} ${(r * 2.4).toFixed(1)} q-${(r * 2.05).toFixed(1)} ${(r * 0.35).toFixed(1)} -${(r * 2.4).toFixed(1)} ${(r * 2.4).toFixed(1)} q-${(r * 0.35).toFixed(1)} -${(r * 2.05).toFixed(1)} -${(r * 2.4).toFixed(1)} -${(r * 2.4).toFixed(1)} q${(r * 2.05).toFixed(1)} -${(r * 0.35).toFixed(1)} ${(r * 2.4).toFixed(1)} -${(r * 2.4).toFixed(1)}z`} opacity={(0.7 + rnd(i, 6) * 0.3).toFixed(2)} />;
      })}
    </g>
  );
}
/** Three star patterns, joined with faint lines and a soft glow. Decorative: they are not labelled and not a star map. */
const PATTERNS: readonly (readonly [number, number])[][] = [
  [[170, 250], [262, 228], [338, 262], [420, 300], [452, 386], [560, 404], [588, 322]],
  [[1180, 120], [1250, 196], [1330, 150], [1404, 232], [1486, 172]],
  [[330, 720], [392, 650], [470, 700], [560, 640], [622, 716]],
];
const KEY = [["Full", "Moon", 0], ["Last", "Quarter", 0.25], ["New", "Moon", 0.5], ["First", "Quarter", 0.75]] as const;

export function SpaceArt() {
  const D = SPACE.depth, sp = spaceSpots(false), [ex, ey] = sp.earth, still = orbitPoint(false, 0), lab = spaceLabels(false);
  return (
    <div className="tr-art tr-art-space" aria-hidden="true">
      <Layer id="s-sky" depth={D.sky}>
        <defs>
          <linearGradient id="s-sky-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1B2A5E" /><stop offset=".5" stopColor="#101A40" /><stop offset="1" stopColor="#0A1130" /></linearGradient>
          <radialGradient id="s-neb1" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#3D6BE0" stopOpacity=".42" /><stop offset="1" stopColor="#3D6BE0" stopOpacity="0" /></radialGradient>
          <radialGradient id="s-neb2" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#2A9D8F" stopOpacity=".3" /><stop offset="1" stopColor="#2A9D8F" stopOpacity="0" /></radialGradient>
          <linearGradient id="s-sun" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#FFD66B" stopOpacity=".3" /><stop offset=".5" stopColor="#FFD66B" stopOpacity=".05" /><stop offset="1" stopColor="#FFD66B" stopOpacity="0" /></linearGradient>
        </defs>
        <rect x="-2400" y="-1400" width="6400" height="3800" fill="url(#s-sky-g)" />
        <ellipse cx="1250" cy="760" rx="720" ry="330" fill="url(#s-neb1)" /><ellipse cx="300" cy="180" rx="620" ry="280" fill="url(#s-neb2)" />
        {/* the side the Sun is on */}
        <rect x="-2400" y="-1400" width="3600" height="3800" fill="url(#s-sun)" />
        <Stars group={0} />
      </Layer>
      <Layer id="s-const" depth={D.constellations}>
        <defs><filter id="s-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" /></filter></defs>
        {PATTERNS.map((pts, k) => (
          <g key={k}>
            <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#8FD3FF" strokeWidth="7" strokeOpacity=".35" filter="url(#s-glow)" />
            <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#BFE6FF" strokeWidth="1.6" strokeOpacity=".7" />
            {pts.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="11" fill="#8FD3FF" opacity=".3" filter="url(#s-glow)" /><circle cx={x} cy={y} r="4.2" fill="#F4FBFF" /></g>)}
          </g>
        ))}
      </Layer>
      <Layer id="s-stars" depth={D.stars}><Stars group={1} /><Stars group={2} /></Layer>
      <Layer id="s-planet" depth={D.planet}>
        <g transform="rotate(-16 250 830)" opacity=".9">
          <path d="M172 830 a78 18 0 0 1 156 0" fill="none" stroke="#F6D38A" strokeWidth="6" strokeOpacity=".6" />
          <circle cx="250" cy="830" r="40" fill="#E0922E" /><circle cx="238" cy="818" r="40" fill="#FFD98A" opacity=".35" />
          <path d="M172 830 a78 18 0 0 0 156 0" fill="none" stroke="#F6D38A" strokeWidth="6" />
        </g>
      </Layer>
      <Layer id="s-system" depth={D.system}>
        <defs>
          <radialGradient id="s-earth" cx=".3" cy=".4" r=".8"><stop offset="0" stopColor="#6FC6F2" /><stop offset=".7" stopColor="#2B7FD0" /><stop offset="1" stopColor="#1B4F9C" /></radialGradient>
          <clipPath id="s-earth-c"><circle r="1" /></clipPath>
        </defs>
        {/* sunlight: it comes from the left, in straight lines */}
        <g data-trip="rays" stroke="#FFD66B" strokeWidth="4" strokeLinecap="round" fill="none">
          {[-1, 0, 1].map((i) => <g key={i} data-ray={i} transform={`translate(${lab.rays[i + 1].x} ${lab.rays[i + 1].y})`}><path data-trip="ray-line" d={`M-${lab.rayLen} 0 H-70`} strokeOpacity=".5" strokeDasharray="2 16" /><path d="M-96 -14 L-70 0 L-96 14" strokeOpacity=".9" /></g>)}
        </g>
        <text data-trip="sunlabel" className="tr-svg-label tr-svg-sun" x={lab.sun.x} y={lab.sun.y}>Sunlight</text>
        <circle data-trip="ring" cx={ex} cy={ey} r={sp.R} fill="none" stroke="#BFE6FF" strokeOpacity=".45" strokeWidth="2.5" strokeDasharray="3 12" strokeLinecap="round" />
        {/* each name is two words, so phones can stack the side names in two lines */}
        {KEY.map(([a, b, turn]) => { const k = lab.keys[String(turn)]; return <text key={a} data-trip="key" data-turn={turn} className="tr-svg-label" x={k.x} y={k.y} style={{ textAnchor: k.anchor }}><tspan>{a}</tspan><tspan dx=".3em">{b}</tspan></text>; })}
        <g data-trip="earth" transform={`translate(${ex} ${ey}) scale(${sp.er})`}>
          <circle r="1" fill="url(#s-earth)" />
          <g clipPath="url(#s-earth-c)" fill="#5DB36A"><path d="M-.7 -.5 q.3 -.3 .6 -.1 q.2 .3 -.1 .5 q-.1 .4 -.4 .3 q-.3 -.3 -.1 -.7z" /><path d="M.1 .1 q.4 -.2 .6 .1 q0 .5 -.3 .7 q-.4 -.1 -.3 -.8z" /><path d="M.2 -.8 q.4 0 .5 .3 q-.3 .2 -.5 -.3z" /></g>
          {/* night on the side away from the Sun */}
          <path d="M0 -1 A1 1 0 0 1 0 1 Z" fill="#0A1130" opacity=".72" />
          <circle r="1" fill="none" stroke="#BFE6FF" strokeOpacity=".5" strokeWidth=".04" />
        </g>
        <text data-trip="scale" className="tr-svg-label tr-svg-small" x={lab.scale.x} y={lab.scale.y}>Not to scale</text>
        {/* the Moon of the still picture (no JavaScript, reduced motion); when pinned the carrier is the Moon */}
        <g className="tr-still" transform={`translate(${still[0]} ${still[1]}) scale(${sp.mr / 21})`}><MoonFace uid="s-still" /><path d="M0 -21 A21 21 0 0 1 0 21 Z" fill="#141B3A" opacity=".86" /></g>
      </Layer>
    </div>
  );
}
/** The small picture of the Moon as it looks from Earth. FieldTrip.tsx rewrites the bright part for the Moon's place on its orbit. */
export function FromEarth({ label, name }: { label: string; name: string }) {
  return (
    <figure className="tr-fe" data-testid="trip-from-earth">
      <svg viewBox="-34 -34 68 68" width="96" height="96" aria-hidden="true" focusable="false">
        <circle r="30" fill="#232C52" stroke="#BFE6FF" strokeOpacity=".4" strokeWidth="1.2" />
        <path data-trip="phase" d={phasePath(0.5, 30)} fill="#F6EED2" />
      </svg>
      <figcaption><span className="tr-fe-l">{label}</span><span className="tr-fe-n" data-trip="phase-name" data-testid="trip-phase">{name}</span></figcaption>
    </figure>
  );
}

/* ---------------------------------------------------------------- storybook ---------------------------------------------------------------- */
/** The fox, facing right, low to the ground. Origin: between its paws, on the ground. Two leg poses for the slow steps. */
function Fox() {
  return (
    <g>
      <ellipse cx="6" cy="2" rx="62" ry="6" fill="#050A1E" opacity=".35" />
      <path d="M-58 -44 Q-104 -60 -112 -26 Q-96 -10 -70 -24 Q-56 -30 -50 -36 Z" fill="#E2793A" /><path d="M-112 -26 Q-104 -44 -92 -40 Q-90 -24 -100 -18 Z" fill="#FFF4E0" />
      <g data-trip="fox-a" fill="#3A2418"><path d="M-40 -22 L-48 0 h10 l6 -20z" /><path d="M-22 -20 L-18 0 h10 l-4 -22z" /><path d="M22 -22 L14 0 h10 l8 -20z" /><path d="M40 -22 L46 0 h10 l-6 -24z" /></g>
      <g data-trip="fox-b" fill="#3A2418" display="none"><path d="M-44 -22 L-36 0 h10 l-6 -22z" /><path d="M-20 -20 L-30 0 h10 l8 -18z" /><path d="M26 -22 L34 0 h10 l-8 -22z" /><path d="M38 -22 L28 0 h10 l10 -20z" /></g>
      <path d="M-56 -46 Q-40 -64 0 -60 Q40 -60 54 -44 Q58 -26 44 -18 Q0 -10 -46 -18 Q-62 -28 -56 -46 Z" fill="#E2793A" />
      <path d="M-30 -20 Q0 -12 36 -19 Q20 -28 -10 -27 Z" fill="#FFF4E0" opacity=".9" />
      <g transform="translate(58 -58)">
        <path d="M-20 -6 L-16 -36 L0 -16 Z" fill="#E2793A" /><path d="M2 -16 L16 -38 L22 -8 Z" fill="#E2793A" /><path d="M-15 -12 L-14 -28 L-5 -16 Z" fill="#3A2418" /><path d="M7 -16 L15 -30 L18 -12 Z" fill="#3A2418" />
        <path d="M-24 -4 Q-22 -22 2 -22 Q26 -20 30 -2 L52 12 Q30 22 6 20 Q-20 18 -24 -4 Z" fill="#E2793A" />
        <path d="M-10 14 Q14 4 52 12 Q30 22 6 20 Z" fill="#FFF4E0" /><circle cx="50" cy="11" r="4.2" fill="#1B1420" /><circle cx="14" cy="-2" r="3.4" fill="#1B1420" /><circle cx="15" cy="-3" r="1.1" fill="#fff" />
      </g>
    </g>
  );
}
/** The sleeping dog, curled up, with its kennel behind it. Origin: on the ground under the dog. */
function Dog() {
  return (
    <g>
      <g transform="translate(96 0)">
        <path d="M-70 0 V-86 L0 -140 L70 -86 V0 Z" fill="#7A4A2E" /><path d="M-84 -80 L0 -146 L84 -80 L72 -70 L0 -124 L-72 -70 Z" fill="#B4441F" /><path d="M-32 0 V-46 a32 32 0 0 1 64 0 V0 Z" fill="#2A160E" />
      </g>
      <ellipse cx="-10" cy="2" rx="78" ry="7" fill="#050A1E" opacity=".4" />
      <path d="M-70 -6 Q-78 -44 -30 -50 Q24 -56 46 -30 Q58 -10 40 0 L-56 0 Q-68 0 -70 -6 Z" fill="#B98350" />
      <path d="M44 -8 Q70 -10 66 6 Q40 10 20 2 Z" fill="#A06E40" />
      <g transform="translate(-52 -22)"><path d="M-22 6 Q-26 -18 0 -20 Q24 -18 26 4 Q20 18 0 18 Q-18 18 -22 6 Z" fill="#C99A5B" /><path d="M-18 -10 Q-34 -6 -28 14 Q-18 10 -14 -2 Z" fill="#7A4A2E" /><path d="M-6 4 q6 5 12 0" fill="none" stroke="#2A160E" strokeWidth="2.6" strokeLinecap="round" /><ellipse cx="-20" cy="12" rx="5" ry="3.6" fill="#2A160E" /></g>
      <g className="tr-zzz" fill="#FFF4E0" fontFamily="var(--display)" fontWeight="800"><text x="-34" y="-66" fontSize="22">z</text><text x="-14" y="-90" fontSize="30">z</text><text x="12" y="-120" fontSize="40">z</text></g>
    </g>
  );
}
const hill = (y: number, amp: number, seed: number) => {
  let d = `M-1800 ${y}`;
  for (let x = -1800; x < 3400; x += 520) d += ` Q${x + 260} ${y - amp * (0.4 + rnd(x / 520 + 7, seed))} ${x + 520} ${y + amp * (rnd(x / 520 + 7, seed + 3) - 0.5) * 0.4}`;
  return d + " L3400 2600 L-1800 2600 Z";
};

export function BookArt() {
  const sp = storySpots(false), m = BOOK.margin, L = BOOK.cx - BOOK.w / 2, pw = 1600 + 2 * m;
  return (
    <div className="tr-art tr-art-book" aria-hidden="true">
      <Layer id="b-book" depth={0.5}>
        <defs>
          <linearGradient id="b-sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1B2A5E" /><stop offset=".5" stopColor="#101A40" /><stop offset="1" stopColor="#0A1130" /></linearGradient>
          <clipPath id="b-page"><rect x="0" y="0" width="1600" height="1000" rx="10" /></clipPath>
          <radialGradient id="b-moonlight" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFF3C4" stopOpacity=".34" /><stop offset="1" stopColor="#FFF3C4" stopOpacity="0" /></radialGradient>
          <radialGradient id="b-glow" cx=".5" cy=".5" r=".5"><stop offset=".62" stopColor="#FFF3C4" stopOpacity=".5" /><stop offset="1" stopColor="#FFF3C4" stopOpacity="0" /></radialGradient>
          <linearGradient id="b-gutter" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#3A2A18" stopOpacity="0" /><stop offset="1" stopColor="#3A2A18" stopOpacity=".28" /></linearGradient>
        </defs>
        {/* the desk the book lies on, the cover, and the two pages */}
        <rect data-trip="wood" x="-9000" y="-7000" width="20000" height="15000" fill={BOOK.wood} />
        <g data-trip="grain" stroke="#A67F52" strokeWidth="6" opacity=".35">{Array.from({ length: 16 }, (_, i) => <path key={i} d={`M-9000 ${-3400 + i * 520} q5000 ${90 - (i % 3) * 70} 20000 0`} fill="none" />)}</g>
        <rect x={L - 16} y={BOOK.cy - BOOK.h / 2 + 14} width={BOOK.w + 32} height={BOOK.h} rx="26" fill="#3A2A18" opacity=".28" />
        <rect x={L} y={BOOK.cy - BOOK.h / 2} width={BOOK.w} height={BOOK.h} rx="22" fill="#E76F51" />
        <rect x={L + 30} y={-m} width={pw} height={1000 + 2 * m} rx="8" fill="#FBF4E6" />
        <rect x={-m} y={-m} width={pw} height={1000 + 2 * m} rx="8" fill="#FFF8EA" />
        <rect x={-m - 220} y={-m} width="220" height={1000 + 2 * m} fill="url(#b-gutter)" /><rect x={-m} y={-m} width="130" height={1000 + 2 * m} fill="url(#b-gutter)" transform={`translate(${-2 * m + 130} 0) scale(-1 1)`} opacity=".7" />
        {/* the left page: lines of story, drawn (the words themselves are in the page, as text) */}
        <g stroke="#B9AB93" strokeWidth="16" strokeLinecap="round" opacity=".75">{Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${L + 190} ${150 + i * 84} h${i % 4 === 3 ? 760 : 1320}`} />)}</g>
        <path d={`M${L + 190} 960 h220`} stroke="#E2793A" strokeWidth="14" strokeLinecap="round" />
        {/* the right page: the picture */}
        <g clipPath="url(#b-page)">
          <rect x="0" y="0" width="1600" height="1000" fill="url(#b-sky)" />
          <g data-trip="b-stars"><Stars group={0} from={-60} to={1700} top={-40} bottom={900} /><Stars group={2} from={-60} to={1700} top={-20} bottom={620} /></g>
          <circle data-trip="b-light" cx={sp.moon[0]} cy={sp.moon[1]} r="430" fill="url(#b-moonlight)" />
          <g data-trip="b-ground" transform={`translate(0 ${sp.drop})`}>
            <path d={hill(640, 120, 2)} fill="#1A2C5A" /><path d={hill(720, 80, 6)} fill="#17335A" />
            <g fill="#12264A">{[90, 250, 1330, 1490].map((x, i) => <path key={x} d={`M${x} 720 l${34 + i * 4} -${150 + i * 18} l${34 + i * 4} ${150 + i * 18} z`} />)}</g>
            <path d={hill(800, 34, 11)} fill="#1D4E55" />
            <path d="M-1800 800 h5200" stroke="#3E7F6C" strokeWidth="5" opacity=".5" />
            <ellipse data-trip="b-spot" cx={sp.dog} cy="760" rx="250" ry="150" fill="#FFF3C4" opacity="0" />
            <g data-trip="fox" transform={`translate(${sp.fox[1]} 800) scale(${sp.scale})`} data-testid="trip-fox"><Fox /></g>
            <g data-trip="dog" transform={`translate(${sp.dog} 800) scale(${sp.scale})`}><Dog /></g>
          </g>
          <g data-trip="page-moon" transform={`translate(${sp.moon[0]} ${sp.moon[1]}) scale(${sp.moon[2] / 21})`}><circle r="30" fill="url(#b-glow)" /><MoonFace uid="b-m" /></g>
        </g>
      </Layer>
      <Layer id="b-front" depth={1.1}>
        <g data-trip="reader" display={sp.mia ? "inline" : "none"}><Sprite id="mia" x={1345} y={385} w={280} /></g>
      </Layer>
    </div>
  );
}
