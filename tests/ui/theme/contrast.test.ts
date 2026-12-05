import { describe, it, expect } from 'vitest';
import tokens from '../../../src/ui/theme/tokens.css?raw';
import { boardColors, squareColorOptions } from '../../../src/ui/theme/boardColors';

/** The hex colour tokens of one theme block of tokens.css (aliases and non-colours are skipped). */
function colours(mode: 'light' | 'dark'): Record<string, string> {
  const selector = mode === 'light' ? /:root\s*\{([^}]*)\}/ : /:root\[data-theme="dark"\]\s*\{([^}]*)\}/;
  const block = selector.exec(tokens)?.[1] ?? '';
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}

/** WCAG 2.x relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [16, 8, 0].map((s) => {
    const c = ((n >> s) & 255) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** [foreground, background, minimum ratio] */
const PAIRS: [string, string, number][] = [
  ['--text', '--bg', 4.5], ['--text', '--card', 4.5],
  ['--muted', '--bg', 4.5], ['--muted', '--card', 4.5],
  ['--on-primary', '--primary', 4.5],
  ['--chip-text', '--chip-bg', 4.5], ['--chip-text', '--card', 4.5],
  ['--warn-text', '--warn-bg', 4.5], ['--bad-text', '--bad-bg', 4.5], ['--good-text', '--good-bg', 4.5],
  ['--good-text', '--card', 4.5], ['--bad-text', '--card', 4.5],
  ['--text', '--btn2', 4.5], ['--on-primary', '--danger', 4.5],
  ['--primary', '--bg', 3], ['--on-accent', '--accent', 4.5],
  ['--progress', '--line', 3], ['--eval-outline', '--bg', 3], ['--eval-white', '--eval-black', 3],
  // On the secondary button: Resign, the history arrows and Watch icons, a start tile's note.
  ['--bad-text', '--btn2', 4.5], ['--chip-text', '--btn2', 4.5], ['--muted', '--btn2', 4.5],
  // Text on chip-coloured panels (a chosen start tile, the clock suggestion, an inline confirmation) and links on the page.
  ['--text', '--chip-bg', 4.5], ['--chip-text', '--bg', 4.5],
  // A running clock: the page colour on the text colour.
  ['--bg', '--text', 4.5],
  // The edges of text fields, selects and checkboxes.
  ['--control-edge', '--card', 3], ['--control-edge', '--bg', 3],
];

describe('token contrast (WCAG AA)', () => {
  for (const mode of ['light', 'dark'] as const) {
    const c = colours(mode);
    for (const [fg, bg, min] of PAIRS) {
      it(`${mode}: ${fg} on ${bg} is at least ${min}:1`, () => {
        expect(c[fg], `${fg} missing in ${mode}`).toMatch(/^#/);
        expect(c[bg], `${bg} missing in ${mode}`).toMatch(/^#/);
        expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(min);
      });
    }
  }

  it('the helper matches known WCAG values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

describe('board coordinates (WCAG AA)', () => {
  for (const mode of ['light', 'dark'] as const) {
    const c = boardColors(mode);
    it(`${mode}: the coordinate ink is at least 4.5:1 on both square colours`, () => {
      expect(contrast(c.notation, c.light)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.notation, c.dark)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${mode}: both squares' coordinates are drawn in that ink`, () => {
      const o = squareColorOptions(c);
      expect(o.lightSquareNotationStyle.color).toBe(c.notation);
      expect(o.darkSquareNotationStyle.color).toBe(c.notation);
    });
  }
});
