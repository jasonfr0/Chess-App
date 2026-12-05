import { useEffect, useRef, useState, type CSSProperties } from 'react';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const COLORS = ['--primary', '--accent', '--good', '--chip-text', '--warn-line'] as const;
const SHAPES = ['dot', 'square', 'strip'] as const;

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;

/** Where shape `i` of `count` flies: a fan opening upwards, alternating near and far, each with its own spin and start. */
function shapeStyle(i: number, count: number, large: boolean): CSSProperties {
  const spread = large ? 80 : 62; // degrees either side of straight up
  const angle = (-spread + (2 * spread * i) / (count - 1)) * (Math.PI / 180);
  const reach = (large ? 115 : 80) * (0.6 + 0.4 * (((i * 7) % 5) / 4));
  return {
    '--dx': `${Math.round(Math.sin(angle) * reach * 1.6)}px`,
    '--dy': `${Math.round(-Math.cos(angle) * reach)}px`,
    '--spin': `${((i * 137) % 360) - 180}deg`,
    '--delay': `${(i * 37) % 120}ms`,
    background: `var(${COLORS[i % COLORS.length]})`,
  } as CSSProperties;
}

/**
 * A short burst of coloured shapes from the top edge of the card it sits in (which must be positioned),
 * about a second long; `large` (a finished lesson) has more shapes and a wider spread. Purely decorative:
 * hidden from screen readers, never takes a tap, takes no space, and is removed once its own animation ends.
 * Under reduced motion it renders nothing. Mount it when the moment happens (a new `key` replays it).
 */
export function Celebration({ size }: { size: 'small' | 'large' }) {
  const [finished, setFinished] = useState(false);
  const [reduced] = useState(prefersReducedMotion);
  const burst = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = burst.current;
    if (!el) return;
    // Only the burst's own animation (it outlasts every shape) ends it; the shapes' end events bubble here too.
    // A plain listener: React's onAnimationEnd listens for a vendor-prefixed name where it cannot detect animations (jsdom).
    const end = (e: Event) => { if (e.target === el) setFinished(true); };
    el.addEventListener('animationend', end);
    return () => el.removeEventListener('animationend', end);
  }, []);
  if (finished || reduced) return null;
  const large = size === 'large';
  const count = large ? 24 : 16;
  return (
    <div ref={burst} className={`celebration ${size}`} data-size={size} data-testid="celebration" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`celebration-shape ${SHAPES[i % SHAPES.length]}`} style={shapeStyle(i, count, large)} />
      ))}
    </div>
  );
}
