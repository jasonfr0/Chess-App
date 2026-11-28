import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { ChessboardOptions } from 'react-chessboard';
import { LessonScreen } from '../../src/ui/LessonScreen';
import { defaultProfile } from '../../src/storage/db';
import { openingById } from '../../src/openings/registry';
import { chapterSteps, lessonMove, startLesson, WRONG } from '../../src/teach/lesson';
import type { ProfileData } from '../../src/types';

const board = vi.hoisted(() => ({ options: null as ChessboardOptions | null }));
vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: ChessboardOptions }) => {
    board.options = options;
    return <div data-testid="board" />;
  },
}));

const italian = openingById('italian')!;
const steps0 = chapterSteps(italian, 0);
const firstUser = steps0.findIndex((s) => s.by === 'user');

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const lessonBoard = () => screen.getByTestId('lesson-board');
const fen = () => lessonBoard().getAttribute('data-fen');
const coach = () => screen.getByRole('status');
const drop = (uci: string): boolean => {
  let ok = false;
  act(() => {
    ok = board.options!.onPieceDrop!({
      piece: { isSparePiece: false, position: uci.slice(0, 2), pieceType: 'wP' }, sourceSquare: uci.slice(0, 2), targetSquare: uci.slice(2, 4),
    });
  });
  return ok;
};
const tap = (square: string, pieceType: string | null) => {
  act(() => { board.options!.onSquareClick!({ square, piece: pieceType ? { pieceType } : null }); });
};
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const wait = (ms = 600) => act(() => { vi.advanceTimersByTime(ms); });

function setup(profile: ProfileData = defaultProfile(), isChoice = true, opening = italian) {
  let current = profile;
  const onProfile = vi.fn((p: ProfileData) => { current = p; view.rerender(el()); });
  const onPractice = vi.fn();
  const onUse = vi.fn();
  const onBack = vi.fn();
  const el = () => (
    <LessonScreen
      opening={opening} profile={current} onProfile={onProfile} onBack={onBack}
      isChoice={isChoice} gameInProgress={false} onPractice={onPractice} onUse={onUse}
    />
  );
  const view = render(el());
  return { onProfile, onPractice, onUse, onBack };
}

const skipIntro = () => { for (let i = 0; i < italian.intro.length; i++) click('Next'); };

/** Plays chapter `c` from its first user move to its end (the chapter_end screen). */
function playChapter(c: number) {
  for (const step of chapterSteps(italian, c)) {
    if (step.by !== 'user') continue;
    expect(drop(step.uci)).toBe(true);
    click('Next');
    for (let i = 0; i < 4; i++) wait();
  }
}

describe('LessonScreen', () => {
  it('walks the intro then asks for the first move', () => {
    setup();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      `${italian.name} · Lesson 1 of ${italian.chapters.length}: ${italian.chapters[0].title}`,
    );
    italian.intro.forEach((card, i) => {
      expect(screen.getByRole('heading', { name: card.title })).toBeInTheDocument();
      expect(screen.getByText(card.text)).toBeInTheDocument();
      expect(board.options!.allowDragging).toBe(false);
      if (card.arrows) expect(lessonBoard().getAttribute('data-arrows')).toBe(card.arrows.map(() => 'blue').join(','));
      if (i < italian.intro.length) click('Next');
    });
    expect(coach()).toHaveTextContent(steps0[firstUser].prompt!);
    expect(board.options!.allowDragging).toBe(true);
    expect(board.options!.boardOrientation).toBe('white');
  });

  it('a right move shows the idea and Next', () => {
    setup();
    skipIntro();
    const step = steps0[firstUser];
    expect(drop(step.uci)).toBe(true);
    expect(coach()).toHaveTextContent(`✓ ${step.san}.`);
    expect(coach()).toHaveTextContent(step.idea);
    if (step.name) expect(coach()).toHaveTextContent(`This is the ${step.name}.`);
    expect(fen()).toBe(step.fenAfter);
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
    expect(board.options!.allowDragging).toBe(false);
  });

  it('a wrong move shows Not that one. and keeps the board', () => {
    setup();
    skipIntro();
    const step = steps0[firstUser];
    expect(drop('a2a3')).toBe(false);
    expect(coach()).toHaveTextContent(WRONG);
    expect(coach()).toHaveTextContent(step.prompt!);
    expect(fen()).toBe(step.fenBefore);
    expect(board.options!.allowDragging).toBe(true);
  });

  it('a second wrong move shows the move and a green arrow', () => {
    setup();
    skipIntro();
    const step = steps0[firstUser];
    drop('a2a3');
    tap('h2', 'wP');
    tap('h3', null);
    let s = startLesson(italian, []);
    s = { ...s, phase: 'move', stepIndex: firstUser, fen: step.fenBefore };
    const expected = lessonMove(italian, lessonMove(italian, s, 'a2a3'), 'h2h3').feedback!;
    expect(expected.kind).toBe('shown');
    expect(coach()).toHaveTextContent(expected.text);
    expect(lessonBoard().getAttribute('data-arrows')).toBe('green');
    expect(board.options!.arrows).toEqual([expect.objectContaining({ startSquare: step.uci.slice(0, 2), endSquare: step.uci.slice(2, 4) })]);
    expect(fen()).toBe(step.fenBefore);
    // The right move still works.
    expect(drop(step.uci)).toBe(true);
    expect(coach()).toHaveTextContent(`✓ ${step.san}.`);
  });

  it("taps during the opponent's move are ignored", () => {
    setup();
    skipIntro();
    const step = steps0[firstUser];
    const reply = steps0[firstUser + 1];
    expect(reply.by).toBe('opponent');
    drop(step.uci);
    click('Next');
    expect(fen()).toBe(reply.fenAfter);
    expect(coach()).toHaveTextContent(`They play ${reply.san}: ${reply.idea}`);
    expect(board.options!.allowDragging).toBe(false);
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    const nextUser = steps0[firstUser + 2];
    expect(drop(nextUser.uci)).toBe(false);
    tap(nextUser.uci.slice(0, 2), 'wN');
    tap(nextUser.uci.slice(2, 4), null);
    expect(fen()).toBe(reply.fenAfter);
    wait();
    expect(coach()).toHaveTextContent(nextUser.prompt!);
    expect(coach()).not.toHaveTextContent('✓');
    expect(board.options!.allowDragging).toBe(true);
    expect(drop(nextUser.uci)).toBe(true);
  });

  it('finishing a chapter saves progress', () => {
    const { onProfile } = setup();
    skipIntro();
    playChapter(0);
    expect(coach()).toHaveTextContent(italian.chapters[0].summary);
    expect(onProfile).toHaveBeenCalledTimes(1);
    const saved = onProfile.mock.calls[0][0];
    expect(saved.lessons?.italian.done).toContain(italian.chapters[0].id);
    expect(saved.lessons?.italian.finishedAt).toBeUndefined();
    click('Next chapter');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`Lesson 2 of ${italian.chapters.length}: ${italian.chapters[1].title}`);
  });

  it('history arrows step back through the chapter, read-only', () => {
    setup();
    skipIntro();
    const step = steps0[firstUser];
    drop(step.uci);
    click('Previous move');
    expect(fen()).toBe(step.fenBefore);
    expect(board.options!.allowDragging).toBe(false);
    click('Next move');
    expect(fen()).toBe(step.fenAfter);
  });

  it('the last chapter offers Play it', () => {
    const last = italian.chapters.length - 1;
    const done = italian.chapters.slice(0, last).map((c) => c.id);
    const { onProfile, onPractice, onUse } = setup({ ...defaultProfile(), lessons: { italian: { done } } }, false);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`Lesson ${last + 1} of ${italian.chapters.length}`);
    playChapter(last);
    const saved = onProfile.mock.calls.at(-1)![0];
    expect(saved.lessons?.italian.done).toEqual(italian.chapters.map((c) => c.id));
    expect(saved.lessons?.italian.finishedAt).toEqual(expect.any(Number));
    click('Next');
    expect(screen.getByText(`You've finished the ${italian.name} lesson.`)).toBeInTheDocument();
    const play = screen.getByRole('button', { name: 'Play it' });
    expect(play).toHaveClass('primary');
    fireEvent.click(play);
    expect(onPractice).toHaveBeenCalledWith('italian');
    click('Use in my games');
    click('Yes');
    expect(onUse).toHaveBeenCalledWith('italian');
  });

  it('a fast second tap on Next does not skip the chapter summary', () => {
    setup();
    skipIntro();
    const steps = chapterSteps(italian, 0);
    const lastUser = steps.map((s) => s.by).lastIndexOf('user');
    for (const step of steps.slice(0, lastUser)) {
      if (step.by !== 'user') continue;
      drop(step.uci);
      click('Next');
      for (let i = 0; i < 4; i++) wait();
    }
    drop(steps[lastUser].uci);
    click('Next');
    expect(coach()).toHaveTextContent(italian.chapters[0].summary);
    // The second tap of a double tap lands on Next chapter: ignored.
    wait(100);
    click('Next chapter');
    expect(coach()).toHaveTextContent(italian.chapters[0].summary);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`Lesson 1 of ${italian.chapters.length}`);
    // A deliberate tap a moment later works.
    wait(300);
    click('Next chapter');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`Lesson 2 of ${italian.chapters.length}`);
  });

  it('a Black lesson: the board faces Black and White\'s first move is played through', () => {
    const e5 = openingById('e5')!;
    const steps = chapterSteps(e5, 0);
    expect(steps[0].by).toBe('opponent');
    setup(defaultProfile(), true, e5);
    expect(board.options!.boardOrientation).toBe('black');
    for (let i = 0; i < e5.intro.length; i++) click('Next');
    // White's first move shows on its own, with its line, and input waits.
    expect(fen()).toBe(steps[0].fenAfter);
    expect(coach()).toHaveTextContent(`They play ${steps[0].san}: ${steps[0].idea}`);
    expect(coach()).not.toHaveTextContent(steps[1].prompt!);
    expect(board.options!.allowDragging).toBe(false);
    expect(drop(steps[1].uci)).toBe(false);
    wait();
    expect(coach()).toHaveTextContent(steps[1].prompt!);
    expect(board.options!.allowDragging).toBe(true);
    expect(drop(steps[1].uci)).toBe(true);
    expect(coach()).toHaveTextContent(`✓ ${steps[1].san}.`);
  });

  it('a chapter reached with Next chapter plays its opening moves through', () => {
    const e5 = openingById('e5')!;
    const steps1 = chapterSteps(e5, 1);
    setup({ ...defaultProfile(), lessons: { e5: { done: [e5.chapters[0].id] } } }, true, e5);
    // The very first load of a lesson starts at the question, the opponent's moves already made.
    expect(fen()).toBe(steps1[1].fenBefore);
    expect(board.options!.allowDragging).toBe(true);
    // Finish chapter 2 and go on to chapter 3: its opening move is played through.
    for (const step of steps1) {
      if (step.by !== 'user') continue;
      expect(drop(step.uci)).toBe(true);
      click('Next');
      for (let i = 0; i < 4; i++) wait();
    }
    expect(coach()).toHaveTextContent(e5.chapters[1].summary);
    click('Next chapter');
    const steps2 = chapterSteps(e5, 2);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`Lesson 3 of ${e5.chapters.length}`);
    expect(fen()).toBe(steps2[0].fenAfter);
    expect(coach()).toHaveTextContent(`They play ${steps2[0].san}: ${steps2[0].idea}`);
    expect(board.options!.allowDragging).toBe(false);
    wait();
    expect(fen()).toBe(steps2[1].fenBefore);
    expect(coach()).toHaveTextContent(steps2[1].prompt!);
    expect(board.options!.allowDragging).toBe(true);
  });

  it('leaving during an opponent move clears its timer', () => {
    const e5 = openingById('e5')!;
    setup(defaultProfile(), true, e5);
    for (let i = 0; i < e5.intro.length; i++) click('Next');
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('nothing is recorded in moves, themes or teaching', () => {
    const before = defaultProfile();
    const { onProfile } = setup(structuredClone(before));
    skipIntro();
    drop('a2a3');
    drop('h2h3');
    playChapter(0);
    click('Next chapter');
    playChapter(1);
    expect(onProfile).toHaveBeenCalled();
    for (const [p] of onProfile.mock.calls) {
      expect(p.moves).toEqual(before.moves);
      expect(p.themes).toEqual(before.themes);
      expect(p.teaching).toEqual(before.teaching);
    }
  });
});
