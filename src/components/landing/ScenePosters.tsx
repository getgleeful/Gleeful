import type { SceneId } from "./scenes";
import { Teachers } from "./Posters";

/**
 * Still posters for the six landing scenes (docs/LANDING_DIRECTION.md section 6, fallback 1): what a visitor sees with no
 * JavaScript, no WebGL, reduced motion or before the 3D stage is ready. Drawn in SVG for this project (ASSET_LICENSES.md
 * "Landing scene posters"): simple shapes, pretend pictures, not reconstructions; no flags, people of history, gods or
 * sacred objects. Colours are the landing tokens (landing.css), so the poster, the page and later the 3D sky agree.
 */
const C = {
  ink: "#1F2A44", paper: "#FBF4E6", teal: "#2A8F80", orange: "#E2793A", mustard: "#DEB040",
  sand: "#F2D7A6", sandDeep: "#E3B872", terracotta: "#C9603E", terraLight: "#F0B48E", dusk: "#2B3866", duskLow: "#E98A5A", space: "#141B33",
};

const TEACHERS_EGYPT = <Teachers x={236} y={226} />;
const art: Record<SceneId, React.ReactNode> = {
  classroom: (
    <>
      <rect width="400" height="300" fill="#DCE3D6" />
      <rect y="170" width="400" height="60" fill="#A9CDB4" />
      <rect x="96" y="34" width="208" height="112" rx="6" fill={C.mustard} />
      <rect x="106" y="44" width="188" height="92" rx="4" fill="#1E4D3A" />
      <path d="M140 92 q20 -22 40 0 t40 0 t40 0" stroke={C.paper} strokeOpacity=".75" strokeWidth="5" fill="none" strokeLinecap="round" />
      <rect x="18" y="60" width="58" height="80" rx="4" fill="#CFE4F2" stroke={C.paper} strokeWidth="5" />
      <rect y="230" width="400" height="70" fill="#C9B89A" />
      <ellipse cx="200" cy="262" rx="150" ry="26" fill="#C2577B" />
      <Teachers x={214} y={202} />
    </>
  ),
  egypt: (
    <>
      {/* A warm dusk, drawn with flat bands (no gradient ids, so the picture can sit on the page several times): apricot sky, a glowing sun, lit and shaded pyramid faces, dunes, a palm. */}
      <rect width="400" height="300" fill="#FBE3B4" />
      {Array.from({ length: 20 }, (_, i) => { const t = i / 19, c = [0xF4, 0xC4, 0x86].map((a, k) => Math.round(a + ([0xFD, 0xEF, 0xD3][k] - a) * t)); return <rect key={i} y={i * 9} width="400" height="10" fill={`rgb(${c.join(",")})`} />; })}
      {Array.from({ length: 16 }, (_, i) => <circle key={i} cx="318" cy="96" r={100 - i * 4.4} fill="#FFF2CF" opacity=".035" />)}
      <circle cx="318" cy="96" r="30" fill="#F7BE45" />
      <path d="M0 196 q70 -26 150 -8 t170 -4 t80 6 v40 h-400z" fill="#EFCC96" />
      <path d="M60 222 L150 92 L240 222z" fill="#E9BC78" />
      <path d="M150 92 L240 222 L184 222z" fill="#C48F4E" />
      <g stroke="#B27B3D" strokeOpacity=".35" strokeWidth="1.4">
        {[122, 150, 178, 204].map((y) => { const t = (y - 92) / 130; return <line key={y} x1={150 - 90 * t} y1={y} x2={150 + 90 * t} y2={y} />; })}
      </g>
      <path d="M230 222 L290 136 L350 222z" fill="#EFC98C" />
      <path d="M290 136 L350 222 L314 222z" fill="#CE9A5B" />
      <rect y="214" width="400" height="86" fill={C.sand} />
      <path d="M0 246 q90 -22 190 -8 t210 -4 v70 h-400z" fill="#EBCB92" />
      <path d="M0 270 q120 -16 240 -2 t160 -6 v38 h-400z" fill="#E3BC7E" />
      <path d="M40 244 q-6 -50 8 -86" stroke="#8A6A3C" strokeWidth="8" fill="none" strokeLinecap="round" />
      {[-60, -20, 20, 60].map((r) => <ellipse key={r} cx="48" cy="152" rx="30" ry="9" fill="#4F8A4A" transform={`rotate(${r} 48 154) translate(22 0)`} />)}
      {TEACHERS_EGYPT}
    </>
  ),
  rome: (
    <>
      <rect width="400" height="300" fill="#F7D3B6" />
      <path d="M40 210 v-120 q160 -40 320 0 v120z" fill={C.terraLight} />
      {[0, 1, 2, 3, 4, 5].map((i) => <path key={`a${i}`} d={`M${62 + i * 50} 200 v-34 a16 16 0 0 1 32 0 v34z`} fill={C.terracotta} />)}
      {[0, 1, 2, 3, 4, 5].map((i) => <path key={`b${i}`} d={`M${62 + i * 50} 146 v-22 a16 16 0 0 1 32 0 v22z`} fill={C.terracotta} opacity=".8" />)}
      <rect x="40" y="86" width="320" height="10" rx="3" fill="#E9A27C" />
      <rect y="208" width="400" height="92" fill="#E8C49A" />
      <Teachers x={226} y={228} />
    </>
  ),
  pacific: (
    <>
      <rect width="400" height="300" fill={C.dusk} />
      <rect y="120" width="400" height="80" fill={C.duskLow} opacity=".9" />
      <circle cx="300" cy="168" r="26" fill="#F7C873" />
      {[[40, 30], [90, 60], [150, 24], [210, 50], [260, 22], [340, 40], [370, 80], [120, 96]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.2" fill={C.paper} />)}
      <rect y="186" width="400" height="114" fill="#1F4E6E" />
      {[204, 226, 252].map((y, i) => <path key={y} d={`M0 ${y} q50 -10 100 0 t100 0 t100 0 t100 0`} stroke="#5FA3B8" strokeOpacity=".55" strokeWidth="3" fill="none" />)}
      {/* a double-hulled voyaging canoe with a simple sail (generic shapes, no symbols) */}
      <path d="M96 214 q74 18 148 0 l-10 12 q-64 12 -128 0z" fill="#7A4B2A" />
      <path d="M104 232 q66 14 132 0 l-8 9 q-58 10 -116 0z" fill="#6A3F22" />
      {[128, 170, 212].map((x) => <rect key={x} x={x} y="212" width="6" height="24" rx="2" fill="#5A3519" />)}
      {/* a crab-claw style sail: two spars rising from the foot, a curved top edge between them */}
      <path d="M138 212 L132 84 Q178 118 252 124 Z" fill={C.paper} />
      <path d="M138 212 L132 84 M138 212 L252 124" stroke="#7A4B2A" strokeWidth="5" strokeLinecap="round" fill="none" />
    </>
  ),
  space: (
    <>
      <rect width="400" height="300" fill={C.space} />
      {Array.from({ length: 34 }, (_, i) => <circle key={i} cx={(i * 97) % 400} cy={(i * 53) % 300} r={i % 5 ? 1.3 : 2.3} fill="#FFFFFF" opacity=".85" />)}
      <circle cx="110" cy="104" r="62" fill="#C1502E" />
      {[[86, 84, 11], [132, 128, 8], [104, 140, 5], [146, 74, 6]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill="#A8421F" />)}
      <path d="M0 262 q200 -40 400 0 v38 h-400z" fill="#2C355A" />
      <Teachers x={262} y={210} helmet />
    </>
  ),
  evening: (
    <>
      <rect width="400" height="300" fill="#3A3F5C" />
      <rect y="170" width="400" height="60" fill="#4C5A6B" />
      <rect x="96" y="34" width="208" height="112" rx="6" fill="#B8913A" />
      <rect x="106" y="44" width="188" height="92" rx="4" fill="#1B4434" />
      <text x="200" y="104" textAnchor="middle" fontSize="40" fontWeight="700" fill={C.paper} fillOpacity=".85">?</text>
      <rect x="18" y="60" width="58" height="80" rx="4" fill="#24305A" stroke="#6C6F8E" strokeWidth="5" />
      <circle cx="36" cy="78" r="2" fill={C.paper} /><circle cx="58" cy="100" r="1.6" fill={C.paper} />
      <path d="M340 70 l-22 40 h44z" fill={C.mustard} />
      <rect x="337" y="110" width="6" height="96" fill="#2A2E44" />
      <ellipse cx="340" cy="150" rx="90" ry="120" fill="#FFD98A" opacity=".18" />
      <rect y="230" width="400" height="70" fill="#7C6B58" />
      <ellipse cx="200" cy="262" rx="150" ry="26" fill="#8E3F5C" />
      <Teachers x={214} y={202} />
    </>
  ),
};

const EGYPT_BARE = (art.egypt as React.ReactElement<{ children: React.ReactNode[] }>).props.children.filter((c) => c !== TEACHERS_EGYPT);

/** `title` = alt text: the poster is a real picture of the scene (role img). Pass no title to make it decorative. */
/** `bare`: the Egypt scene without the drawn tutors (the landing stage stands the rendered Leo and Mia in it instead). */
export default function ScenePoster({ id, title, className, fit = "slice", bare = false }: { id: SceneId; title?: string; className?: string; fit?: "slice" | "meet"; bare?: boolean }) {
  return (
    <svg className={className ?? "lp-sc-poster"} viewBox="0 0 400 300" preserveAspectRatio={`xMidYMid ${fit}`} focusable="false"
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}>
      {bare && id === "egypt" ? EGYPT_BARE : art[id]}
    </svg>
  );
}
