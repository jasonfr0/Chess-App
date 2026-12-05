import { evalFraction, evalLabel, type Evaluation } from '../../coach/evalLabel';

export const NO_EVALUATION = 'No evaluation yet';

/**
 * The evaluation bar: the user's share fills the track from the left, with the label beside it. An image
 * named by its label (not a progressbar). `pending` dims the last value while the next search runs;
 * with no evaluation the track is empty and says so. `blank` keeps the row's place (same height) with
 * an empty track, no visible label and nothing for a screen reader: the board below does not move.
 */
export function EvalBar({ evaluation, pending, blank = false }: { evaluation: Evaluation | null; pending: boolean; blank?: boolean }) {
  const label = evaluation ? evalLabel(evaluation) : NO_EVALUATION;
  if (blank) {
    return (
      <div className="eval-bar blank" aria-hidden="true">
        <div className="eval-track" />
        <span className="eval-label">{label}</span>
      </div>
    );
  }
  return (
    <div className={`eval-bar${pending ? ' pending' : ''}`} role="img" aria-label={label}>
      <div className="eval-track">
        {evaluation && <div className="eval-fill" style={{ width: `${evalFraction(evaluation) * 100}%` }} />}
      </div>
      <span className="eval-label">{label}</span>
    </div>
  );
}
