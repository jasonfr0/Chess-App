import { Icon } from './Icon';

type Props = {
  san: string;
  reason: string;
  /** Shown as a chip under the reason (e.g. the opening this move belongs to). */
  note?: string;
} & (
  /** A round Watch button, always named by `watchLabel`. */
  | { onWatch: () => void; watchLabel: string }
  | { onWatch?: undefined; watchLabel?: undefined }
);

/**
 * One suggested move: the move as a bold tile, why it is good, and an optional Watch button. A
 * visually hidden dash keeps "Bc4 – reason" apart when read aloud.
 */
export function OptionTile({ san, reason, note, onWatch, watchLabel }: Props) {
  return (
    <div className="option-tile">
      <strong className="tile-move">{san}</strong>
      <span className="visually-hidden"> – </span>
      <div className="tile-text">
        <span className="tile-reason">{reason}</span>
        {note && <>{' '}<span className="chip">{note}</span></>}
      </div>
      {onWatch && (
        <button type="button" className="round-button" aria-label={watchLabel} onClick={onWatch}>
          <Icon name="watch" size={20} />
        </button>
      )}
    </div>
  );
}
