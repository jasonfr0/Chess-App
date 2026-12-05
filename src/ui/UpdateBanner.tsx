import { useRef } from 'react';
import { usePublishedHeight } from './components/usePublishedHeight';

interface Props {
  needRefresh: boolean;
  onReload: () => void;
  onDismiss: () => void;
}

/** The gap between the banner and the bottom bar beneath it: its edge shadow and a clear 8px (styles.css `.update-banner`). */
const GAP_PX = 12;

/** A bar shown when a new version of the app has been downloaded and is ready to use. */
export function UpdateBanner({ needRefresh, onReload, onDismiss }: Props) {
  if (!needRefresh) return null;
  return <Banner onReload={onReload} onDismiss={onDismiss} />;
}

/** While shown, its height is published as --update-banner-h, so the page's end scrolls clear of it. */
function Banner({ onReload, onDismiss }: Omit<Props, 'needRefresh'>) {
  const ref = useRef<HTMLDivElement>(null);
  usePublishedHeight(ref, '--update-banner-h', GAP_PX);
  return (
    <div ref={ref} className="update-banner" role="status">
      <span>A new version is ready.</span>
      <button type="button" className="primary" onClick={onReload}>Reload</button>
      <button type="button" onClick={onDismiss}>Later</button>
    </div>
  );
}
