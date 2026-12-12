/**
 * Pictures for the quiet pages (/terms, /privacy and the /start set-up screens), 11 Dec 2026 (founder: "put some new images in there just
 * like /pricing, not identical"). ASSET_LICENSES.md "Info-page scenes". All three scenes are drawn in SVG for this project: simple shapes,
 * pretend places, decorative (aria-hidden). Only the things that must stay crisp are SVG; the sky is a CSS gradient on the page's hero, so
 * the picture can be wider than a phone without a hard edge. The ground at the bottom of every scene is the page colour (#FBF4E6), so a
 * scene melts into the text below it with no seam.
 * `uid` prefixes the gradient ids: two copies of one scene on a page would otherwise resolve url(#...) to the first copy.
 * Leo and Mia are the existing cut-outs in poses /pricing does not use (Leo presenting, Mia with open hands; ASSET_LICENSES.md "Field-trip sprites").
 */

const PAPER = "#FBF4E6";

const cloud = (x: number, y: number, s: number, o = 0.92) => (
  <g key={`c${x}-${y}`} fill="#fff" opacity={o}>
    <ellipse cx={x} cy={y} rx={64 * s} ry={19 * s} />
    <circle cx={x - 22 * s} cy={y - 12 * s} r={23 * s} />
    <circle cx={x + 12 * s} cy={y - 21 * s} r={29 * s} />
    <circle cx={x + 42 * s} cy={y - 8 * s} r={19 * s} />
  </g>
);

/** A hot-air balloon whose top is at (x, y); `s` scales it. Coral, sun and cream panels, a basket on two ropes. */
const balloon = (x: number, y: number, s: number, tone: [string, string, string] = ["#E2603F", "#FFD166", "#FFF6E3"]) => (
  <g key={`b${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0 C60 0 86 46 66 92 C56 112 36 126 22 138 L-22 138 C-36 126 -56 112 -66 92 C-86 46 -60 0 0 0Z" fill={tone[0]} />
    <path d="M0 0 C-32 34 -32 104 -20 138 L20 138 C32 104 32 34 0 0Z" fill={tone[1]} />
    <path d="M0 0 C-12 36 -12 104 -6 138 L6 138 C12 104 12 36 0 0Z" fill={tone[2]} />
    <path d="M-66 92 C-40 104 40 104 66 92" fill="none" stroke={tone[2]} strokeWidth="5" opacity=".7" />
    <path d="M-22 138 L-12 160 M22 138 L12 160" stroke="#6B3F22" strokeWidth="2" />
    <rect x="-14" y="158" width="28" height="19" rx="4" fill="#A8703C" />
    <rect x="-14" y="158" width="28" height="6" rx="3" fill="#C58A4C" />
  </g>
);

/** A round tree: trunk, two greens. */
const tree = (x: number, y: number, s: number, g1 = "#4FA37A", g2 = "#6DBF93") => (
  <g key={`t${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-5" y="-6" width="10" height="34" rx="4" fill="#8A5A34" />
    <circle cx="0" cy="-30" r="34" fill={g1} />
    <circle cx="-9" cy="-40" r="17" fill={g2} opacity=".85" />
  </g>
);

/** Little flowers scattered by a fixed formula (never random, so server and browser draw the same picture). */
const flowers = (n: number, x0: number, x1: number, y0: number, y1: number, seed: number, colours: readonly string[]) =>
  Array.from({ length: n }, (_, i) => {
    const x = x0 + ((i * 197 + seed * 53) % 1000) / 1000 * (x1 - x0);
    const y = y0 + ((i * 131 + seed * 29) % 1000) / 1000 * (y1 - y0);
    return <circle key={`f${seed}-${i}`} cx={x.toFixed(1)} cy={y.toFixed(1)} r={i % 4 === 0 ? 4.2 : 3} fill={colours[i % colours.length]} />;
  });

const FLOWER_COLOURS = ["#FF8A5E", "#FFD166", "#fff", "#FF5E8A"] as const;

/** /terms: a sunny meadow with a winding path (the balloon is HeroBalloon, placed by CSS so it can never sit on the words). Sky = CSS on .lp-ih-meadow. */
export function MeadowScene({ uid = "mw" }: { uid?: string }) {
  const u = (n: string) => `${uid}-${n}`;
  return (
    <svg className="lp-ih-art" viewBox="0 0 1440 560" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={u("sun")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFF1B8" stopOpacity=".95" /><stop offset="1" stopColor="#FFF1B8" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="336" cy="128" r="150" fill={`url(#${u("sun")})`} />
      <circle cx="336" cy="128" r="36" fill="#FFE08A" />
      {cloud(190, 232, 1.05)}{cloud(980, 96, 0.9, 0.8)}{cloud(1320, 330, 0.8, 0.85)}{cloud(640, 60, 0.7, 0.7)}
      <path d="M0 372 C170 306 330 340 500 358 S800 306 980 338 S1290 346 1440 306 V560 H0Z" fill="#BFE5D2" />
      <path d="M0 430 C200 372 420 410 620 420 S1000 380 1220 408 S1400 408 1440 388 V560 H0Z" fill="#8ED0A8" />
      {tree(172, 402, 0.9)}{tree(236, 410, 0.65, "#5DB88C", "#82CFA6")}{tree(1296, 398, 0.85)}
      <path d="M700 420 C688 450 770 470 724 520 L800 520 C846 468 746 450 758 420Z" fill="#F5E3BC" />
      <path d="M0 486 C240 446 480 474 720 484 S1200 452 1440 474 V560 H0Z" fill="#6DBF93" />
      {flowers(34, 20, 1420, 478, 536, 3, FLOWER_COLOURS)}
      <path d="M0 528 C300 508 600 522 900 526 S1250 512 1440 522 V560 H0Z" fill={PAPER} />
    </svg>
  );
}

/** The terms-page balloon, a separate picture so CSS can keep it in the free corner above Mia (it was inside the scene and landed on the intro text at 640-1100px). */
export function HeroBalloon() {
  return (
    <svg className="lp-ih-balloon" viewBox="-72 -2 144 182" aria-hidden="true" focusable="false">
      {balloon(0, 0, 1)}
    </svg>
  );
}

const STARS: readonly [number, number, number][] = Array.from({ length: 34 }, (_, i) => [(i * 173 + 61) % 1440, ((i * 71 + 17) % 250) + 14, i % 5 === 0 ? 2 : 1.2]);
const FIREFLIES: readonly [number, number][] = [[470, 440], [520, 470], [610, 430], [905, 452], [980, 428], [1040, 470], [760, 480], [380, 486]];

/** /privacy: a home at dusk. A small house on a hill with lit windows, lantern posts, a crescent moon, stars and fireflies. Sky = CSS on .lp-ih-dusk. */
export function DuskHomeScene({ uid = "dh" }: { uid?: string }) {
  const u = (n: string) => `${uid}-${n}`;
  return (
    <svg className="lp-ih-art" viewBox="0 0 1440 560" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={u("glow")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFD98A" stopOpacity=".85" /><stop offset="1" stopColor="#FFD98A" stopOpacity="0" /></radialGradient>
        <radialGradient id={u("moon")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFF6E3" stopOpacity=".5" /><stop offset="1" stopColor="#FFF6E3" stopOpacity="0" /></radialGradient>
      </defs>
      {STARS.map(([x, y, r], i) => <circle key={i} className={`lp-tw lp-tw${(i % 3) + 1}`} cx={x} cy={y} r={r} fill="#FFF6E3" />)}
      <circle cx="1086" cy="168" r="90" fill={`url(#${u("moon")})`} />
      <path d="M1086 134 a34 34 0 1 0 24 60 a28 28 0 1 1 -24 -60Z" fill="#FFF6E3" />
      <path d="M0 360 C180 310 360 330 540 352 S840 316 1040 340 S1320 336 1440 312 V560 H0Z" fill="#7A6AA6" />
      <path d="M0 424 C220 372 440 408 660 414 S1040 380 1240 404 S1400 404 1440 392 V560 H0Z" fill="#3F6E86" />
      {tree(1236, 408, 0.9, "#2E5E66", "#3F7A78")}{tree(1318, 410, 0.62, "#2E5E66", "#3F7A78")}{tree(112, 412, 0.8, "#2E5E66", "#3F7A78")}
      <g>
        <circle cx="300" cy="366" r="120" fill={`url(#${u("glow")})`} />
        <rect x="250" y="360" width="100" height="62" rx="4" fill="#E9C99A" />
        <path d="M238 362 L300 306 L362 362Z" fill="#B5523B" />
        <rect x="326" y="316" width="14" height="30" fill="#8C4331" />
        <rect x="268" y="376" width="22" height="22" rx="3" fill="#FFD166" />
        <rect x="310" y="376" width="22" height="22" rx="3" fill="#FFD166" />
        <path d="M279 376 V398 M268 387 H290 M321 376 V398 M310 387 H332" stroke="#B5523B" strokeWidth="2" />
        <rect x="292" y="396" width="16" height="26" rx="8" fill="#8C4331" />
      </g>
      {[[500, 454], [860, 460], [1040, 452]].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y - 40} r="34" fill={`url(#${u("glow")})`} />
          <rect x={x - 2} y={y - 36} width="4" height="38" rx="2" fill="#2B3866" />
          <rect x={x - 7} y={y - 52} width="14" height="18" rx="5" fill="#FFD98A" />
        </g>
      ))}
      <path d="M0 482 C240 446 480 470 720 480 S1200 452 1440 470 V560 H0Z" fill="#2E7A6C" />
      {FIREFLIES.map(([x, y], i) => <circle key={i} className={`lp-tw lp-tw${(i % 3) + 1}`} cx={x} cy={y} r="3" fill="#FFE08A" />)}
      <path d="M0 528 C300 508 600 522 900 526 S1250 512 1440 522 V560 H0Z" fill={PAPER} />
    </svg>
  );
}

/** /start: a bright morning at the school gate (the set-up screens). Taller than the page heroes: it fills the left half. Sky = CSS on .ap-start-art. */
export function WelcomeScene({ uid = "wl" }: { uid?: string }) {
  const u = (n: string) => `${uid}-${n}`;
  return (
    <svg className="ap-start-svg" viewBox="0 0 900 640" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={u("sun")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFF1B8" stopOpacity=".95" /><stop offset="1" stopColor="#FFF1B8" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="716" cy="132" r="170" fill={`url(#${u("sun")})`} />
      <circle cx="716" cy="132" r="42" fill="#FFE08A" />
      {cloud(150, 150, 1)}{cloud(560, 70, 0.8, 0.8)}{cloud(820, 300, 0.7, 0.85)}{cloud(300, 330, 0.75, 0.8)}
      {balloon(560, 170, 0.62, ["#1F6F63", "#FFD166", "#FFF6E3"])}
      {balloon(150, 380, 0.42, ["#FF8A5E", "#FFF6E3", "#FFD166"])}
      <path d="M0 400 C150 350 310 380 470 392 S700 350 900 376 V640 H0Z" fill="#BFE5D2" />
      <path d="M0 462 C170 412 360 446 540 456 S760 424 900 440 V640 H0Z" fill="#8ED0A8" />
      {tree(92, 452, 0.95)}{tree(168, 460, 0.62, "#5DB88C", "#82CFA6")}{tree(812, 446, 0.88)}
      <path d="M0 538 C200 506 420 530 640 536 S820 518 900 526 V640 H0Z" fill="#6DBF93" />
      {flowers(30, 10, 890, 540, 620, 7, FLOWER_COLOURS)}
      <path d="M0 604 C220 586 460 600 680 602 S840 594 900 598 V640 H0Z" fill={PAPER} />
    </svg>
  );
}

/** /about: a sunny seaside. A lighthouse on a green headland, a sailboat, gentle waves, a sandy shore. Sky = CSS on .lp-ih-seaside. */
export function SeasideScene({ uid = "ss" }: { uid?: string }) {
  const u = (n: string) => `${uid}-${n}`;
  return (
    <svg className="lp-ih-art" viewBox="0 0 1440 560" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={u("sun")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFF1B8" stopOpacity=".95" /><stop offset="1" stopColor="#FFF1B8" stopOpacity="0" /></radialGradient>
        <linearGradient id={u("sea")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7FC9D8" /><stop offset="1" stopColor="#3E9DB5" /></linearGradient>
      </defs>
      <circle cx="1120" cy="120" r="150" fill={`url(#${u("sun")})`} />
      <circle cx="1120" cy="120" r="38" fill="#FFE08A" />
      {cloud(240, 110, 0.9, 0.85)}{cloud(760, 70, 0.75, 0.8)}{cloud(1330, 250, 0.7, 0.8)}
      <rect x="0" y="330" width="1440" height="200" fill={`url(#${u("sea")})`} />
      {[[180, 372], [520, 392], [860, 366], [1180, 402], [340, 430], [1010, 440], [680, 452]].map(([x, y]) => (
        <path key={`w${x}`} d={`M${x} ${y} q14 -9 28 0 t28 0`} fill="none" stroke="#E8F7FA" strokeWidth="3" strokeLinecap="round" opacity=".8" />
      ))}
      <g transform="translate(1080 326) scale(.85)">
        <path d="M-46 22 L46 22 L34 40 L-34 40Z" fill="#B5523B" />
        <rect x="-2" y="-78" width="4" height="100" fill="#6B3F22" />
        <path d="M4 -74 L4 16 L56 16Z" fill="#FFF6E3" />
        <path d="M-4 -60 L-4 16 L-40 16Z" fill="#FFD166" />
      </g>
      <path d="M0 312 C110 296 220 272 300 270 C346 270 370 300 386 336 L410 420 L0 420Z" fill="#6DBF93" />
      <g transform="translate(300 118)">
        <path d="M-26 150 L-18 20 L18 20 L26 150Z" fill="#FFF6E3" />
        <path d="M-23 112 L23 112 L24 128 L-24 128Z M-21 70 L21 70 L22 86 L-22 86Z M-19 30 L19 30 L20 44 L-20 44Z" fill="#E2603F" />
        <rect x="-22" y="0" width="44" height="22" rx="3" fill="#14213D" />
        <rect x="-14" y="4" width="28" height="14" rx="2" fill="#FFD166" />
        <path d="M-28 0 L0 -26 L28 0Z" fill="#E2603F" />
      </g>
      <path d="M0 470 C240 440 520 462 760 468 S1200 444 1440 460 V560 H0Z" fill="#F5E3BC" />
      <path d="M0 470 C240 440 520 462 760 468 S1200 444 1440 460" fill="none" stroke="#FFFDF8" strokeWidth="6" strokeLinecap="round" opacity=".85" />
      {[[420, 500, "#FF8A5E"], [1120, 494, "#FFD166"], [760, 512, "#fff"]].map(([x, y, c]) => (
        <circle key={`sh${x}`} cx={x} cy={y} r="6" fill={c as string} />
      ))}
      <path d="M0 528 C300 508 600 522 900 526 S1250 512 1440 522 V560 H0Z" fill={PAPER} />
    </svg>
  );
}

/** /faq: a golden afternoon in an apple orchard, with a kite in the sky. Sky = CSS on .lp-ih-orchard. */
export function OrchardScene({ uid = "or" }: { uid?: string }) {
  const u = (n: string) => `${uid}-${n}`;
  const appleTree = (x: number, y: number, sc: number) => (
    <g key={`a${x}`} transform={`translate(${x} ${y}) scale(${sc})`}>
      <rect x="-6" y="-8" width="12" height="40" rx="4" fill="#8A5A34" />
      <circle cx="0" cy="-36" r="40" fill="#5FA86F" />
      <circle cx="-12" cy="-48" r="20" fill="#7CC08A" opacity=".85" />
      {[[-18, -30], [14, -46], [20, -20], [-4, -14], [-26, -54], [6, -62]].map(([ax, ay]) => <circle key={`${ax},${ay}`} cx={ax} cy={ay} r="5.5" fill="#E2603F" />)}
    </g>
  );
  return (
    <svg className="lp-ih-art" viewBox="0 0 1440 560" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={u("sun")} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFE7A8" stopOpacity=".95" /><stop offset="1" stopColor="#FFE7A8" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="280" cy="250" r="190" fill={`url(#${u("sun")})`} />
      <circle cx="280" cy="250" r="46" fill="#FFD98A" />
      {cloud(980, 96, 0.8, 0.75)}{cloud(560, 150, 0.6, 0.7)}
      <g transform="translate(1120 120) rotate(-12)">
        <path d="M0 -44 L30 0 L0 54 L-30 0Z" fill="#FF5E8A" />
        <path d="M0 -44 L0 54 M-30 0 L30 0" stroke="#FFF6E3" strokeWidth="3" />
      </g>
      <path d="M1112 172 C1080 250 1150 300 1100 380" fill="none" stroke="#6B3F22" strokeWidth="2" />
      {[[1094, 210], [1112, 262], [1110, 318]].map(([x, y]) => <path key={`bow${y}`} d={`M${x} ${y} l-10 -6 l0 12Z M${x} ${y} l10 -6 l0 12Z`} fill="#FFD166" />)}
      <path d="M0 360 C200 318 400 340 600 352 S980 318 1200 340 S1400 340 1440 326 V560 H0Z" fill="#D8D79A" />
      <path d="M0 418 C220 380 460 404 680 412 S1060 384 1260 404 S1420 404 1440 396 V560 H0Z" fill="#A9C97E" />
      {appleTree(150, 410, 0.9)}{appleTree(470, 402, 0.7)}{appleTree(990, 398, 0.72)}{appleTree(1300, 412, 0.95)}
      <g stroke="#B98A57" strokeWidth="5" strokeLinecap="round">
        <path d="M560 470 L1000 470 M560 492 L1000 492" />
        {[560, 640, 720, 800, 880, 960, 1000].map((x) => <path key={`p${x}`} d={`M${x} 456 L${x} 506`} />)}
      </g>
      <path d="M0 486 C240 450 480 474 720 482 S1200 456 1440 472 V560 H0Z" fill="#86B86A" />
      {flowers(26, 20, 1420, 482, 534, 11, ["#FFD166", "#fff", "#E2603F"])}
      <path d="M0 528 C300 508 600 522 900 526 S1250 512 1440 522 V560 H0Z" fill={PAPER} />
    </svg>
  );
}

/** Leo presenting or Mia with open hands (the field-trip hosts). Decorative. `sizes` tells the browser how wide the picture is drawn. */
/** hk = width factor (percent) so every pose stands the same height: a pose with arms out is wider, not smaller. */
const HOSTS = {
  leo: { base: "/assets/landing/trip/leoPoint", widths: [300, 600], h: 717, hk: 100 },
  mia: { base: "/assets/landing/trip/miaTalk", widths: [320, 640], h: 727, hk: 100 },
  leoSpace: { base: "/assets/landing/trip/leoSpace", widths: [220, 440], h: 424, hk: 120 },
  miaPoint: { base: "/assets/landing/trip/miaPoint", widths: [300, 600], h: 470, hk: 150 },
  miaStand: { base: "/assets/landing/trip/mia", widths: [260, 520], h: 590, hk: 100 },
  leoThink: { base: "/assets/landing/trip/leoThink", widths: [300, 600], h: 716, hk: 100 },
  leoShrug: { base: "/assets/landing/trip/leoShrug", widths: [300, 600], h: 429, hk: 165 },
  leoHi: { base: "/assets/landing/trip/leoHi", widths: [300, 600], h: 660, hk: 110 },
  leoOpen: { base: "/assets/landing/trip/leoOpen", widths: [300, 600], h: 525, hk: 140 },
  miaOpen: { base: "/assets/landing/trip/miaOpen", widths: [300, 600], h: 590, hk: 120 },
  miaThink: { base: "/assets/landing/trip/miaThink", widths: [300, 600], h: 686, hk: 100 },
} as const;
export type HostKey = keyof typeof HOSTS;
export function Host({ who, className, sizes }: { who: HostKey; className: string; sizes: string }) {
  const f = HOSTS[who];
  const [w1, w2] = f.widths as readonly [number, number];
  return (
    <picture className={`${className} hk-${f.hk}`} aria-hidden="true">
      <source type="image/avif" srcSet={`${f.base}-${w1}.avif ${w1}w, ${f.base}-${w2}.avif ${w2}w`} sizes={sizes} />
      <img src={`${f.base}-${w1}.webp`} srcSet={`${f.base}-${w1}.webp ${w1}w, ${f.base}-${w2}.webp ${w2}w`} sizes={sizes} alt="" width={w1} height={f.h} decoding="async" />
    </picture>
  );
}
