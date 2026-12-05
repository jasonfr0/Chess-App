import type { Analysis, Color } from '../types';

/** An engine score from the USER's side: positive is good for the user. `mate` is moves to a forced mate. */
export interface Evaluation { cp: number | null; mate: number | null }

/**
 * The engine line's score (side-to-move POV) turned to the user's POV. Null when there is no line,
 * or the line carries no usable score: nothing is guessed (a checkmate or stalemate position has no line).
 */
export function evaluationFor(analysis: Analysis | null, fen: string, userColor: Color): Evaluation | null {
  const line = analysis?.lines[0];
  if (!line || line.mate === 0 || (line.cp === null && line.mate === null)) return null;
  const sign = fen.split(' ')[1] === userColor ? 1 : -1;
  // `|| 0` keeps a flipped 0 from becoming -0.
  return { cp: line.cp === null ? null : sign * line.cp || 0, mate: line.mate === null ? null : sign * line.mate };
}

const MOST = 0.95;
const LEAST = 0.05;

/** Share of the bar for the user, 0.05–0.95; 0.5 is even; mate for the user 0.95, against 0.05. */
export function evalFraction(e: Evaluation): number {
  if (e.mate !== null) return e.mate > 0 ? MOST : LEAST;
  const share = 0.5 + 0.45 * Math.tanh((e.cp ?? 0) / 400);
  return Math.min(MOST, Math.max(LEAST, share));
}

/** The evaluation in the user's words, never a bare number. */
export function evalLabel(e: Evaluation): string {
  if (e.mate !== null) {
    const n = Math.abs(e.mate);
    return e.mate > 0 ? `You can force checkmate in ${n}` : `They can force checkmate in ${n}`;
  }
  const cp = e.cp ?? 0;
  const a = Math.abs(cp);
  if (a < 60) return 'Even';
  const who = cp > 0 ? "You're" : "They're";
  if (a < 200) return `${who} a little ahead`;
  if (a < 600) return `${who} ahead`;
  return `${who} winning`;
}
