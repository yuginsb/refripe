/** Hanger with a leaf resting on its bar (web banner). `ground` cuts a thin gap around the leaf. */
export function HeroMark({ size, color, leaf, ground }: { size: number; color: string; leaf: string; ground: string }) {
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 80 64" fill="none" aria-hidden="true" style={{ display: 'block' }}>
      <path d="M40 18v-4a6 6 0 1 0-6-6" stroke={color} strokeWidth="4" strokeLinecap="round" />
      <path d="M40 18 7 40a3 3 0 0 0 1.7 5.5h62.6A3 3 0 0 0 73 40L40 18Z" stroke={color} strokeWidth="4" strokeLinejoin="round" />
      {/* leaf sitting on the right end of the bar */}
      <g transform="translate(50 30) rotate(-20)">
        <path d="M0 22C0 8 10 0 26 0c0 16-9 25-22 25" fill={leaf} stroke={ground} strokeWidth="4" strokeLinejoin="round" />
        <path d="M5 20C10 13 15 8 21 5" stroke={ground} strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}
