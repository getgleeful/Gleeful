/**
 * The plans scene (ASSET_LICENSES.md "Plan-beat backdrop"): a night sky with stars that fades into an Egypt dusk, pyramids in the haze,
 * a river with reeds and lily pads at the bottom. Inline SVG, drawn for this project, decorative (aria-hidden). Used by the landing's
 * plans beat (stage layer and the unpinned section) and by /pricing, so both pages look the same.
 */
const STARS: readonly [number, number, number][] = Array.from({ length: 70 }, (_, i) => [
  (i * 211 + 37) % 1440, ((i * 97 + 13) % 380) + 8, i % 7 === 0 ? 2.2 : i % 3 === 0 ? 1.5 : 1.05,
]);
// (stars are drawn in three twinkle groups; landing-fx.css animates them, and stops for reduced motion)
const SPARKS: readonly [number, number, number][] = [[64, 150, 16], [250, 196, 9], [1180, 128, 15], [1340, 262, 10], [800, 92, 8], [430, 70, 7], [1010, 300, 6]];
const spark = (x: number, y: number, r: number) => `M${x} ${y - r} Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y} Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r} Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y} Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}Z`;
const CONST_L: readonly [number, number][] = [[92, 196], [130, 172], [158, 206], [190, 182], [216, 214]];
const CONST_R: readonly [number, number][] = [[1006, 212], [1040, 220], [1078, 250], [1092, 288], [1130, 276], [1112, 240], [1078, 250]];

/** `uid`: prefix for the gradient ids. The page can hold two copies (the stage's and the unpinned section's); with one shared id the
 *  browser resolves url(#...) to the FIRST copy, and when that copy is display:none the gradients paint nothing. */
export default function PlanBackdrop({ className = "lp-planbg", uid = "pb" }: { className?: string; uid?: string }) {
  const u = (n: string) => `${uid}-${n}`;
  return (
    <svg className={className} viewBox="0 0 1440 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={u("sky")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0C1433" /><stop offset=".26" stopColor="#1B2657" /><stop offset=".45" stopColor="#4A4378" />
          <stop offset=".58" stopColor="#B98A99" /><stop offset=".68" stopColor="#F2C39A" /><stop offset=".8" stopColor="#FBE6C4" /><stop offset="1" stopColor="#FCEBD0" />
        </linearGradient>
        <radialGradient id={u("glow")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFF4DA" stopOpacity=".9" /><stop offset="1" stopColor="#FFF4DA" stopOpacity="0" /></radialGradient>
        <radialGradient id={u("neb")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#7C6FD0" stopOpacity=".45" /><stop offset="1" stopColor="#7C6FD0" stopOpacity="0" /></radialGradient>
        <radialGradient id={u("pl1")} cx=".35" cy=".3" r=".85"><stop offset="0" stopColor="#FFE29A" /><stop offset="1" stopColor="#E0922E" /></radialGradient>
        <radialGradient id={u("pl2")} cx=".35" cy=".3" r=".85"><stop offset="0" stopColor="#8FE3D6" /><stop offset="1" stopColor="#1E8F8A" /></radialGradient>
        <radialGradient id={u("pl3")} cx=".35" cy=".3" r=".85"><stop offset="0" stopColor="#FFF6E3" /><stop offset="1" stopColor="#CDBFA8" /></radialGradient>
        <clipPath id={u("plc")}><circle cx="58" cy="262" r="22" /></clipPath>
        <linearGradient id={u("lit")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F4CF95" /><stop offset="1" stopColor="#D9A060" /></linearGradient>
        <linearGradient id={u("shade")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#C88C52" /><stop offset="1" stopColor="#A9713F" /></linearGradient>
        <linearGradient id={u("haze")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFF3DD" stopOpacity="0" /><stop offset=".55" stopColor="#FFF3DD" stopOpacity=".85" /><stop offset="1" stopColor="#FFF3DD" stopOpacity="0" /></linearGradient>
        <linearGradient id={u("water")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#A9DCCF" /><stop offset="1" stopColor="#5FB0AC" /></linearGradient>
        <linearGradient id={u("sand")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F7DDAF" /><stop offset="1" stopColor="#EDC78E" /></linearGradient>
      </defs>
      <rect width="1440" height="1000" fill={`url(#${u("sky")})`} />
      <ellipse cx="330" cy="150" rx="420" ry="150" fill={`url(#${u("neb")})`} />
      <ellipse cx="1160" cy="210" rx="360" ry="140" fill={`url(#${u("neb")})`} />
      {[0, 1, 2].map((g) => (
        <g key={g} className={`lp-tw lp-tw${g + 1}`}>{STARS.map(([x, y, r], i) => i % 3 === g && <circle key={i} cx={x} cy={y} r={r} fill="#FFFFFF" opacity={0.45 + ((i * 37) % 50) / 100} />)}</g>
      ))}
      {/* Stage E: three planets in the gaps of the sky (a ringed one, a banded one, a small moon), original shapes. */}
      <g transform="rotate(-18 1368 200)"><path d="M1316 200 a52 12 0 0 1 104 0" fill="none" stroke="#F6D38A" strokeWidth="4.5" strokeOpacity=".7" /><circle cx="1368" cy="200" r="30" fill={`url(#${u("pl1")})`} /><path d="M1316 200 a52 12 0 0 0 104 0" fill="none" stroke="#F6D38A" strokeWidth="4.5" /></g>
      <circle cx="58" cy="262" r="22" fill={`url(#${u("pl2")})`} />
      <g stroke="#FFFFFF" strokeOpacity=".35" strokeWidth="3.5" clipPath={`url(#${u("plc")})`}><line x1="30" y1="254" x2="86" y2="248" /><line x1="30" y1="268" x2="86" y2="264" /></g>
      {/* a small ringed planet that only a phone-width crop of the sky shows (the others sit at the wide edges); hidden on wide screens, where it would meet the headline */}
      <g className="lp-pl-phone" transform="rotate(-18 905 150)"><path d="M879 150 a26 6 0 0 1 52 0" fill="none" stroke="#F6D38A" strokeWidth="3" strokeOpacity=".7" /><circle cx="905" cy="150" r="15" fill={`url(#${u("pl1")})`} /><path d="M879 150 a26 6 0 0 0 52 0" fill="none" stroke="#F6D38A" strokeWidth="3" /></g>
      <g className="lp-pl-moon"><circle cx="545" cy="244" r="13" fill={`url(#${u("pl3")})`} /><circle cx="540" cy="240" r="3" fill="#B9AB93" opacity=".6" /><circle cx="550" cy="249" r="2.2" fill="#B9AB93" opacity=".6" /></g>
      {SPARKS.map(([x, y, r], i) => <path key={i} d={spark(x, y, r)} fill="#FFF6DA" opacity=".95" />)}
      {[CONST_L, CONST_R].map((c, k) => (
        <g key={k} stroke="#FFF6DA" strokeOpacity=".55" strokeWidth="1.6" fill="none">
          <polyline points={c.map((p) => p.join(",")).join(" ")} />
          {c.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill="#FFF6DA" stroke="none" />)}
        </g>
      ))}
      {/* Everything below the sky sits 190 units higher than the first draft so the cut-out tutors' feet (beside the cards) land on the haze: they stand on the ground, not in the sky. */}
      <g transform="translate(0 -190)">
      <ellipse cx="720" cy="690" rx="760" ry="150" fill={`url(#${u("glow")})`} />
      {/* far pyramids, left, in the haze */}
      <path d="M150 760 L260 664 L370 760Z" fill="#E7C08E" opacity=".55" />
      <path d="M300 760 L360 708 L420 760Z" fill="#E2B985" opacity=".5" />
      {/* the big pyramid, right: a lit face and a shaded face, a few block lines */}
      <path d="M1000 770 L1236 440 L1340 770Z" fill={`url(#${u("lit")})`} />
      <path d="M1236 440 L1340 770 L1460 770Z" fill={`url(#${u("shade")})`} />
      <g stroke="#B9824A" strokeOpacity=".35" strokeWidth="2">
        {[520, 590, 660, 720].map((y) => { const t = (y - 440) / 330; return <line key={y} x1={1236 - 236 * t} y1={y} x2={1236 + 104 * t} y2={y} />; })}
      </g>
      <path d="M900 772 L990 690 L1080 772Z" fill="#E6BE87" opacity=".8" />
      <rect y="690" width="1440" height="120" fill={`url(#${u("haze")})`} />
      <rect y="768" width="1440" height="180" fill={`url(#${u("sand")})`} />
      </g>
      {/* the river */}
      <path d="M0 700 Q360 680 720 694 T1440 688 V1000 H0Z" fill={`url(#${u("water")})`} />
      <g stroke="#E6F6F1" strokeOpacity=".7" strokeWidth="2.5" strokeLinecap="round" fill="none">
        <path d="M300 912 q30 -6 60 0" /><path d="M640 930 q40 -7 80 0" /><path d="M980 906 q30 -6 60 0" /><path d="M820 968 q36 -6 72 0" />
      </g>
      {[[1120, 952, 46], [1220, 924, 34], [1300, 968, 40], [180, 960, 36], [96, 930, 28]].map(([x, y, r], i) => (
        <path key={i} d={`M${x} ${y} m-${r} 0 a${r} ${r * 0.36} 0 1 0 ${r * 2} 0 a${r} ${r * 0.36} 0 1 0 -${r * 2} 0 M${x} ${y} l${r * 0.9} -${r * 0.12} l-${r * 0.1} ${r * 0.3}Z`} fill="#6FAE5E" fillRule="evenodd" />
      ))}
      <circle cx="1214" cy="914" r="7" fill="#F5A3BF" />
      {/* reeds in the corners */}
      {[...Array(9)].map((_, i) => <path key={`l${i}`} d={`M${10 + i * 14} 1000 q${6 - i} -${90 + (i % 3) * 30} ${(i % 2 ? 18 : -12)} -${150 + (i % 4) * 26}`} stroke={i % 2 ? "#5E9B4E" : "#79B45F"} strokeWidth="6" fill="none" strokeLinecap="round" />)}
      {[...Array(9)].map((_, i) => <path key={`r${i}`} d={`M${1430 - i * 14} 1000 q${i - 6} -${90 + (i % 3) * 30} ${(i % 2 ? -18 : 12)} -${150 + (i % 4) * 26}`} stroke={i % 2 ? "#5E9B4E" : "#79B45F"} strokeWidth="6" fill="none" strokeLinecap="round" />)}
    </svg>
  );
}
