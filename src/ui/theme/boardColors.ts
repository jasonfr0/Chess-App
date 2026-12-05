import type { CSSProperties } from 'react';
import type { ThemeMode } from './theme';

/**
 * The board's colours per theme. The meanings are fixed (green = suggestion, red = threat or
 * refutation, blue = last move, red king square = check); the hues suit each theme's squares.
 */
export interface BoardColors {
  light: string; dark: string;
  /** The coordinate labels' ink: one dark colour readable on both square colours (WCAG AA, 4.5:1). */
  notation: string;
  lastMove: string; check: string; ring: string; selected: string;
  arrows: { green: string; red: string; blue: string };
}

const COLORS: Record<ThemeMode, BoardColors> = {
  light: {
    light: '#eef3e2', dark: '#6fae8f', notation: '#123524',
    lastMove: 'rgba(47, 107, 255, 0.32)',
    check: 'rgba(229, 56, 62, 0.8)',
    ring: 'rgba(255, 176, 0, 0.95)',
    selected: 'rgba(255, 194, 51, 0.6)',
    arrows: { green: '#18b26b', red: '#e5383e', blue: '#2f6bff' },
  },
  dark: {
    light: '#dfe6f7', dark: '#6f86c9', notation: '#0b1430',
    lastMove: 'rgba(56, 200, 255, 0.5)',
    check: 'rgba(255, 77, 87, 0.85)',
    ring: 'rgba(255, 194, 51, 0.95)',
    selected: 'rgba(255, 194, 51, 0.65)',
    arrows: { green: '#3ee6b0', red: '#ff5a64', blue: '#38c8ff' },
  },
};

export function boardColors(mode: ThemeMode): BoardColors {
  return COLORS[mode];
}

/** The react-chessboard options that paint the squares and coordinates in these colours. */
export function squareColorOptions(c: BoardColors) {
  const notation: CSSProperties = { color: c.notation, fontWeight: 700 };
  return {
    lightSquareStyle: { backgroundColor: c.light } as CSSProperties,
    darkSquareStyle: { backgroundColor: c.dark } as CSSProperties,
    // One dark ink on both square colours (the other square's colour, react-chessboard's default, is too faint).
    lightSquareNotationStyle: notation,
    darkSquareNotationStyle: notation,
  };
}
