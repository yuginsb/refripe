/** Coat-hanger mark above the logo (web). */
export function Hanger({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 40 25" fill="none" aria-hidden="true" style={{ display: 'block' }}>
      <path d="M20 9.5V8a3.2 3.2 0 1 0-3.2-3.2" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M20 9.5 3.5 20.5a1.6 1.6 0 0 0 .9 2.9h31.2a1.6 1.6 0 0 0 .9-2.9L20 9.5Z" stroke={color} strokeWidth="2.6" strokeLinejoin="round" />
    </svg>
  );
}
