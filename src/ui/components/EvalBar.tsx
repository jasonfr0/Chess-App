import { evalFraction, evalLabel, type Evaluation } from '../../coach/evalLabel';
import type { Color } from '../../types';

export const NO_EVALUATION = 'No evaluation yet';
/** A viewed (history) position with no value: none is on its way, so not "yet". */
export const NO_EVALUATION_HERE = 'No evaluation for this position';
/** Appended to the bar's name while the next search runs: the value shown is the last one. */
const UPDATING = ' (updating)';

const labelOf = (evaluation: Evaluation | null, viewing: boolean) =>
  evaluation ? evalLabel(evaluation) : viewing ? NO_EVALUATION_HERE : NO_EVALUATION;

interface BarProps {
  /** From White's side. */
  evaluation: Evaluation | null;
  pending: boolean;
  /** The user's colour sits at the bottom, as on their side of the board. */
  userColor: Color;
  blank?: boolean;
  /** A history position is shown rather than the live one. */
  viewing?: boolean;
}

/**
 * The evaluation bar: a vertical strip beside the board, always fully filled white and black, the
 * split moving toward whoever is ahead. An image named by its label (the visible caption is hidden
 * from assistive tech). `pending` dims the last value (and says so) while the next search runs; with no value the
 * strip is neutral and empty. `blank` (the Watch player) keeps the strip's place with no value and
 * nothing for a screen reader, so the board does not move.
 */
export function EvalBar({ evaluation, pending, userColor, blank = false, viewing = false }: BarProps) {
  if (blank) return <div className="eval-bar blank" aria-hidden="true" />;
  if (!evaluation) return <div className="eval-bar empty" role="img" aria-label={labelOf(null, viewing)} />;
  const white = <div key="w" className="eval-part white" style={{ height: `${evalFraction(evaluation) * 100}%` }} />;
  const black = <div key="b" className="eval-part black" />;
  return (
    <div className={`eval-bar${pending ? ' pending' : ''}`} role="img" aria-label={`${labelOf(evaluation, viewing)}${pending ? UPDATING : ''}`}>
      {userColor === 'w' ? [black, white] : [white, black]}
    </div>
  );
}

/** The bar's label in small muted text under the board, dimmed with the bar while pending. Hidden from assistive tech: the bar is named by it. */
export function EvalCaption({ evaluation, pending, blank = false, viewing = false }: {
  evaluation: Evaluation | null; pending: boolean; blank?: boolean; viewing?: boolean;
}) {
  return (
    <p className={`eval-caption${pending ? ' pending' : ''}${blank ? ' blank' : ''}`} aria-hidden="true">
      {labelOf(evaluation, viewing)}
    </p>
  );
}
