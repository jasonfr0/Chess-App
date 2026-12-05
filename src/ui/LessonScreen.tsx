import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Chessboard, type Arrow as BoardArrow } from 'react-chessboard';
import { Chess } from 'chess.js';
import type { Arrow } from '../coach/coach';
import type { Opening } from '../openings/types';
import {
  chapterSteps, finishedChapter, lessonMove, lessonNext, lessonProgress, startLesson, userColorOf, type LessonState, type LessonStep,
} from '../teach/lesson';
import type { ProfileData } from '../types';
import { Celebration } from './components/Celebration';
import { CoachBubble } from './components/CoachBubble';
import { ProgressBar } from './components/ProgressBar';
import { boardDecorations, lastMoveStyle, toBoardArrows } from './GameScreen';
import { HistoryBar } from './HistoryBar';
import { OpeningActions } from './OpeningActions';
import { useTapToMove } from './useTapToMove';
import { boardColors, squareColorOptions } from './theme/boardColors';
import { useResolvedTheme } from './theme/theme';

/** How long the board waits before each opponent move is played. */
export const OPPONENT_PAUSE_MS = 600;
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

/**
 * Opponent moves already in `state` being played one at a time, each after its pause: `steps[at]` is the
 * last one on the board (-1: none yet). When the last one lands this ends, so its line, the next prompt
 * and input all come with it.
 */
interface Playing { steps: number[]; at: number }

/**
 * One line under Coach. `kind` places it: a right move's tick and the feedback are tinted panels of their
 * own; everything else is the coach's words, gathered into bubbles. `className` only styles it.
 */
interface Line { text: string; kind: 'words' | 'tick' | 'feedback'; className?: string }
const words = (text: string, className?: string): Line => ({ text, kind: 'words', ...(className ? { className } : {}) });

/** A celebration due for the chapter-end or done view just reached; `id` gives each one its own mount. */
interface Celebrating { id: number; size: 'small' | 'large' }

/**
 * One opening's lesson, driven only by the lesson state machine: no game, coach or engine, and
 * nothing recorded except the chapters finished.
 */
export function LessonScreen({ opening, profile, onProfile, onBack, isChoice, gameInProgress, onPractice, onUse }: Props) {
  const [state, setState] = useState(() => startLesson(opening, profile.lessons?.[opening.id]?.done ?? []));
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [celebrating, setCelebrating] = useState<Celebrating | null>(null);
  const mode = useResolvedTheme();
  const colors = boardColors(mode);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const steps = useMemo(() => chapterSteps(opening, state.chapterIndex), [opening, state.chapterIndex]);
  const color = userColorOf(opening);
  const chapter = opening.chapters[state.chapterIndex];
  const intro = state.phase === 'intro' ? opening.intro[state.introIndex] : undefined;
  const lastChapter = state.chapterIndex === opening.chapters.length - 1;
  const lessonsDone = profile.lessons?.[opening.id]?.done;
  const finished = useMemo(() => (lessonsDone ?? []).filter((id) => opening.chapters.some((c) => c.id === id)), [lessonsDone, opening]);
  const progress = useMemo(() => lessonProgress(opening, state, finished), [opening, state, finished]);

  const saveFinished = (chapterId: string) => {
    const p = profileRef.current;
    const prev = p.lessons?.[opening.id];
    const done = prev?.done.includes(chapterId) ? prev.done : [...(prev?.done ?? []), chapterId];
    const finishedAt = prev?.finishedAt ?? (opening.chapters.every((c) => done.includes(c.id)) ? Date.now() : undefined);
    onProfile({ ...p, lessons: { ...p.lessons, [opening.id]: { done, ...(finishedAt !== undefined ? { finishedAt } : {}) } } });
  };

  const commit = (next: LessonState) => {
    setState(next);
    setViewPly(null);
    // Celebrated on reaching a chapter's end or the lesson's end, not whenever that view is drawn.
    const ends = next.phase === 'chapter_end' || next.phase === 'done';
    if (ends && next.phase !== state.phase) {
      setCelebrating((c) => ({ id: (c?.id ?? 0) + 1, size: next.phase === 'done' ? 'large' : 'small' }));
    } else if (!ends) setCelebrating(null);
    const id = finishedChapter(opening, next);
    if (id) saveFinished(id);
  };

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (playing.at + 2 < playing.steps.length) setPlaying({ ...playing, at: playing.at + 1 });
      else setPlaying(null);
    }, OPPONENT_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [playing]);

  // Next is only on screen at an intro card or a chapter's end, never while opponent moves play.
  const next = () => {
    const n = lessonNext(opening, state);
    commit(n);
    if (n.phase === 'move') {
      // A new chapter: the opponent's moves before its first question are played through.
      const before = chapterSteps(opening, n.chapterIndex).slice(0, n.stepIndex);
      const between = before.flatMap((step, i) => (step.by === 'opponent' ? [i] : []));
      if (between.length > 0) setPlaying({ steps: between, at: -1 });
    }
  };

  // The last chapter step on the board (-1: none yet), and the plies for the history arrows.
  const shownTo = playing ? (playing.at < 0 ? playing.steps[0] - 1 : playing.steps[playing.at])
    : state.phase === 'intro' ? -1
    : state.phase === 'move' ? state.stepIndex - 1
    : steps.length - 1;
  const plies = shownTo + 1;
  const viewing = viewPly !== null && !intro;
  const liveFen = !playing ? state.fen : shownTo < 0 ? steps[0].fenBefore : steps[shownTo].fenAfter;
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
    commit(n);
    if (n.last === state.last) return false; // wrong: the board stays
    // Right: the lesson has gone on. The replies play one at a time, each after its pause.
    const end = n.phase === 'move' ? n.stepIndex : steps.length;
    const replies: number[] = [];
    for (let i = n.last! + 1; i < end; i++) replies.push(i);
    if (replies.length > 0) setPlaying({ steps: replies, at: -1 });
    return true;
  };
  const tap = useTapToMove(color, canMove, (from) => {
    try { return new Chess(state.fen).moves({ square: from as never, verbose: true }).map((m) => m.to); } catch { return []; }
  }, (from, to) => { tryMove(from, to); });

  const shown: Arrow[] = intro
    ? (intro.arrows ?? []).map((a) => ({ ...a, color: 'blue' }))
    : canMove && state.feedback?.kind === 'shown'
      ? [{ from: steps[state.stepIndex].uci.slice(0, 2), to: steps[state.stepIndex].uci.slice(2, 4), color: 'green' }]
      : [];
  const arrows: BoardArrow[] = toBoardArrows(shown, colors);

  const squareStyles: Record<string, CSSProperties> = {};
  const lastIndex = intro ? -1 : viewing ? viewPly : plies - 1;
  if (lastIndex >= 0) {
    squareStyles[steps[lastIndex].uci.slice(0, 2)] = lastMoveStyle(colors);
    squareStyles[steps[lastIndex].uci.slice(2, 4)] = lastMoveStyle(colors);
  }
  Object.assign(squareStyles, tap.selectionStyles);
  const deco = boardDecorations({
    fen: boardFen, userColor: color, isUserTurn: false, viewing, watching: false, attackLines: false, rings: intro?.rings ?? [], mode,
  });
  for (const [sq, style] of Object.entries(deco.squareStyles)) squareStyles[sq] = { ...squareStyles[sq], ...style };

  // Under Coach: the user's last right move, which stays until the next one; then the opponent's moves
  // on the board since it, then the goal and any feedback, or the chapter's summary.
  const lastStep = state.last !== null && state.phase !== 'done' ? steps[state.last] : null;
  const lastLines: Line[] = lastStep
    ? [
      { text: `✓ ${lastStep.san}.`, kind: 'tick', className: 'right' }, words(lastStep.idea),
      ...(lastStep.name ? [words(`This is the ${lastStep.name}.`)] : []),
    ]
    : [];
  const coachLines = (): Line[] => {
    const lines: Line[] = [];
    for (let i = shownTo; i >= 0 && steps[i].by === 'opponent'; i--) lines.unshift(words(theyPlay(steps[i])));
    if (playing) return lines;
    switch (state.phase) {
      case 'move': {
        const step = steps[state.stepIndex];
        if (step.prompt) lines.push(words(step.prompt, 'prompt'));
        if (state.feedback) lines.push({ text: state.feedback.text, kind: 'feedback', className: `feedback ${state.feedback.kind}` });
        return lines;
      }
      case 'chapter_end':
        return [...lines, words(chapter.summary)];
      case 'done':
        return [{ text: `You've finished the ${opening.name} lesson.`, kind: 'tick', className: 'right' }];
      default:
        return lines;
    }
  };
  const lines = coachLines();
  const paragraphs = (ls: Line[]) => ls.map((line, i) => <p key={i} className={line.className}>{line.text}</p>);
  // The coach's words (their moves, the prompt, the summary) in a bubble; the tick and feedback as tinted panels.
  const said = (ls: Line[]) => {
    const out: ReactNode[] = [];
    let bubble: Line[] = [];
    const flush = () => {
      if (bubble.length > 0) out.push(<CoachBubble key={out.length}>{paragraphs(bubble)}</CoachBubble>);
      bubble = [];
    };
    for (const line of ls) {
      if (line.kind === 'words') bubble.push(line);
      else {
        flush();
        out.push(<p key={out.length} className={line.className}>{line.text}</p>);
      }
    }
    flush();
    return out;
  };
  const ended = state.phase === 'chapter_end' || state.phase === 'done';

  return (
    <div className="lesson">
      <button type="button" className="link back" onClick={onBack}>← Openings</button>
      <h1>{opening.name} · Lesson {state.chapterIndex + 1} of {opening.chapters.length}: {chapter.title}</h1>
      <ProgressBar value={progress.completed} max={progress.total} label="Lesson progress" />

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
            ...squareColorOptions(colors),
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
        <section className="card intro-card" aria-labelledby="intro-title">
          <h2 id="intro-title">{intro.title}</h2>
          <p>{intro.text}</p>
          <div className="actions"><button type="button" className="primary" onClick={next}>Next</button></div>
        </section>
      ) : (
        <section className={ended ? 'card coach-text lesson-end' : 'card coach-text'} aria-label="Coach">
          <h2>Coach</h2>
          {/* Once the opponent's last replies have landed, with the summary and Next. */}
          {celebrating && ended && !playing && <Celebration key={celebrating.id} size={celebrating.size} />}
          <div role="status">
            {lastStep && (
              // Keyed by the move, so each new right move redraws the tick (and its pop) and nothing else does.
              <div className="last-move" key={`${state.chapterIndex}:${state.last}`}>
                <h3 className="section-title">Your last move</h3>
                {paragraphs(lastLines)}
              </div>
            )}
            {lastStep && state.phase === 'move' && lines.length > 0 && <h3 className="section-title">Now</h3>}
            {said(lines)}
          </div>
          {!playing && state.phase === 'chapter_end' && (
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
