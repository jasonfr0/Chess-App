import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** The coach's words: a round knight avatar beside a speech bubble. */
export function CoachBubble({ children }: { children: ReactNode }) {
  return (
    <div className="coach-bubble">
      <span className="coach-avatar"><Icon name="knight" size={24} /></span>
      <div className="bubble">{children}</div>
    </div>
  );
}
