// Web banner illustration: a rail of second-hand clothes on wooden hangers, with turquoise
// and orange arcs behind. Pure SVG, scales to its box (cropped from the left on narrow boxes).
type G = { x: number; w: number; h: number; color: string; kind: 'shirt' | 'sweater' | 'tee' };

const SETS: G[][] = [
  [
    { x: 150, w: 92, h: 220, color: '#8A4B2E', kind: 'shirt' },
    { x: 218, w: 90, h: 214, color: '#EDEAE3', kind: 'shirt' },
    { x: 286, w: 92, h: 222, color: '#1FA79B', kind: 'shirt' },
    { x: 352, w: 88, h: 210, color: '#F4EFE6', kind: 'shirt' },
    { x: 420, w: 94, h: 224, color: '#F26A1B', kind: 'shirt' },
    { x: 488, w: 88, h: 206, color: '#F7F4EE', kind: 'tee' },
    { x: 566, w: 120, h: 214, color: '#E8642A', kind: 'sweater' },
  ],
  [
    { x: 150, w: 92, h: 218, color: '#1F3B73', kind: 'shirt' },
    { x: 220, w: 90, h: 208, color: '#F2C14E', kind: 'tee' },
    { x: 290, w: 96, h: 224, color: '#E8642A', kind: 'shirt' },
    { x: 360, w: 88, h: 212, color: '#EDEAE3', kind: 'shirt' },
    { x: 430, w: 96, h: 220, color: '#1FA79B', kind: 'shirt' },
    { x: 500, w: 90, h: 206, color: '#7A3E2A', kind: 'tee' },
    { x: 572, w: 118, h: 212, color: '#2CC7B9', kind: 'sweater' },
  ],
];

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function Garment({ g, i }: { g: G; i: number }) {
  const top = 70;
  const l = g.x - g.w / 2;
  const r = g.x + g.w / 2;
  const b = top + g.h;
  const dark = shade(g.color, 0.78);
  const sleeve = g.kind === 'tee' ? 0.32 : 0.82;
  return (
    <g>
      {/* hanger hook + wooden bar */}
      <path d={`M${g.x} ${top - 6} v-14 a7 7 0 1 1 7 -7`} stroke="#3A4256" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* sleeves, behind the body */}
      <path d={`M${l + 4} ${top + 10} q-12 4 -14 18 l-4 ${g.h * sleeve - 22} h16 l6 -${g.h * sleeve - 30} z`} fill={dark} />
      <path d={`M${r - 4} ${top + 10} q12 4 14 18 l4 ${g.h * sleeve - 22} h-16 l-6 -${g.h * sleeve - 30} z`} fill={dark} />
      {/* body */}
      <path d={`M${g.x - 13} ${top} Q${l + 6} ${top + 2} ${l + 2} ${top + 14} L${l + 4} ${b - 8} Q${g.x} ${b + 4} ${r - 4} ${b - 8} L${r - 2} ${top + 14} Q${r - 6} ${top + 2} ${g.x + 13} ${top} Q${g.x} ${top + 12} ${g.x - 13} ${top} Z`}
        fill={g.color} />
      <path d={`M${g.x - 13} ${top} Q${l + 6} ${top + 2} ${l + 2} ${top + 14} L${l + 4} ${b - 8} Q${g.x} ${b + 4} ${r - 4} ${b - 8} L${r - 2} ${top + 14} Q${r - 6} ${top + 2} ${g.x + 13} ${top} Q${g.x} ${top + 12} ${g.x - 13} ${top} Z`}
        fill={`url(#fold${i % 2})`} />
      {g.kind === 'shirt' ? (
        <>
          <path d={`M${g.x - 13} ${top} l13 16 l13 -16`} stroke={dark} strokeWidth="3" fill="none" />
          <line x1={g.x} y1={top + 16} x2={g.x} y2={b - 12} stroke={dark} strokeWidth="1.5" opacity=".6" />
        </>
      ) : null}
      {g.kind === 'sweater'
        ? Array.from({ length: 9 }, (_, k) => (
          <line key={k} x1={l + 10 + k * ((g.w - 20) / 8)} y1={b - 24} x2={l + 10 + k * ((g.w - 20) / 8)} y2={b - 4} stroke={dark} strokeWidth="2" />
        ))
        : null}
      {/* wooden hanger bar on top of the shoulders */}
      <path d={`M${g.x} ${top - 8} L${l + 2} ${top + 10} q-3 4 2 5 h${g.w - 8} q5 -1 2 -5 Z`} fill="#D9A066" />
      <path d={`M${g.x} ${top - 8} L${l + 2} ${top + 10}`} stroke="#F0C38E" strokeWidth="1.5" />
    </g>
  );
}

export function HeroArt({ variant = 0 }: { variant?: number }) {
  const set = SETS[variant % SETS.length];
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
    <svg width="100%" height="100%" viewBox="0 0 660 330" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="rail" x1="0" x2="1"><stop offset="0" stopColor="#B87849" /><stop offset=".5" stopColor="#E7B07A" /><stop offset="1" stopColor="#B87849" /></linearGradient>
        <linearGradient id="fold0" x1="0" x2="1"><stop offset="0" stopColor="#000" stopOpacity=".18" /><stop offset=".35" stopColor="#fff" stopOpacity=".06" /><stop offset="1" stopColor="#000" stopOpacity=".22" /></linearGradient>
        <linearGradient id="fold1" x1="0" x2="1"><stop offset="0" stopColor="#000" stopOpacity=".22" /><stop offset=".6" stopColor="#fff" stopOpacity=".05" /><stop offset="1" stopColor="#000" stopOpacity=".16" /></linearGradient>
      </defs>
      {/* arcs */}
      <path d="M150 -40 C 60 60 70 200 170 330" stroke="#22B8AA" strokeWidth="70" fill="none" opacity=".95" />
      <path d="M560 -60 C 700 40 700 200 640 330 L 700 330 L700 -60 Z" fill="#22B8AA" />
      <path d="M40 340 C 80 270 170 250 240 270" stroke="#EA580C" strokeWidth="26" fill="none" strokeLinecap="round" />
      {/* sparkles */}
      <path d="M78 64 l26 10 M92 34 l12 26 M66 96 l30 -4" stroke="#EA580C" strokeWidth="7" strokeLinecap="round" />
      {/* rail */}
      <rect x="120" y="44" width="560" height="8" rx="4" fill="url(#rail)" />
      <circle cx="122" cy="48" r="7" fill="#C98A5A" />
      {set.map((g, i) => <Garment key={i} g={g} i={i} />)}
    </svg>
    {/* soft edge towards the text */}
    <div style={{ position: 'absolute', inset: 0, right: 'auto', width: 90, background: 'linear-gradient(90deg, #0E1A38, rgba(14,26,56,0))', pointerEvents: 'none' }} />
    </div>
  );
}
