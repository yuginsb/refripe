/** Soft left edge on the banner photo (web). */
export function HeroFade({ color, width }: { color: string; width: number }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width, pointerEvents: 'none', background: `linear-gradient(90deg, ${color}, ${color}00)` }} />
  );
}
