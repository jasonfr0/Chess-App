import { useLayoutEffect, type RefObject } from 'react';

/**
 * Publishes an element's height (plus `extra` px) as a custom property on <html> while it is mounted,
 * following changes to it, so other styles can make room for it (a fixed bar over the page's end).
 */
export function usePublishedHeight(ref: RefObject<HTMLElement | null>, property: string, extra = 0): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty(property, `${el.offsetHeight + extra}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    return () => { observer.disconnect(); root.style.removeProperty(property); };
  }, [property, extra]);
}
