import type { ReactNode } from 'react';

export type IconName = 'play' | 'book' | 'chart' | 'gear' | 'watch' | 'back' | 'forward' | 'check' | 'learn' | 'knight';

/** Simple line drawings on a 24px grid; drawn in the current text colour. */
const PATHS: Record<IconName, ReactNode> = {
  play: <path d="M12 3.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" />,
  book: <><path d="M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h9.5" /></>,
  chart: <path d="M5 20v-9M12 20V4M19 20v-6" />,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" /></>,
  watch: <path d="M8.5 5.5v13l10-6.5z" fill="currentColor" />,
  back: <path d="M15 5l-7 7 7 7" />,
  forward: <path d="M9 5l7 7-7 7" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  learn: <><path d="M2.5 9.5L12 5l9.5 4.5L12 14z" /><path d="M6.5 11.5V16c1.5 1.6 3.4 2.5 5.5 2.5s4-.9 5.5-2.5v-4.5M21.5 9.5v5" /></>,
  // A knight's head in profile on a base; the eye is a hole (even-odd fill) so any background shows through.
  knight: (
    <>
      <path
        fillRule="evenodd" fill="currentColor"
        d="M8 19c0-3.2 1.6-5 3.6-6.6l-2.9 1.1c-1 .5-2.2.3-2.9-.5-.6-.7-.6-1.6-.1-2.4l3.6-5 .5-2.3 2 1.6c3.9.5 6.5 3.9 6.5 8.6V19zM9.4 8.6a2 2 0 1 0 4 0a2 2 0 1 0-4 0z"
      />
      <path d="M6 20.8h12.5" />
    </>
  ),
};

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}
