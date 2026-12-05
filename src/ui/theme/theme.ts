import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark' | 'system';
export type ThemeMode = 'light' | 'dark';

/** The localStorage key the pre-paint script in index.html reads. */
export const THEME_KEY = 'chess-coach-theme';
/** The page background per mode (tokens.css `--bg`), for the phone's status bar. Keep in step with index.html. */
const THEME_COLOR: Record<ThemeMode, string> = { light: '#f4f7fb', dark: '#101626' };
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function resolveTheme(theme: Theme | undefined, systemDark: boolean): ThemeMode {
  if (theme === 'light' || theme === 'dark') return theme;
  return systemDark ? 'dark' : 'light';
}

const systemQuery = (): MediaQueryList | null =>
  typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;

const listeners = new Set<() => void>();

/** Sets data-theme on <html>, the theme-color meta, and mirrors the choice to localStorage key 'chess-coach-theme' for the pre-paint script. */
export function applyTheme(theme: Theme | undefined): void {
  const mode = resolveTheme(theme, systemQuery()?.matches ?? false);
  document.documentElement.dataset.theme = mode;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
  }
  meta.content = THEME_COLOR[mode];
  rememberTheme(theme);
  for (const l of listeners) l();
}

/** Writes the choice to the pre-paint mirror only (say, before a reload that will apply it). */
export function rememberTheme(theme: Theme | undefined): void {
  try { localStorage.setItem(THEME_KEY, theme ?? 'system'); } catch { /* storage blocked: the theme still applies once loaded */ }
}

/** Re-applies when the phone's setting changes while theme is 'system'. Returns an unsubscribe. */
export function watchSystemTheme(getTheme: () => Theme | undefined): () => void {
  const mq = systemQuery();
  if (!mq) return () => {};
  const onChange = () => {
    const theme = getTheme();
    if (theme === undefined || theme === 'system') applyTheme(theme);
  };
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

const currentMode = (): ThemeMode => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The mode on <html> now, re-rendering when applyTheme changes it (for colours CSS cannot reach, like the board's). */
export function useResolvedTheme(): ThemeMode {
  return useSyncExternalStore(subscribe, currentMode, () => 'light');
}
