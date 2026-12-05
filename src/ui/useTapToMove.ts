import { useState, type CSSProperties } from 'react';
import type { Color } from '../types';
import { boardColors } from './theme/boardColors';
import { useResolvedTheme } from './theme/theme';

export const TARGET: CSSProperties = { backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.3) 22%, transparent 24%)' };

export interface SquareClick { square: string; piece: { pieceType: string } | null }

/**
 * Tap a piece, then a square: the board input shared by the game and the lesson. `targets` lists the
 * squares the piece on `from` can move to; `move` is called for a tap on one of them. `color` null or
 * `canMove` false ignores taps.
 */
export function useTapToMove(
  color: Color | null, canMove: boolean, targets: (from: string) => string[], move: (from: string, to: string) => void,
) {
  const [selected, setSelected] = useState<string | null>(null);
  const selectedColor = boardColors(useResolvedTheme()).selected;

  const onSquareClick = ({ square, piece }: SquareClick) => {
    if (!color || !canMove) return;
    const mine = piece !== null && piece.pieceType[0] === color;
    if (selected && selected !== square && !mine) {
      setSelected(null);
      if (targets(selected).includes(square)) move(selected, square);
      return;
    }
    setSelected(mine && selected !== square ? square : null);
  };

  /** The selected square and its targets, while moving is allowed. */
  const selectionStyles: Record<string, CSSProperties> = {};
  if (selected && canMove) {
    selectionStyles[selected] = { backgroundColor: selectedColor };
    for (const sq of targets(selected)) selectionStyles[sq] = TARGET;
  }

  return { onSquareClick, selectionStyles, clear: () => setSelected(null) };
}
