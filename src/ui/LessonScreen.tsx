import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Chessboard, type Arrow as BoardArrow } from 'react-chessboard';
import { Chess } from 'chess.js';
import type { Arrow } from '../coach/coach';
import type { Opening } from '../openings/types';
import {
  chapterSteps, finishedChapter, lessonMove, lessonNext, startLesson, userColorOf, type LessonState, type LessonStep,
} from '../teach/lesson';
import type { ProfileData } from '../types';
import { ARROW_COLORS, LAST_MOVE, boardDecorations } from './GameScreen';
import { HistoryBar } from './HistoryBar';
import { OpeningActions } from './OpeningActions';
import { useTapToMove } from './useTapToMove';

/** How long each opponent move stays on its own before the next one (or the next question). */
export const OPPONENT_PAUSE_MS = 600;
/** A tap on Next this soon after the lesson moved on is the second tap of a double tap: ignored. */
export const DOUBLE_TAP_MS = 300;
const START_FEN = new Chess().fen();

const theyPlay = (step: LessonStep) => `They play ${step.san}: ${step.idea}`;

interface Props {
  opening: Opening;
  profile: ProfileData;
  /** Saves lesson progress only (`profile.lessons`). */
  onProfile: (p: ProfileData) => void;
  onBack: () => void;
  /** The opening is its slot's choice: no Use in my games at the end. */
  isChoice: boolean;
  gameInProgress: boolean;
  onPractice: (id: string) => void;
  onUse: (id: string) => void;
}

/** Opponent moves being played through one at a time, then the state they lead to. */
interface Playing { steps: number[]; at: number; next: LessonState }

/**
 * One opening's lesson, driven only by the lesson state machine: no game, coach or engine, and
 * nothing recorded except the chapters finished.
 */
export function LessonScreen({ opening, profile, onProfile, onBack, isChoice, gameInProgress, onPractice, onUse }: Props) {
  const [state, setState] = useState(() => startLesson(opening, profile.lessons?.[opening.id]?.done ?? []));
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  /** When Next or the end of an opponent move last changed the phase or chapter, for DOUBLE_TAP_MS. */
  const changedAt = useRef(-Infinity);

  const steps = useMemo(() => chapterSteps(opening, state.chapterIndex), [opening, state.chapterIndex]);
  const color = userColorOf(opening);
  const chapter = opening.chapters[state.chapterIndex];
  const intro = state.phase === 'intro' ? opening.intro[state.introIndex] : undefined;
  const lastChapter = state.chapterIndex === opening.chapters.length - 1;

  const saveFinished = (chapterId: string) => {
    const p = profileRef.current;
    const prev = p.lessons?.[opening.id];
    const done = prev?.done.includes(chapterId) ? prev.done : [...(prev?.done ?? []), chapterId];
    const finishedAt = prev?.finishedAt ?? (opening.chapters.every((c) => done.includes(c.id)) ? Date.now() : undefined);
    onProfile({ ...p, lessons: { ...p.lessons, [opening.id]: { done, ...(finishedAt !== undefined ? { finishedAt } : {}) } } });
  };

  const commit = (next: LessonState) => {
    if (next.phase !== state.phase || next.chapterIndex !== state.chapterIndex) changedAt.current = Date.now();
    setState(next);
    setViewPly(null);
    const id = finishedChapter(opening, next);
    if (id) saveFinished(id);
  };

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (playing.at + 1 < playing.steps.length) setPlaying({ ...playing, at: playing.at + 1 });
      else { setPlaying(null); commit(playing.next); }
    }, OPPONENT_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [playing]);

  const next = () => {
    if (playing || Date.now() - changedAt.current < DOUBLE_TAP_MS) return;
    setViewPly(null);
    const n = lessonNext(opening, state);
    if (state.phase === 'explain') {
      // The opponent moves between this step and the next question (or the chapter's end).
      const end = n.phase === 'move' ? n.stepIndex : steps.length;
      const between: number[] = [];
      for (let i = state.stepIndex + 1; i < end; i++) if (steps[i].by === 'opponent') between.push(i);
      if (between.length > 0) { setPlaying({ steps: between, at: 0, next: n }); return; }
    }
    commit(n);
    if ((state.phase === 'intro' || state.phase === 'chapter_end') && n.phase === 'move') {
      // A new chapter: the opponent's moves before its first question are played through too.
      const before = chapterSteps(opening, n.chapterIndex).slice(0, n.stepIndex);
      const between = before.flatMap((step, i) => (step.by === 'opponent' ? [i] : []));
      if (between.length > 0) setPlaying({ steps: between, at: 0, next: n });
    }
  };

  // Plies of the chapter on the board, for the history arrows.
  const playingIndex = playing ? playing.steps[playing.at] : null;
  const plies = playingIndex !== null ? playingIndex + 1
    : state.phase === 'intro' ? 0
    : state.phase === 'move' ? state.stepIndex
    : state.phase === 'explain' ? state.stepIndex + 1
    : steps.length;
  const viewing = viewPly !== null && !intro;
  const liveFen = playingIndex !== null ? steps[playingIndex].fenAfter : state.fen;
  const boardFen = viewing ? (viewPly < 0 ? steps[0].fenBefore : steps[viewPly].fenAfter) : liveFen;
  const canMove = !playing && !viewing && state.phase === 'move';

  const stepView = (delta: -1 | 1) => {
    const at = (viewPly ?? plies - 1) + delta;
    setViewPly(at >= plies - 1 ? null : Math.max(-1, at));
  };

  const tryMove = (from: string, to: string): boolean => {
    tap.clear();
    if (!canMove) return false;
    const n = lessonMove(opening, state, from + to);
    if (n === state) return false; // illegal, or a promotion (none are taught)
    // A move between two taps on Next means they are no double tap.
    changedAt.current = -Infinity;
    setState(n);
    return n.phase === 'explain';
  };
  const tap = useTapToMove(color, canMove, (from) => {
    try { return new Chess(state.fen).moves({ square: from as never, verbose: true }).map((m) => m.to); } catch { return []; }
  }, (from, to) => { tryMove(from, to); });

  const shown: Arrow[] = intro
    ? (intro.arrows ?? []).map((a) => ({ ...a, color: 'blue' }))
    : canMove && state.feedback?.kind === 'shown'
      ? [{ from: steps[state.stepIndex].uci.slice(0, 2), to: steps[state.stepIndex].uci.slice(2, 4), color: 'green' }]
      : [];
  const arrows: BoardArrow[] = shown.map((a) => ({ startSquare: a.from, endSquare: a.to, color: ARROW_COLORS[a.color] }));

  const squareStyles: Record<string, CSSProperties> = {};
  const lastIndex = intro ? -1 : viewing ? viewPly : plies - 1;
  if (lastIndex >= 0) {
    squareStyles[steps[lastIndex].uci.slice(0, 2)] = LAST_MOVE;
    squareStyles[steps[lastIndex].uci.slice(2, 4)] = LAST_MOVE;
  }
  Object.assign(squareStyles, tap.selectionStyles);
  const deco = boardDecorations({
    fen: boardFen, userColor: color, isUserTurn: false, viewing, watching: false, attackLines: false, rings: intro?.rings ?? [],
  });
  for (const [sq, style] of Object.entries(deco.squareStyles)) squareStyles[sq] = { ...squareStyles[sq], ...style };

  // Under Coach: the opponent's moves just played, then the goal and any feedback.
  const coachLines = (): { text: string; className?: string }[] => {
    if (playingIndex !== null) return [{ text: theyPlay(steps[playingIndex]) }];
    const step = steps[state.stepIndex];
    switch (state.phase) {
      case 'move': {
        const lines: { text: string; className?: string }[] = [];
        for (let i = state.stepIndex - 1; i >= 0 && steps[i].by === 'opponent'; i--) lines.unshift({ text: theyPlay(steps[i]) });
        if (step.prompt) lines.push({ text: step.prompt, className: 'prompt' });
        if (state.feedback) lines.push({ text: state.feedback.text, className: `feedback ${state.feedback.kind}` });
        return lines;
      }
      case 'explain':
        return [
          { text: `✓ ${step.san}.`, className: 'right' }, { text: step.idea },
          ...(step.name ? [{ text: `This is the ${step.name}.` }] : []),
        ];
      case 'chapter_end':
        return [{ text: chapter.summary }];
      case 'done':
        return [{ text: `You've finished the ${opening.name} lesson.`, className: 'right' }];
      default:
        return [];
    }
  };
  const lines = coachLines();

  return (
    <div className="lesson">
      <button type="button" className="link back" onClick={onBack}>← Openings</button>
      <h1>{opening.name} · Lesson {state.chapterIndex + 1} of {opening.chapters.length}: {chapter.title}</h1>

      <div className="board" data-testid="lesson-board" data-fen={boardFen} data-arrows={shown.map((a) => a.color).join(',')}>
        <Chessboard
          options={{
            id: 'lesson',
            position: boardFen || START_FEN,
            boardOrientation: color === 'w' ? 'white' : 'black',
            allowDragging: canMove,
            allowDrawingArrows: false,
            arrows,
            squareStyles,
            animationDurationInMs: 200,
            onPieceDrop: ({ sourceSquare, targetSquare }) => (targetSquare !== null ? tryMove(sourceSquare, targetSquare) : false),
            onSquareClick: tap.onSquareClick,
          }}
        />
      </div>
      {!intro && plies > 0 && <HistoryBar plies={plies} viewPly={viewing ? viewPly : null} onStep={stepView} />}
      {viewing && (
        <p className="viewing-note">
          Looking back at an earlier position.{' '}
          <button type="button" className="link" onClick={() => setViewPly(null)}>Back to the lesson</button>
        </p>
      )}

      {intro ? (
        <section className="card" aria-labelledby="intro-title">
          <h2 id="intro-title">{intro.title}</h2>
          <p>{intro.text}</p>
          <div className="actions"><button type="button" className="primary" onClick={next}>Next</button></div>
        </section>
      ) : (
        <section className="card coach-text" aria-label="Coach">
          <h2>Coach</h2>
          <div role="status">
            {lines.map((line, i) => <p key={i} className={line.className}>{line.text}</p>)}
          </div>
          {!playing && state.phase === 'explain' && (
            <div className="actions"><button type="button" className="primary" onClick={next}>Next</button></div>
          )}
          {state.phase === 'chapter_end' && (
            <div className="actions">
              <button type="button" className="primary" onClick={next}>{lastChapter ? 'Next' : 'Next chapter'}</button>
            </div>
          )}
          {state.phase === 'done' && (
            <OpeningActions
              opening={opening} isChoice={isChoice} gameInProgress={gameInProgress} onPractice={onPractice} onUse={onUse}
              practiceLabel="Play it" primary
            />
          )}
        </section>
      )}
    </div>
  );
}
