import { useState } from 'react';
import { normalizeSelection, openingById, openingsBySlot } from '../openings/registry';
import type { Opening, Slot } from '../openings/types';
import type { Settings } from '../storage/db';
import type { ProfileData } from '../types';
import { ProgressBar } from './components/ProgressBar';
import { LessonScreen } from './LessonScreen';
import { OpeningActions } from './OpeningActions';

const GROUPS: { slot: Slot; title: string }[] = [
  { slot: 'white', title: 'As White' },
  { slot: 'black_e4', title: 'As Black against 1.e4' },
  { slot: 'black_d4', title: 'As Black against 1.d4' },
];

/** Chapters of `opening` finished, counting only ids the opening still has. */
export function chaptersDone(opening: Opening, profile: ProfileData): number {
  const done = profile.lessons?.[opening.id]?.done ?? [];
  return opening.chapters.filter((c) => done.includes(c.id)).length;
}

interface Props {
  settings: Settings;
  profile: ProfileData;
  onSettings: (s: Settings) => void;
  onProfile: (p: ProfileData) => void;
  /** A saved game is unfinished: a practice game would end it. */
  gameInProgress: boolean;
  /** Start a practice game in this opening (App switches to the Play tab). */
  onPractice: (id: string) => void;
  /** Told when a lesson opens or closes, so App can keep an open lesson mounted across tab switches. */
  onLessonOpen?: (open: boolean) => void;
}

/** The Openings tab: every opening by slot, with its lesson, a practice game and the slot's choice. */
export function OpeningsScreen({ settings, profile, onSettings, onProfile, gameInProgress, onPractice, onLessonOpen }: Props) {
  const [lesson, setLessonState] = useState<string | null>(null);
  const setLesson = (id: string | null) => {
    setLessonState(id);
    onLessonOpen?.(id !== null);
  };
  const selection = normalizeSelection(settings.repertoire);
  const use = (id: string) => {
    const opening = openingById(id);
    if (opening) onSettings({ ...settings, repertoire: { ...selection, [opening.slot]: id } });
  };

  const open = lesson ? openingById(lesson) : undefined;
  if (open) {
    return (
      <LessonScreen
        key={open.id} opening={open} profile={profile} onProfile={onProfile} onBack={() => setLesson(null)}
        isChoice={selection[open.slot] === open.id} gameInProgress={gameInProgress} onPractice={onPractice} onUse={use}
      />
    );
  }

  return (
    <div className="openings">
      <h1>Openings</h1>
      {GROUPS.map(({ slot, title }) => (
        <section key={slot} className="opening-group" aria-labelledby={`slot-${slot}`}>
          <h2 id={`slot-${slot}`}>{title}</h2>
          <ul className="opening-list">
            {openingsBySlot(slot).map((o) => {
              const isChoice = selection[slot] === o.id;
              const done = chaptersDone(o, profile);
              return (
                <li key={o.id} aria-label={o.name} className="opening-row card">
                  <div className="opening-head">
                    <span className="opening-name">{o.name}</span>
                    {isChoice && <span className="chip">✓ In your games</span>}
                  </div>
                  <div className="opening-progress">
                    <ProgressBar value={done} max={o.chapters.length} label={`${o.name} lesson progress`} />
                    <span className="progress-text">{done} of {o.chapters.length} chapters</span>
                  </div>
                  <OpeningActions
                    opening={o} isChoice={isChoice} gameInProgress={gameInProgress} onPractice={onPractice} onUse={use}
                  >
                    <button type="button" className="primary" onClick={() => setLesson(o.id)}>Lesson</button>
                  </OpeningActions>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
