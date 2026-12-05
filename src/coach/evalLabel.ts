import type { Analysis } from '../types';

/** An engine score from WHITE's side: positive is good for White. `mate` is moves to a forced mate. */
export interface Evaluation { cp: number | null; mate: number | null }

/**
 * The engine line's score (side-to-move POV) turned to White's POV. Null when there is no line,
 * or the line carries no usable score: nothing is guessed (a checkmate or stalemate position has no line).
 */
export function evaluationFor(analysis: Analysis | null, fen: string): Evaluation | null {
  const line = analysis?.lines[0];
  if (!line || line.mate === 0 || (line.cp === null && line.mate === null)) return null;
  const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
  // `|| 0` keeps a flipped 0 from becoming -0.
  return { cp: line.cp === null ? null : sign * line.cp || 0, mate: line.mate === null ? null : sign * line.mate };
}

const MOST = 0.95;
const LEAST = 0.05;

/** White's share of the bar, 0.05–0.95; 0.5 is even; a forced mate for White 0.95, for Black 0.05. */
export function evalFraction(e: Evaluation): number {
  if (e.mate !== null) return e.mate > 0 ? MOST : LEAST;
  const share = 0.5 + 0.45 * Math.tanh((e.cp ?? 0) / 400);
  return Math.min(MOST, Math.max(LEAST, share));
}

/** The evaluation in plain words naming the colours, never a bare number. */
export function evalLabel(e: Evaluation): string {
  if (e.mate !== null) return `${e.mate > 0 ? 'White' : 'Black'} can force checkmate in ${Math.abs(e.mate)}`;
  const cp = e.cp ?? 0;
  const a = Math.abs(cp);
  if (a < 80) return 'Even';
  const who = cp > 0 ? 'White' : 'Black';
  if (a < 300) return `${who} is a little ahead`;
  if (a < 900) return `${who} is ahead`;
  return `${who} is winning`;
}
