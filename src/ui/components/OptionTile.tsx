import { Icon } from './Icon';

interface Props {
  san: string;
  reason: string;
  /** Shown as a chip under the reason (e.g. the opening this move belongs to). */
  note?: string;
  /** Adds a round Watch button, named by `watchLabel`. */
  onWatch?: () => void;
  watchLabel?: string;
}

/** One suggested move: the move as a bold tile, why it is good, and an optional Watch button. */
export function OptionTile({ san, reason, note, onWatch, watchLabel }: Props) {
  return (
    <div className="option-tile">
      <span className="tile-move">{san}</span>
      <div className="tile-text">
        <span className="tile-reason">{reason}</span>
        {note && <span className="chip">{note}</span>}
      </div>
      {onWatch && (
        <button type="button" className="round-button" aria-label={watchLabel} onClick={onWatch}>
          <Icon name="watch" size={20} />
        </button>
      )}
    </div>
  );
}
