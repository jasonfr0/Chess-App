/** A rounded bar that fills from the left; `label` is its accessible name. A `max` of 0 or less is an empty bar. */
export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const top = Math.max(max, 0);
  const now = Math.min(Math.max(value, 0), top);
  const percent = top > 0 ? (now / top) * 100 : 0;
  return (
    <div className="progress-bar" role="progressbar" aria-label={label} aria-valuenow={now} aria-valuemin={0} aria-valuemax={top}>
      <div className="progress-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}
