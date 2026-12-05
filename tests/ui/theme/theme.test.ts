import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import tokens from '../../../src/ui/theme/tokens.css?raw';
import indexHtml from '../../../index.html?raw';
import viteConfig from '../../../vite.config.ts?raw';
import { applyTheme, resolveTheme, useResolvedTheme, watchSystemTheme, type Theme } from '../../../src/ui/theme/theme';

/** The value of `--name` in the light (`:root`) or dark (`:root[data-theme="dark"]`) block of tokens.css. */
function token(mode: 'light' | 'dark', name: string): string {
  const selector = mode === 'light' ? /:root\s*\{([^}]*)\}/ : /:root\[data-theme="dark"\]\s*\{([^}]*)\}/;
  const block = selector.exec(tokens)![1];
  return new RegExp(`${name}:\\s*([^;]+);`).exec(block)![1].trim();
}

/** A controllable stand-in for `matchMedia('(prefers-color-scheme: dark)')`. */
function mockSystem(dark: boolean) {
  const listeners = new Set<() => void>();
  const mq = {
    matches: dark,
    addEventListener: (_: string, l: () => void) => { listeners.add(l); },
    removeEventListener: (_: string, l: () => void) => { listeners.delete(l); },
  };
  vi.stubGlobal('matchMedia', vi.fn(() => mq));
  return {
    listeners,
    set(next: boolean) { mq.matches = next; for (const l of [...listeners]) l(); },
  };
}

const themeColor = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

beforeEach(() => {
  delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.remove();
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('resolveTheme', () => {
  it('uses the chosen theme, or the system setting for system and absent', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme(undefined, false)).toBe('light');
    expect(resolveTheme(undefined, true)).toBe('dark');
  });
});

describe('applyTheme', () => {
  it('sets data-theme, the theme-color meta and the pre-paint mirror', () => {
    mockSystem(false);
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(themeColor()).toBe(token('dark', '--bg'));
    expect(localStorage.getItem('chess-coach-theme')).toBe('dark');
    applyTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(themeColor()).toBe(token('light', '--bg'));
    expect(localStorage.getItem('chess-coach-theme')).toBe('light');
  });

  it('follows the system setting for system and absent, remembering "system"', () => {
    mockSystem(true);
    applyTheme(undefined);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('chess-coach-theme')).toBe('system');
    mockSystem(false);
    applyTheme('system');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('updates an existing theme-color meta rather than adding another', () => {
    mockSystem(false);
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
    applyTheme('dark');
    expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1);
    expect(meta.content).toBe(token('dark', '--bg'));
  });

  it('works without matchMedia (treated as a light system)', () => {
    vi.stubGlobal('matchMedia', undefined);
    applyTheme('system');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

describe('watchSystemTheme', () => {
  it('re-applies on a system change only while the theme is system', () => {
    const system = mockSystem(false);
    let theme: Theme | undefined = 'system';
    const stop = watchSystemTheme(() => theme);
    applyTheme(theme);
    system.set(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
    theme = 'light';
    applyTheme(theme);
    system.set(false);
    system.set(true);
    expect(document.documentElement.dataset.theme).toBe('light');
    theme = undefined; // absent = system
    system.set(false);
    expect(document.documentElement.dataset.theme).toBe('light');
    system.set(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
    stop();
    expect(system.listeners.size).toBe(0);
  });
});

describe('useResolvedTheme', () => {
  it('reports the applied mode and follows changes', () => {
    mockSystem(false);
    applyTheme('light');
    const { result } = renderHook(() => useResolvedTheme());
    expect(result.current).toBe('light');
    act(() => applyTheme('dark'));
    expect(result.current).toBe('dark');
  });
});

describe('index.html', () => {
  it("its theme-color meta and pre-paint script use the tokens' page backgrounds", () => {
    const light = token('light', '--bg');
    const dark = token('dark', '--bg');
    expect(indexHtml).toContain(`<meta name="theme-color" content="${light}" />`);
    expect(indexHtml).toContain(`dark ? '${dark}' : '${light}'`);
    // No other colour is written into the page before the app loads.
    expect([...new Set(indexHtml.match(/#[0-9a-f]{6}/gi))].sort()).toEqual([dark, light].sort());
  });
});

describe('web app manifest (vite.config.ts)', () => {
  it("its theme and background colours are the light theme's page background", () => {
    const light = token('light', '--bg');
    expect(/theme_color:\s*'([^']+)'/.exec(viteConfig)?.[1]).toBe(light);
    expect(/background_color:\s*'([^']+)'/.exec(viteConfig)?.[1]).toBe(light);
  });
});
