import { EGYPT, MARKET, marketSpots, orangePos } from "./layout";
import { MATH } from "./timeline";
import { SPRITES, type SpriteId } from "./sprites";
import { ANIMAL_FILES } from "../animalFiles";

/**
 * The drawn scenes of the field trip: original SVG made for this page (ASSET_LICENSES.md "Field-trip scenery") plus clay sprites rendered
 * from our own models (sprites.ts). Each scene is a stack of layers in one 1600 x 1000 art box that covers the stage; FieldTrip.tsx moves
 * the layers. Everything is drawn well past the box (bleed), because layers are scaled and shifted by the camera.
 * Server-rendered in its settled state: with no JavaScript or with reduced motion each scene is a finished still.
 */
const rnd = (i: number, k: number) => ((i * 9301 + k * 49297 + 233) % 233280) / 233280; // deterministic 0..1 (same on server and browser)

/** One depth layer. `raster`: the browser may keep it as a picture while it moves (cheap); the two cloths stay vector so their stripes stay sharp at any size. */
export function Layer({ id, depth, raster = true, children }: { id: string; depth: number; raster?: boolean; children: React.ReactNode }) {
  return (
    <svg className={raster ? "tr-l tr-l-r" : "tr-l"} data-l={id} data-depth={depth} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}
export function Sprite({ id, x, y, w, flip = false }: { id: SpriteId; x: number; y: number; w: number; flip?: boolean }) {
  const s = SPRITES[id], h = w * s.ratio;
  return <image href={`${s.base}-${s.widths[1]}.webp`} x={flip ? -x - w : x} y={y} width={w} height={h} transform={flip ? "scale(-1 1)" : undefined} preserveAspectRatio="xMidYMid meet" />;
}

/** The chalk pyramid: the same lines are drawn on the classroom's 3D board (Classroom.tsx `chalkPyramid`), so the two match at the hand-over. Box: 500 x 300. */
export const CHALK = {
  outline: "M250 4 L496 296 L4 296 Z",
  ridge: "M250 4 L318 296",
  courses: ["M196 68 H282", "M142 132 H298", "M88 196 H306", "M40 254 H312"],
} as const;
export function ChalkPyramid() {
  return (
    <svg className="tr-chalk" data-trip="chalk" viewBox="0 0 500 300" aria-hidden="true" focusable="false">
      <g fill="none" stroke="#FFFBE8" strokeLinecap="round" strokeLinejoin="round">
        <path d={CHALK.outline} strokeWidth="7" />
        <path d={CHALK.ridge} strokeWidth="5" opacity=".85" />
        {CHALK.courses.map((d) => <path key={d} d={d} strokeWidth="3.5" opacity=".6" />)}
      </g>
    </svg>
  );
}

/* ---------------------------------------------------------------- Egypt ---------------------------------------------------------------- */
const P = EGYPT.pyramid;
/** A pyramid seen from one corner: a sunlit face, a shaded face, and faint stone courses. */
function Pyramid({ cx, apexY, baseY, halfW, ridge = 0.36, lit = "#EDC585", shade = "#C8944F", uid }: { cx: number; apexY: number; baseY: number; halfW: number; ridge?: number; lit?: string; shade?: string; uid: string }) {
  const rx = cx + halfW * ridge, h = baseY - apexY;
  const tri = `M${cx} ${apexY} L${cx + halfW} ${baseY} L${cx - halfW} ${baseY} Z`;
  return (
    <g>
      <clipPath id={uid}><path d={tri} /></clipPath>
      <path d={tri} fill={lit} />
      <path d={`M${cx} ${apexY} L${cx + halfW} ${baseY} L${rx} ${baseY} Z`} fill={shade} />
      <g clipPath={`url(#${uid})`} stroke="#9C6B33" strokeOpacity=".2" strokeWidth={Math.max(1, h / 150)}>
        {Array.from({ length: Math.round(h / 16) }, (_, i) => <line key={i} x1={cx - halfW} x2={cx + halfW} y1={apexY + 14 + i * 16} y2={apexY + 14 + i * 16} />)}
      </g>
      <path d={`M${cx} ${apexY} L${rx} ${baseY}`} stroke="#FFF1CF" strokeOpacity=".5" strokeWidth="2" />
    </g>
  );
}
const dune = (y: number, amp: number, seed: number, from = -1700, to = 3300) => {
  let d = `M${from} ${y}`;
  for (let x = from; x < to; x += 400) d += ` Q${x + 200} ${y - amp * (0.3 + rnd(x / 400 + 9, seed))} ${x + 400} ${y + amp * (rnd(x / 400 + 9, seed + 2) - 0.5) * 0.5}`;
  return d + ` L${to} 2400 L${from} 2400 Z`;
};

export function EgyptArt() {
  const D = EGYPT.depth, C = EGYPT.cloth, B = EGYPT.block;
  return (
    <div className="tr-art" aria-hidden="true">
      <Layer id="e-sky" depth={D.sky}>
        <defs>
          <linearGradient id="e-sky-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8FD0DE" /><stop offset=".42" stopColor="#F9E3B4" /><stop offset=".62" stopColor="#F7C98C" /><stop offset="1" stopColor="#F2B777" /></linearGradient>
          <radialGradient id="e-sun-g" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFF6DA" stopOpacity=".95" /><stop offset=".35" stopColor="#FFE9B0" stopOpacity=".55" /><stop offset="1" stopColor="#FFE9B0" stopOpacity="0" /></radialGradient>
        </defs>
        <rect x="-2400" y="-1400" width="6400" height="2600" fill="url(#e-sky-g)" />
        <circle cx="560" cy="318" r="330" fill="url(#e-sun-g)" />
        <circle cx="560" cy="318" r="62" fill="#FFF8E4" />
        <g fill="#FFFDF4" opacity=".7">
          <ellipse cx="1180" cy="170" rx="210" ry="13" /><ellipse cx="1290" cy="196" rx="130" ry="9" /><ellipse cx="820" cy="118" rx="120" ry="8" />
        </g>
        <g className="tr-birds" fill="none" stroke="#1F2A44" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round">
          {[[760, 250, 1], [800, 232, 0.8], [838, 258, 0.7], [1360, 290, 0.8], [1396, 276, 0.6]].map(([x, y, s], i) => <path key={i} d={`M${x - 11 * s} ${y - 5 * s} Q${x - 4 * s} ${y - 9 * s} ${x} ${y} Q${x + 4 * s} ${y - 9 * s} ${x + 11 * s} ${y - 5 * s}`} />)}
        </g>
      </Layer>

      <Layer id="e-pyr" depth={D.pyramids}>
        <defs><linearGradient id="e-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F7CF95" stopOpacity="0" /><stop offset="1" stopColor="#F7CF95" stopOpacity=".85" /></linearGradient></defs>
        <Pyramid uid="e-p2" cx={690} apexY={404} baseY={562} halfW={132} lit="#EFCB91" shade="#D2A363" />
        <Pyramid uid="e-p3" cx={1300} apexY={462} baseY={562} halfW={84} lit="#F0CF98" shade="#D6A96B" />
        <Pyramid uid="e-p1" cx={P.cx} apexY={P.apexY} baseY={P.baseY} halfW={P.halfW} />
        <rect x="-1700" y="505" width="5000" height="62" fill="url(#e-haze)" />
        <rect x="-1700" y="560" width="5000" height="1800" fill="#F1C587" />
      </Layer>

      <Layer id="e-dunes" depth={D.dunes}>
        <path d={dune(590, 34, 3)} fill="#EDBB76" />
        {/* the river, far left, with a line of small palms */}
        <path d="M-1700 604 Q-400 590 250 600 Q520 606 640 618 L640 628 Q500 620 250 616 Q-400 608 -1700 622 Z" fill="#2A9D8F" />
        <g fill="#1D6F66">
          {[498, 560, 604].map((x, i) => (
            <path key={x} d={`M${x} 604 q2 -${22 + (i % 3) * 6} -1 -${40 + (i % 3) * 8} q-16 -3 -24 6 q10 -14 24 -10 q-4 -14 -18 -16 q16 -4 22 12 q6 -16 22 -12 q-14 2 -18 16 q14 -4 24 10 q-8 -9 -24 -6 q3 18 3 ${40 + (i % 3) * 8} z`} />
          ))}
        </g>
        <path d={dune(640, 26, 11)} fill="#E7AE66" />
        <g transform="translate(628 548)"><Sprite id="sphinx" x={0} y={0} w={176} /></g>
        <ellipse cx="716" cy="676" rx="104" ry="9" fill="#B97F3F" opacity=".35" />
        {/* the camel from the old backdrop walks the far dunes */}
        <ellipse cx="1218" cy="652" rx="62" ry="7" fill="#B97F3F" opacity=".35" />
        <image href={`${ANIMAL_FILES.camel.base}-400.webp`} x="1160" y={652 - 112 * ANIMAL_FILES.camel.ratio} width="112" height={112 * ANIMAL_FILES.camel.ratio} />
      </Layer>

      <Layer id="e-mid" depth={D.mid}>
        <path d={dune(706, 22, 5)} fill="#E2A65C" />
        {/* the hauling track: packed sand, with the two grooves the sledge leaves behind it */}
        <path d="M-1700 770 Q200 742 900 760 Q1500 776 3300 760 L3300 836 Q1500 846 900 826 Q200 808 -1700 838 Z" fill="#D4984F" />
        <g stroke="#B27A38" strokeWidth="5" strokeLinecap="round" opacity=".75">
          <line data-trip="groove" x1="1700" y1="790" x2={B.x - B.travel + 90} y2="790" /><line data-trip="groove" x1="1700" y1="818" x2={B.x - B.travel + 90} y2="818" />
        </g>
        {/* the stone on its sledge; the jar at the front pours water on the sand ahead */}
        <g data-trip="block" transform={`translate(${B.x - B.travel} ${B.y})`}><g transform={`scale(${B.scale})`}>
          {/* damp sand ahead of the sledge, and the water falling on it */}
          <ellipse cx="-150" cy="14" rx="92" ry="15" fill="#9A6630" opacity=".7" />
          <path d="M-112 -30 Q-140 -22 -156 8" fill="none" stroke="#8FD6E2" strokeWidth="6" strokeLinecap="round" />
          <path d="M-118 -24 Q-150 -12 -170 6" fill="none" stroke="#C6EEF3" strokeWidth="2.5" strokeLinecap="round" opacity=".9" />
          <g stroke="#6E4E2E" strokeWidth="3.5" strokeLinecap="round" fill="none"><path d="M-96 -2 L-1500 -40" /><path d="M-96 6 L-1500 -8" /></g>
          <ellipse cx="6" cy="20" rx="118" ry="12" fill="#8A5A26" opacity=".45" />
          {/* the sledge: two runners turned up at the front */}
          <path d="M-98 2 Q-110 2 -116 -12 L-106 -12 Q-102 -4 -92 -4 L96 -4 L96 12 L-88 12 Q-98 12 -98 2 Z" fill="#8E5F33" />
          <rect x="-92" y="-10" width="188" height="8" rx="2" fill="#B98350" />
          {/* the stone */}
          <g data-trip="stone-face">
          <path d="M-52 -10 L-52 -104 L66 -104 L66 -10 Z" fill="#F3E3C0" />
          <path d="M66 -104 L86 -92 L86 -6 L66 -10 Z" fill="#D2B88A" />
          <path d="M-52 -104 L-32 -116 L86 -116 L86 -92 L66 -104 Z" fill="#FFF6DE" />
          </g>
          <path d="M-52 -40 L66 -40" stroke="#E2CDA0" strokeWidth="2" /><path d="M-34 -76 h36 M14 -58 h38 M-40 -24 h24" stroke="#C9B183" strokeWidth="3" strokeLinecap="round" />
          {/* the water jar, tipped at the front of the sledge */}
          <g transform="translate(-84 -14) rotate(-52)">
            <path d="M-15 -44 Q-24 -18 -13 0 L13 0 Q24 -18 15 -44 Q13 -52 9 -56 L-9 -56 Q-13 -52 -15 -44 Z" fill="#C8693A" />
            <ellipse cx="0" cy="-56" rx="10" ry="4" fill="#7A3A1E" /><path d="M-18 -26 Q0 -20 18 -26" fill="none" stroke="#F3D9A8" strokeWidth="3.5" /><path d="M-17 -14 Q0 -9 17 -14" fill="none" stroke="#8E4423" strokeWidth="2.5" />
          </g>
        </g></g>
      </Layer>

      <Layer id="e-canopy" depth={D.canopy} raster={false}>
        <ellipse cx={C.x + C.w / 2} cy="668" rx="150" ry="16" fill="#8A5A26" opacity=".4" />
        <rect x={C.x + 4} y={C.y + 20} width="9" height="258" rx="3" fill="#8E5F33" /><rect x={C.x + C.w - 13} y={C.y + 20} width="9" height="258" rx="3" fill="#8E5F33" />
        {/* a low table with baskets of oranges: the market, already in view */}
        <rect x={C.x + 22} y="612" width={C.w - 44} height="12" rx="3" fill="#A57A4D" /><rect x={C.x + 34} y="624" width="8" height="42" fill="#8E5F33" /><rect x={C.x + C.w - 42} y="624" width="8" height="42" fill="#8E5F33" />
        <g fill="#F28B22" stroke="#B2500F" strokeWidth="1.2">{[[1352, 594], [1368, 590], [1384, 594], [1368, 578], [1438, 594], [1454, 590], [1446, 580]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="9" />)}</g>
        <Sprite id="basket" x={1334} y={548} w={70} /><Sprite id="basket" x={1418} y={552} w={64} />
        {/* the cloth: a flat striped panel and its valance */}
        <g>{Array.from({ length: C.w / C.stripe }, (_, i) => <rect key={i} x={C.x + i * C.stripe} y={C.y} width={C.stripe + 0.4} height={C.h} fill={i % 2 ? "#FBF4E6" : "#E2793A"} />)}</g>
        <g>{Array.from({ length: C.w / C.stripe }, (_, i) => <path key={i} d={`M${C.x + i * C.stripe} ${C.y + C.h - 0.5} h${C.stripe + 0.4} v8 a${C.stripe / 2} ${C.stripe / 2} 0 0 1 -${C.stripe + 0.4} 0 z`} fill={i % 2 ? "#F1E6D0" : "#CF6A2E"} />)}</g>
      </Layer>

      <Layer id="e-near" depth={D.near}>
        <ellipse cx="1650" cy="930" rx="190" ry="20" fill="#8A5A26" opacity=".4" />
        <Sprite id="palm" x={1392} y={250} w={640} />
      </Layer>

      <Layer id="e-front" depth={D.front}>
        <path d="M-1700 960 Q-300 900 320 946 Q700 972 1100 962 Q2200 934 3300 968 L3300 2400 L-1700 2400 Z" fill="#C98A45" />
        {Array.from({ length: 13 }, (_, i) => {
          const x = -70 + i * 30 + rnd(i, 3) * 22, h = 130 + rnd(i, 5) * 190, lean = (rnd(i, 7) - 0.35) * 150, w = 9 + rnd(i, 11) * 7;
          return <path key={i} d={`M${x - w} 1030 C${x - w} ${1030 - h * 0.5} ${x + lean * 0.5 - w * 0.6} ${1030 - h * 0.85} ${x + lean} ${1030 - h} C${x + lean * 0.6 + w * 0.5} ${1030 - h * 0.75} ${x + w} ${1030 - h * 0.45} ${x + w} 1030 Z`} fill={i % 3 === 0 ? "#3F7F5A" : i % 3 === 1 ? "#2A6149" : "#1D4E3F"} />;
        })}
      </Layer>
    </div>
  );
}

/* ---------------------------------------------------------------- Market ---------------------------------------------------------------- */
/** A woven basket in two parts, so the oranges sit inside it: the back rim is drawn before them, the front after. Origin: the middle of the rim. */
function BasketBack() {
  return <g><ellipse cx="0" cy="0" rx="78" ry="17" fill="#8A5F36" /><ellipse cx="0" cy="3" rx="68" ry="12" fill="#5E3F22" /></g>;
}
function BasketFront() {
  return (
    <g>
      <path d="M-78 0 Q-76 14 -70 20 L-56 78 Q0 92 56 78 L70 20 Q76 14 78 0 Q40 22 0 22 Q-40 22 -78 0 Z" fill="#C99A5B" />
      <path d="M-78 0 Q-40 22 0 22 Q40 22 78 0 Q78 9 74 13 Q38 33 0 33 Q-38 33 -74 13 Q-78 9 -78 0 Z" fill="#A57A4D" />
      <g fill="none" stroke="#8E5F33" strokeWidth="2.5" strokeLinecap="round" opacity=".8"><path d="M-66 40 Q0 58 66 40" /><path d="M-61 58 Q0 76 61 58" /><path d="M-40 34 L-34 82 M-14 36 L-12 87 M14 36 L12 87 M40 34 L34 82" opacity=".55" /></g>
    </g>
  );
}
export function Orange() {
  return (
    <>
      <circle r="21" fill="url(#m-or)" stroke="#B2500F" strokeWidth="1.6" />
      <ellipse cx="-7" cy="-8" rx="6" ry="4" fill="#FFF0C8" opacity=".75" />
      <path d="M0 -20 q9 -12 19 -5 q-9 10 -19 5z" fill="#4E9B3E" />
    </>
  );
}

export function MarketArt() {
  const D = MARKET.depth, S = MARKET.awning.stripe;
  // Server-rendered in the finished state (every orange in its basket, wide layout); FieldTrip.tsx takes over when the page is pinned.
  const sp = marketSpots(false), at = (p: readonly [number, number], k = sp.scale) => `translate(${p[0]} ${p[1]}) scale(${k})`;
  return (
    <div className="tr-art" aria-hidden="true">
      <Layer id="m-back" depth={D.back}>
        <defs>
          <linearGradient id="m-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F3D6A4" /><stop offset="1" stopColor="#FBEBCB" /></linearGradient>
          <radialGradient id="m-or" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#FFC15A" /><stop offset=".55" stopColor="#F28B22" /><stop offset="1" stopColor="#D8661A" /></radialGradient>
        </defs>
        <rect x="-2400" y="-1400" width="6400" height="3800" fill="url(#m-wall)" />
        {/* a sunlit street behind the stall: arches and a slice of sky */}
        {[-520, -60, 400, 860, 1320, 1780].map((x, i) => (
          <g key={x}>
            <path d={`M${x} 760 V${330 + (i % 2) * 24} a130 130 0 0 1 260 0 V760 Z`} fill={i % 2 ? "#BFE6F5" : "#CDEBF2"} />
            <path d={`M${x} 760 V${330 + (i % 2) * 24} a130 130 0 0 1 260 0 V760`} fill="none" stroke="#E2B777" strokeWidth="14" />
            <rect x={x - 30} y="560" width="320" height="200" fill="#EFCB91" opacity=".55" />
          </g>
        ))}
      </Layer>

      <Layer id="m-shelf" depth={D.shelf}>
        {/* stacked crates and sacks to the sides of the stall */}
        <g>
          <rect x="-420" y="470" width="330" height="330" rx="6" fill="#B98350" /><path d="M-420 560 h330 M-420 650 h330 M-420 740 h330" stroke="#8E5F33" strokeWidth="6" />
          <rect x="60" y="560" width="200" height="240" rx="6" fill="#C7925C" /><path d="M60 640 h200 M60 720 h200" stroke="#8E5F33" strokeWidth="5" />
          <path d="M1480 800 Q1466 610 1560 596 Q1668 590 1672 800 Z" fill="#D9C095" /><path d="M1530 598 q32 -26 62 0" fill="none" stroke="#A57A4D" strokeWidth="8" strokeLinecap="round" />
          <rect x="1700" y="520" width="380" height="280" rx="6" fill="#B98350" /><path d="M1700 610 h380 M1700 700 h380" stroke="#8E5F33" strokeWidth="6" />
        </g>
      </Layer>

      <Layer id="m-tutor" depth={D.tutor}>
        <g data-trip="drop"><g data-trip="mia" transform={`translate(${sp.mia.x} ${sp.mia.top}) scale(${sp.mia.s})`}><Sprite id="mia" x={-112} y={0} w={224} /></g></g>
      </Layer>

      <Layer id="m-counter" depth={D.counter}>
        <g data-trip="drop">
        <rect x="-2400" y="760" width="6400" height="2000" fill="#A9743F" />
        <g stroke="#8E5F33" strokeWidth="5" opacity=".7">{Array.from({ length: 30 }, (_, i) => <line key={i} x1={-1700 + i * 170} x2={-1700 + i * 170} y1="790" y2="2400" />)}</g>
        <rect x="-2400" y="684" width="6400" height="80" fill="#D9A56A" /><rect x="-2400" y="684" width="6400" height="10" fill="#E8BD85" /><rect x="-2400" y="760" width="6400" height="14" fill="#8E5F33" opacity=".6" />
        {/* the crate of oranges, on a low riser */}
        <g data-trip="crate" transform={at(sp.crate)}>
          <g data-trip="stand" display={sp.stand ? "inline" : "none"}><rect x="-84" y="56" width="168" height="150" fill="#9A6A3C" /><path d="M-84 100 h168 M-84 150 h168" stroke="#7A5230" strokeWidth="4" /></g>
          <rect x="-112" y="34" width="224" height="26" rx="4" fill="#8E5F33" />
          <path d="M-118 -30 h236 l-10 66 h-216 z" fill="#8A5F36" />
        </g>
        {Array.from({ length: MATH.baskets }, (_, b) => <g key={b} data-trip="basket-back" transform={at(sp.baskets[b])}><BasketBack /></g>)}
        {Array.from({ length: MATH.total }, (_, i) => <g key={i} data-trip="orange" data-testid="trip-orange" transform={at(orangePos(false, i, 1, i % MATH.baskets, Math.floor(i / MATH.baskets)))}><Orange /></g>)}
        <g data-trip="crate" transform={at(sp.crate)}>
          <path d="M-118 -8 h236 l-8 44 h-220 z" fill="#B98350" /><path d="M-118 -8 h236 v9 h-236 z" fill="#D9A56A" /><path d="M-96 14 h192 M-92 26 h184" stroke="#8E5F33" strokeWidth="3" strokeLinecap="round" />
        </g>
        {Array.from({ length: MATH.baskets }, (_, b) => (
          <g key={b} data-trip="basket-front" transform={at(sp.baskets[b])}>
            <BasketFront />
            <text className="tr-count" data-trip="count" data-testid="trip-count" x="0" y="140" textAnchor="middle">{MATH.each}</text>
          </g>
        ))}
        </g>
      </Layer>

      <Layer id="m-awning" depth={D.awning} raster={false}>
        <g>{Array.from({ length: 100 }, (_, i) => <rect key={i} x={-2560 + i * S} y="-1900" width={S + 0.5} height={1900 + 150} fill={i % 2 ? "#FBF4E6" : "#E2793A"} />)}</g>
        <g>{Array.from({ length: 100 }, (_, i) => <path key={i} d={`M${-2560 + i * S} 149.5 h${S + 0.5} v8 a${S / 2} ${S / 2} 0 0 1 -${S + 0.5} 0 z`} fill={i % 2 ? "#F1E6D0" : "#CF6A2E"} />)}</g>
        <rect x="-2560" y="-1900" width="6400" height="2050" fill="url(#m-awn-shade)" />
        <defs><linearGradient id="m-awn-shade" gradientUnits="userSpaceOnUse" x1="0" y1="96" x2="0" y2="150"><stop offset="0" stopColor="#14213D" stopOpacity="0" /><stop offset="1" stopColor="#14213D" stopOpacity=".14" /></linearGradient></defs>
      </Layer>
    </div>
  );
}
