import { useState, type ReactNode } from 'react';
import type { Opening } from '../openings/types';

export const ENDS_GAME = 'This ends the game you have in progress. Start a practice game?';
export const confirmUse = (name: string) => `Use the ${name} in your games from now on? Games in progress are not changed.`;

interface ConfirmProps { text: string; yes: string; onYes: () => void; onCancel: () => void }

function ConfirmLine({ text, yes, onYes, onCancel }: ConfirmProps) {
  return (
    <div className="confirm" role="group" aria-label="Confirm">
      <p>{text}</p>
      <div className="actions">
        <button type="button" className="primary" onClick={onYes}>{yes}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

interface Props {
  opening: Opening;
  /** The opening is already its slot's choice: no Use in my games. */
  isChoice: boolean;
  gameInProgress: boolean;
  onPractice: (id: string) => void;
  onUse: (id: string) => void;
  /** The practice button's label and look: `Practice game` on the Openings page, a primary `Play it` after a lesson. */
  practiceLabel?: string;
  primary?: boolean;
  /** Buttons shown before these (the Openings page's Lesson). */
  children?: ReactNode;
}

/** Practice game and Use in my games, each asking once, inline, when it changes something. */
export function OpeningActions({ opening, isChoice, gameInProgress, onPractice, onUse, practiceLabel = 'Practice game', primary, children }: Props) {
  const [asking, setAsking] = useState<'practice' | 'use' | null>(null);
  const practice = () => {
    if (gameInProgress) setAsking('practice');
    else onPractice(opening.id);
  };
  return (
    <>
      <div className="actions">
        {children}
        <button type="button" className={primary ? 'primary' : undefined} onClick={practice}>{practiceLabel}</button>
        {!isChoice && <button type="button" onClick={() => setAsking('use')}>Use in my games</button>}
      </div>
      {asking === 'practice' && (
        <ConfirmLine
          text={ENDS_GAME} yes="Start" onCancel={() => setAsking(null)}
          onYes={() => { setAsking(null); onPractice(opening.id); }}
        />
      )}
      {asking === 'use' && !isChoice && (
        <ConfirmLine
          text={confirmUse(opening.name)} yes="Yes" onCancel={() => setAsking(null)}
          onYes={() => { setAsking(null); onUse(opening.id); }}
        />
      )}
    </>
  );
}
