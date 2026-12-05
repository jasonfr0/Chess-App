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

const nextButton = () => screen.queryByRole('button', { name: 'Next' });

/** Plays chapter `c` of `opening` from its first user move to its end (the chapter_end screen), with moves only. */
function playChapter(c: number, opening = italian) {
  const steps = chapterSteps(opening, c);
  const lastUser = steps.map((s) => s.by).lastIndexOf('user');
  steps.forEach((step, i) => {
    if (step.by !== 'user') return;
    expect(drop(step.uci)).toBe(true);
    // The last chapter's end has its own Next, to the done screen.
    if (i < lastUser) expect(nextButton()).not.toBeInTheDocument();
    for (let t = 0; t < 4; t++) wait();
  });
}

describe('LessonScreen', () => {
  it('never shows the evaluation bar', () => {
    setup();
    skipIntro();
    expect(document.querySelector('.eval-bar')).toBeNull();
    expect(screen.queryByRole('img', { name: /even|ahead|winning|checkmate|no evaluation/i })).not.toBeInTheDocument();
  });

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

  it('a right move shows the idea at once and no Next', () => {
    setup();
    skipIntro();
    const step = steps0[firstUser];
    expect(drop(step.uci)).toBe(true);
    expect(coach()).toHaveTextContent(`✓ ${step.san}.`);
    expect(coach()).toHaveTextContent(step.idea);
    if (step.name) expect(coach()).toHaveTextContent(`This is the ${step.name}.`);
    expect(fen()).toBe(step.fenAfter);
    expect(nextButton()).not.toBeInTheDocument();
    expect(board.options!.allowDragging).toBe(false);
  });

  it("the last move's explanation stays while the next move is asked, and is replaced by the next right move", () => {
    setup();
    skipIntro();
    const step = steps0[firstUser];
    const reply = steps0[firstUser + 1];
    const nextUser = steps0[firstUser + 2];
    drop(step.uci);
    wait();
    expect(coach()).toHaveTextContent(nextUser.prompt!);
    expect(screen.getByRole('heading', { name: 'Your last move' })).toBeInTheDocument();
    expect(coach()).toHaveTextContent(`✓ ${step.san}.`);
    expect(coach()).toHaveTextContent(step.idea);
    expect(coach()).toHaveTextContent(`They play ${reply.san}: ${reply.idea}`);
    expect(nextButton()).not.toBeInTheDocument();
    // A wrong try keeps it.
    drop('a2a3');
    expect(coach()).toHaveTextContent(`✓ ${step.san}.`);
    expect(coach()).toHaveTextContent(WRONG);
    expect(drop(nextUser.uci)).toBe(true);
    expect(coach()).toHaveTextContent(`✓ ${nextUser.san}.`);
    expect(coach()).toHaveTextContent(nextUser.idea);
    expect(coach()).not.toHaveTextContent(`✓ ${step.san}.`);
    expect(coach()).not.toHaveTextContent(WRONG);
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
    // The move stays on its own while the reply waits its pause; input waits too.
    expect(fen()).toBe(step.fenAfter);
    expect(coach()).not.toHaveTextContent('They play');
    expect(screen.queryByRole('heading', { name: 'Now' })).not.toBeInTheDocument();
    expect(board.options!.allowDragging).toBe(false);
    expect(nextButton()).not.toBeInTheDocument();
    const nextUser = steps0[firstUser + 2];
    expect(drop(nextUser.uci)).toBe(false);
    tap(nextUser.uci.slice(0, 2), 'wN');
    tap(nextUser.uci.slice(2, 4), null);
    expect(fen()).toBe(step.fenAfter);
    expect(coach()).not.toHaveTextContent(nextUser.prompt!);
    wait(599);
    expect(fen()).toBe(step.fenAfter);
    expect(board.options!.allowDragging).toBe(false);
    // The reply lands with its line and the next prompt, and input opens at once.
    wait(1);
    expect(fen()).toBe(reply.fenAfter);
    expect(screen.getByRole('heading', { name: 'Now' })).toBeInTheDocument();
    expect(coach()).toHaveTextContent(`They play ${reply.san}: ${reply.idea}`);
    expect(coach()).toHaveTextContent(nextUser.prompt!);
    expect(nextButton()).not.toBeInTheDocument();
    expect(coach()).toHaveTextContent(`✓ ${step.san}.`);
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
    // The new chapter starts without the last chapter's move.
    expect(screen.queryByRole('heading', { name: 'Your last move' })).not.toBeInTheDocument();
    expect(coach()).not.toHaveTextContent('✓');
  });

  it('a whole chapter is played with moves only and ends on the last move, the summary and Next chapter', () => {
    setup();
    skipIntro();
    const lastUser = steps0.map((s) => s.by).lastIndexOf('user');
    for (const step of steps0.slice(0, lastUser)) {
      if (step.by !== 'user') continue;
      expect(drop(step.uci)).toBe(true);
      expect(nextButton()).not.toBeInTheDocument();
      for (let i = 0; i < 4; i++) wait();
      expect(nextButton()).not.toBeInTheDocument();
    }
    const last = steps0[lastUser];
    expect(drop(last.uci)).toBe(true);
    // At once: no tap and no wait.
    expect(coach()).toHaveTextContent(`✓ ${last.san}.`);
    expect(coach()).toHaveTextContent(last.idea);
    if (last.name) expect(coach()).toHaveTextContent(`This is the ${last.name}.`);
    expect(coach()).toHaveTextContent(italian.chapters[0].summary);
    const text = coach().textContent!;
    expect(text.indexOf(last.idea)).toBeLessThan(text.indexOf(italian.chapters[0].summary));
    expect(nextButton()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next chapter' })).toBeInTheDocument();
    expect(fen()).toBe(last.fenAfter);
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

  it("a fast extra move during the opponent's reply cannot skip or double-advance", () => {
    setup();
    skipIntro();
    const step = steps0[firstUser];
    const nextUser = steps0[firstUser + 2];
    expect(drop(step.uci)).toBe(true);
    // The same move again, and the next one, before the reply lands: both refused.
    expect(drop(step.uci)).toBe(false);
    wait(100);
    expect(drop(nextUser.uci)).toBe(false);
    tap(nextUser.uci.slice(0, 2), 'wN');
    tap(nextUser.uci.slice(2, 4), null);
    expect(coach()).not.toHaveTextContent(`✓ ${nextUser.san}.`);
    wait(499);
    expect(drop(nextUser.uci)).toBe(false);
    expect(coach()).not.toHaveTextContent(nextUser.prompt!);
    wait(1);
    // The reply has landed: one step on, not two.
    expect(fen()).toBe(nextUser.fenBefore);
    expect(coach()).toHaveTextContent(nextUser.prompt!);
    expect(coach()).toHaveTextContent(`✓ ${step.san}.`);
    expect(board.options!.allowDragging).toBe(true);
    expect(drop(nextUser.uci)).toBe(true);
  });

  it('a Black lesson: the board faces Black and White\'s first move is played through', () => {
    const e5 = openingById('e5')!;
    const steps = chapterSteps(e5, 0);
    expect(steps[0].by).toBe('opponent');
    setup(defaultProfile(), true, e5);
    expect(board.options!.boardOrientation).toBe('black');
    for (let i = 0; i < e5.intro.length; i++) click('Next');
    // White's first move waits its pause, and input waits with it.
    expect(fen()).toBe(steps[0].fenBefore);
    expect(coach()).not.toHaveTextContent('They play');
    expect(board.options!.allowDragging).toBe(false);
    expect(drop(steps[1].uci)).toBe(false);
    wait();
    // It lands with its line and the prompt together.
    expect(fen()).toBe(steps[0].fenAfter);
    expect(coach()).toHaveTextContent(`They play ${steps[0].san}: ${steps[0].idea}`);
    expect(coach()).toHaveTextContent(steps[1].prompt!);
    expect(board.options!.allowDragging).toBe(true);
    expect(drop(steps[1].uci)).toBe(true);
    expect(coach()).toHaveTextContent(`✓ ${steps[1].san}.`);
    expect(nextButton()).not.toBeInTheDocument();
    // White's reply is paced too, and input waits for it.
    const reply = steps[2];
    expect(reply.by).toBe('opponent');
    expect(fen()).toBe(steps[1].fenAfter);
    expect(drop(steps[3].uci)).toBe(false);
    wait();
    expect(fen()).toBe(reply.fenAfter);
    expect(coach()).toHaveTextContent(`They play ${reply.san}: ${reply.idea}`);
    expect(coach()).toHaveTextContent(steps[3].prompt!);
    expect(coach()).toHaveTextContent(`✓ ${steps[1].san}.`);
    expect(drop(steps[3].uci)).toBe(true);
  });

  it('a chapter reached with Next chapter plays its opening moves through', () => {
    const e5 = openingById('e5')!;
    const steps1 = chapterSteps(e5, 1);
    setup({ ...defaultProfile(), lessons: { e5: { done: [e5.chapters[0].id] } } }, true, e5);
    // The very first load of a lesson starts at the question, the opponent's moves already made.
    expect(fen()).toBe(steps1[1].fenBefore);
    expect(board.options!.allowDragging).toBe(true);
    // Finish chapter 2 and go on to chapter 3: its opening move is played through.
    playChapter(1, e5);
    expect(coach()).toHaveTextContent(e5.chapters[1].summary);
    click('Next chapter');
    const steps2 = chapterSteps(e5, 2);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`Lesson 3 of ${e5.chapters.length}`);
    expect(fen()).toBe(steps2[0].fenBefore);
    expect(coach()).not.toHaveTextContent('✓');
    expect(coach()).not.toHaveTextContent('They play');
    expect(board.options!.allowDragging).toBe(false);
    wait();
    expect(fen()).toBe(steps2[1].fenBefore);
    expect(coach()).toHaveTextContent(`They play ${steps2[0].san}: ${steps2[0].idea}`);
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

  it("leaving during the opponent's reply to a move clears its timer", () => {
    setup();
    skipIntro();
    drop(steps0[firstUser].uci);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('the lesson progress bar advances after a right move and is pre-filled on resume', () => {
    const userSteps = (c: number) => chapterSteps(italian, c).filter((st) => st.by === 'user').length;
    const total = italian.chapters.reduce((n, _c, i) => n + userSteps(i), 0);
    const bar = () => screen.getByRole('progressbar', { name: 'Lesson progress' });
    setup();
    expect(bar()).toHaveAttribute('aria-valuenow', '0');
    expect(bar()).toHaveAttribute('aria-valuemax', String(total));
    skipIntro();
    drop('a2a3');
    expect(bar()).toHaveAttribute('aria-valuenow', '0');
    drop(steps0[firstUser].uci);
    expect(bar()).toHaveAttribute('aria-valuenow', '1');
    cleanup();
    // Resumed at chapter 2, with chapter 1 already counted.
    setup({ ...defaultProfile(), lessons: { italian: { done: [italian.chapters[0].id, 'gone'] } } });
    expect(bar()).toHaveAttribute('aria-valuenow', String(userSteps(0)));
    expect(bar()).toHaveAttribute('aria-valuemax', String(total));
  });

  it('a celebration shows at chapter end and a large one at lesson end', () => {
    const celebration = () => screen.queryByTestId('celebration');
    setup();
    skipIntro();
    expect(celebration()).not.toBeInTheDocument();
    playChapter(0);
    expect(celebration()).toHaveAttribute('data-size', 'small');
    // It is drawn inside the chapter-end card.
    expect(celebration()!.closest('.lesson-end')).not.toBeNull();
    click('Next chapter');
    expect(celebration()).not.toBeInTheDocument();
    for (let c = 1; c < italian.chapters.length; c++) {
      playChapter(c);
      expect(celebration()).toHaveAttribute('data-size', 'small');
      click(c < italian.chapters.length - 1 ? 'Next chapter' : 'Next');
    }
    expect(screen.getByText(`You've finished the ${italian.name} lesson.`)).toBeInTheDocument();
    expect(celebration()).toHaveAttribute('data-size', 'large');
  });

  it('the chapter-end celebration plays once: gone when finished, and later renders do not bring it back', () => {
    setup();
    skipIntro();
    playChapter(0);
    const burst = screen.getByTestId('celebration');
    // Once it has finished it is gone, and later renders (looking back and returning) do not bring it back.
    fireEvent.animationEnd(burst);
    expect(screen.queryByTestId('celebration')).not.toBeInTheDocument();
    click('Previous move');
    fireEvent.click(screen.getByRole('button', { name: 'Back to the lesson' }));
    expect(screen.queryByTestId('celebration')).not.toBeInTheDocument();
  });

  it('the tick line is new for each right move and stays the same element while the reply plays', () => {
    setup();
    skipIntro();
    const step = steps0[firstUser];
    const nextUser = steps0[firstUser + 2];
    drop(step.uci);
    const first = screen.getByText(`✓ ${step.san}.`);
    expect(first).toHaveClass('right');
    wait();
    // The reply landing re-renders the coach, but the tick is not redrawn (so its pop does not replay).
    expect(screen.getByText(`✓ ${step.san}.`)).toBe(first);
    drop(nextUser.uci);
    const second = screen.getByText(`✓ ${nextUser.san}.`);
    expect(second).not.toBe(first);
    expect(first).not.toBeInTheDocument();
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
