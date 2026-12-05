/** A rounded bar that fills from the left; `label` is its accessible name. */
export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const now = Math.min(Math.max(value, 0), max);
  const percent = max > 0 ? (now / max) * 100 : 0;
  return (
    <div className="progress-bar" role="progressbar" aria-label={label} aria-valuenow={now} aria-valuemin={0} aria-valuemax={max}>
      <div className="progress-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}
