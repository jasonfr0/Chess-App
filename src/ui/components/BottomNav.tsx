import { useLayoutEffect, useRef } from 'react';
import { Icon, type IconName } from './Icon';

interface Props<T extends string> {
  items: { id: T; label: string; icon: IconName }[];
  current: T;
  onSelect: (id: T) => void;
}

/**
 * The app's sections as a bar fixed to the bottom of the screen. Its height (labels can wrap at large
 * text sizes, and it includes the phone's bottom safe area) is published as --bottom-nav-h, so the
 * page's bottom padding and the update banner always clear it.
 */
export function BottomNav<T extends string>({ items, current, onSelect }: Props<T>) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--bottom-nav-h', `${nav.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(nav);
    return () => { observer.disconnect(); root.style.removeProperty('--bottom-nav-h'); };
  }, []);

  return (
    <nav ref={ref} className="bottom-nav" aria-label="Sections">
      {items.map((item) => (
        <button
          key={item.id} type="button" aria-current={item.id === current ? 'page' : undefined}
          onClick={() => onSelect(item.id)}
        >
          <span className="nav-pill"><Icon name={item.icon} /></span>
          <span className="nav-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
