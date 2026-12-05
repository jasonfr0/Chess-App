import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { openingById } from '../../src/openings/registry';
import type { Opening } from '../../src/openings/types';
import {
  WRONG, chapterSteps, finishedChapter, lessonMove, lessonNext, lessonProgress, startLesson, userColorOf, type LessonState,
} from '../../src/teach/lesson';

const START = new Chess().fen();
const italian = openingById('italian')!;
const fenOf = (sans: string[]) => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };

/** Plays the chapter's user moves, with no Next between them, until the chapter ends. */
function playChapter(o: Opening, s: LessonState): LessonState {
  while (s.phase === 'move') {
    const step = chapterSteps(o, s.chapterIndex)[s.stepIndex];
    s = lessonMove(o, s, step.uci);
  }
  return s;
}

/** The lesson at chapter `id`, at its first user move. */
function atChapter(o: Opening, id: string): LessonState {
  const i = o.chapters.findIndex((c) => c.id === id);
  // Chapter 0 without the intro: the restart after every chapter is done.
  const done = o.chapters.slice(0, i === 0 ? o.chapters.length : i).map((c) => c.id);
  const s = startLesson(o, done);
  expect(s).toMatchObject({ phase: 'move', chapterIndex: i });
  return s;
}

describe('chapterSteps', () => {
  it('walks the chapter path with positions, ideas, names and prompts', () => {
    const steps = chapterSteps(italian, 0);
    expect(steps.map((s) => s.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    expect(steps.map((s) => s.by)).toEqual(['user', 'opponent', 'user', 'opponent', 'user']);
    expect(steps[0]).toMatchObject({ uci: 'e2e4', fenBefore: START, fenAfter: fenOf(['e4']), name: "King's Pawn Opening" });
    expect(steps[0].prompt).toBe(italian.chapters[0].prompts!['0']);
    expect(steps[1].prompt).toBeNull();
    expect(steps[2].prompt).toBe(italian.tree[0].children[0].plan);
    expect(steps[4]).toMatchObject({ uci: 'f1c4', name: 'Italian Game', idea: italian.tree[0].children[0].children[0].children[0].children[0].idea });
  });

  it("a chapter's prompt override wins over the plan", () => {
    const i = italian.chapters.findIndex((c) => c.prompts?.['0']);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(chapterSteps(italian, i)[0].prompt).toBe(italian.chapters[i].prompts!['0']);
  });

  it('userColorOf follows the slot', () => {
    expect(userColorOf(italian)).toBe('w');
    expect(userColorOf(openingById('e5')!)).toBe('b');
    expect(userColorOf(openingById('qgd')!)).toBe('b');
  });
});

describe('lesson', () => {
  it('starts with the intro, then chapter 1', () => {
    let s = startLesson(italian, []);
    expect(s).toMatchObject({ openingId: 'italian', phase: 'intro', introIndex: 0, chapterIndex: 0, feedback: null });
    for (let i = 1; i < italian.intro.length; i++) {
      s = lessonNext(italian, s);
      expect(s).toMatchObject({ phase: 'intro', introIndex: i });
    }
    s = lessonNext(italian, s);
    expect(s).toMatchObject({ phase: 'move', chapterIndex: 0, stepIndex: 0, tries: 0, feedback: null, fen: START, last: null });
  });

  it('a right move goes straight on to the next user move and remembers the move just played', () => {
    let s = lessonNext(italian, { ...startLesson(italian, []), introIndex: italian.intro.length - 1 });
    s = lessonMove(italian, s, 'e2e4');
    // Black's reply has been played through: no stop to explain.
    expect(s).toMatchObject({ phase: 'move', stepIndex: 2, last: 0, tries: 0, feedback: null, fen: fenOf(['e4', 'e5']) });
    s = lessonMove(italian, s, 'g1f3');
    expect(s).toMatchObject({ phase: 'move', stepIndex: 4, last: 2, fen: fenOf(['e4', 'e5', 'Nf3', 'Nc6']) });
  });

  it('a right move after wrong tries resets the tries', () => {
    let s = atChapter(italian, 'first-moves');
    s = lessonMove(italian, s, 'a2a3');
    expect(s.tries).toBe(1);
    s = lessonMove(italian, s, 'e2e4');
    expect(s).toMatchObject({ phase: 'move', stepIndex: 2, last: 0, tries: 0, feedback: null });
  });

  it("the chapter's last right move ends the chapter by itself", () => {
    let s = atChapter(italian, 'first-moves');
    const steps = chapterSteps(italian, s.chapterIndex);
    const lastUser = steps.map((x) => x.by).lastIndexOf('user');
    while (s.stepIndex !== lastUser) s = lessonMove(italian, s, steps[s.stepIndex].uci);
    expect(s.phase).toBe('move');
    s = lessonMove(italian, s, steps[lastUser].uci);
    expect(s).toMatchObject({ phase: 'chapter_end', last: lastUser, feedback: null, fen: steps.at(-1)!.fenAfter });
    expect(finishedChapter(italian, s)).toBe('first-moves');
  });

  it('Next does nothing while a move is asked', () => {
    const s = atChapter(italian, 'first-moves');
    expect(lessonNext(italian, s)).toBe(s);
    const after = lessonMove(italian, s, 'e2e4');
    expect(lessonNext(italian, after)).toBe(after);
  });

  it('first wrong move gives a hint and keeps the position', () => {
    const s = atChapter(italian, 'giuoco-piano');
    const after = lessonMove(italian, s, 'd2d4');
    expect(after.phase).toBe('move');
    expect(after.tries).toBe(1);
    expect(after.fen).toBe(s.fen);
    expect(after.feedback?.kind).toBe('wrong');
    expect(after.feedback?.text.startsWith('Not that one.')).toBe(true);
    expect(after.feedback?.text).toBe(`${WRONG} The move this chapter is looking for is a pawn move.`);
  });

  it('the hint names the piece that makes the move, and never repeats the prompt', () => {
    const hintAt = (chapterId: string, san: string) => {
      let s = atChapter(italian, chapterId);
      const steps = chapterSteps(italian, s.chapterIndex);
      while (steps[s.stepIndex].san !== san) s = lessonMove(italian, s, steps[s.stepIndex].uci);
      // a2a3 is legal at every step used here and is in no tree.
      const t = lessonMove(italian, s, 'a2a3');
      expect(t.feedback?.kind).toBe('wrong');
      expect(t.feedback!.text).not.toContain(steps[s.stepIndex].prompt!);
      return t.feedback!.text;
    };
    expect(hintAt('first-moves', 'e4')).toBe('Not that one. The move this chapter is looking for is a pawn move.');
    expect(hintAt('first-moves', 'Nf3')).toBe('Not that one. The move this chapter is looking for is a knight move.');
    expect(hintAt('giuoco-piano', 'Bc4')).toBe('Not that one. The move this chapter is looking for is a bishop move.');
    expect(hintAt('two-knights', 'O-O')).toBe('Not that one. The move this chapter is looking for is a king move.');
  });

  it('second wrong move shows the move', () => {
    const s = atChapter(italian, 'first-moves');
    let t = lessonMove(italian, { ...s }, 'd2d4');
    t = lessonMove(italian, t, 'g1f3');
    expect(t).toMatchObject({ phase: 'move', tries: 2, fen: START, feedback: { kind: 'shown', text: 'The move is e4.' } });
    // The user must still play it.
    expect(lessonMove(italian, t, 'e2e4')).toMatchObject({ phase: 'move', stepIndex: 2, last: 0, tries: 0, feedback: null });
  });

  it('another tree move is called playable', () => {
    let s = atChapter(italian, 'giuoco-piano');
    const steps = chapterSteps(italian, s.chapterIndex);
    // Play up to c3, where the tree also has O-O.
    while (steps[s.stepIndex].san !== 'c3') s = lessonMove(italian, s, steps[s.stepIndex].uci);
    const t = lessonMove(italian, s, 'e1g1');
    expect(t.tries).toBe(1);
    expect(t.fen).toBe(s.fen);
    expect(t.feedback).toEqual({
      kind: 'alternative',
      text: 'That is also playable, but this chapter follows a different line.',
    });
  });

  it('a named tree move is called playable with its name', () => {
    const o: Opening = {
      id: 'test-white', name: 'Test Opening', slot: 'white', rootPlan: 'Take some of the center.',
      tree: [
        { san: 'd4', idea: 'Your pawn takes some of the center.', main: true, children: [] },
        { san: 'e4', name: "King's Pawn Opening", idea: 'Your pawn takes some of the center.', children: [] },
      ],
      intro: [], chapters: [{ id: 'one', title: 'One', path: ['d4'], summary: 'Done.' }],
    };
    // No prompt override and no opponent move before the first user move: the root plan.
    expect(chapterSteps(o, 0)[0].prompt).toBe('Take some of the center.');
    expect(lessonMove(o, startLesson(o, ['x']), 'e2e4').feedback).toEqual({
      kind: 'alternative', text: "That is also playable (King's Pawn Opening), but this chapter follows a different line.",
    });
  });

  it('moves are ignored outside the move phase', () => {
    const intro = startLesson(italian, []);
    expect(lessonMove(italian, intro, 'e2e4')).toEqual(intro);
    const end = playChapter(italian, atChapter(italian, 'first-moves'));
    expect(lessonMove(italian, end, 'g8f6')).toEqual(end);
  });

  it('an illegal move changes nothing', () => {
    const s = atChapter(italian, 'first-moves');
    for (const uci of ['e2e5', 'e7e5', 'zz', '', 'e2e4x', 'a1a1']) expect(lessonMove(italian, s, uci)).toEqual(s);
    // A promotion without a piece is no move either.
    const promo: LessonState = { ...s, fen: '8/P6k/8/8/8/8/8/K7 w - - 0 1' };
    expect(lessonMove(italian, promo, 'a7a8')).toEqual(promo);
  });

  it('the chapter ends with chapter_end and reports its id', () => {
    const s = atChapter(italian, 'first-moves');
    expect(finishedChapter(italian, s)).toBeNull();
    const end = playChapter(italian, s);
    expect(end).toMatchObject({ phase: 'chapter_end', chapterIndex: 0, fen: fenOf(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']) });
    expect(finishedChapter(italian, end)).toBe('first-moves');
    const next = lessonNext(italian, end);
    // A new chapter forgets the last chapter's move.
    expect(next).toMatchObject({ phase: 'move', chapterIndex: 1, stepIndex: 0, tries: 0, feedback: null, fen: START, last: null });
    expect(finishedChapter(italian, next)).toBeNull();
  });

  it('resumes at the first unfinished chapter', () => {
    const s = startLesson(italian, ['first-moves']);
    expect(s).toMatchObject({ phase: 'move', chapterIndex: 1, stepIndex: 0, fen: START });
    expect(startLesson(italian, ['first-moves', 'two-knights']).chapterIndex).toBe(1);
    expect(startLesson(italian, ['first-moves', 'giuoco-piano']).chapterIndex).toBe(2);
  });

  it('restarts when all are done', () => {
    const s = startLesson(italian, italian.chapters.map((c) => c.id));
    expect(s).toMatchObject({ phase: 'move', chapterIndex: 0, stepIndex: 0, fen: START });
  });

  it('the last chapter leads to done', () => {
    const last = italian.chapters.length - 1;
    const end = playChapter(italian, startLesson(italian, italian.chapters.slice(0, last).map((c) => c.id)));
    expect(end).toMatchObject({ phase: 'chapter_end', chapterIndex: last });
    expect(finishedChapter(italian, end)).toBe(italian.chapters[last].id);
    const done = lessonNext(italian, end);
    expect(done.phase).toBe('done');
    expect(lessonNext(italian, done)).toEqual(done);
    expect(lessonMove(italian, done, 'e2e4')).toEqual(done);
  });

  it("a Black chapter starts with the opponent's first move already played", () => {
    const black: Opening = {
      id: 'test-black', name: 'Test Defense', slot: 'black_e4', rootPlan: 'Take your share of the center.',
      tree: [{
        san: 'e4', idea: 'White takes the center.', plan: 'Take your share of the center.',
        children: [{
          san: 'e5', idea: 'Your pawn takes its share.', main: true,
          children: [{ san: 'Nf3', idea: 'White attacks your pawn.', plan: 'Protect your pawn.', children: [{ san: 'Nc6', idea: 'Your knight protects it.', main: true, children: [] }] }],
        }],
      }],
      intro: [], chapters: [{ id: 'one', title: 'One', path: ['e4', 'e5', 'Nf3', 'Nc6'], summary: 'Done.' }],
    };
    let s = startLesson(black, ['other']);
    expect(s).toMatchObject({ phase: 'move', chapterIndex: 0, stepIndex: 1, fen: fenOf(['e4']) });
    expect(chapterSteps(black, 0)[1].prompt).toBe('Take your share of the center.');
    s = lessonMove(black, s, 'e7e5');
    expect(s).toMatchObject({ phase: 'move', stepIndex: 3, last: 1, fen: fenOf(['e4', 'e5', 'Nf3']) });
    s = lessonMove(black, s, 'b8c6');
    expect(s).toMatchObject({ phase: 'chapter_end', last: 3 });
    expect(lessonNext(black, s).phase).toBe('done');
  });
});

describe('lessonProgress', () => {
  const userSteps = (o: Opening, c: number) => chapterSteps(o, c).filter((st) => st.by === 'user').length;
  const total = italian.chapters.reduce((n, _c, i) => n + userSteps(italian, i), 0);

  it('starts empty, out of every user move in every chapter', () => {
    expect(lessonProgress(italian, startLesson(italian, []), [])).toEqual({ completed: 0, total });
    // Intro cards do not count.
    expect(startLesson(italian, []).phase).toBe('intro');
  });

  it('counts the right moves played in the current chapter', () => {
    let s = atChapter(italian, 'first-moves');
    const steps = chapterSteps(italian, 0);
    for (let n = 0; n < 2; n++) s = lessonMove(italian, s, steps[s.stepIndex].uci);
    expect(s.phase).toBe('move');
    expect(lessonProgress(italian, s, [])).toEqual({ completed: 2, total });
    // A wrong try changes nothing.
    expect(lessonProgress(italian, lessonMove(italian, s, 'a2a3'), [])).toEqual({ completed: 2, total });
  });

  it('a finished chapter counts fully when the next one starts', () => {
    const done = ['first-moves'];
    const s = startLesson(italian, done);
    expect(s).toMatchObject({ phase: 'move', chapterIndex: 1 });
    expect(lessonProgress(italian, s, done)).toEqual({ completed: userSteps(italian, 0), total });
  });

  it('the chapter just ended counts fully, before it is saved', () => {
    const end = playChapter(italian, atChapter(italian, 'first-moves'));
    expect(end.phase).toBe('chapter_end');
    expect(lessonProgress(italian, end, [])).toEqual({ completed: userSteps(italian, 0), total });
    expect(lessonProgress(italian, end, ['first-moves'])).toEqual({ completed: userSteps(italian, 0), total });
  });

  it('a finished lesson is complete', () => {
    const all = italian.chapters.map((c) => c.id);
    const last = italian.chapters.length - 1;
    const end = playChapter(italian, startLesson(italian, all.slice(0, last)));
    const done = lessonNext(italian, end);
    expect(done.phase).toBe('done');
    expect(lessonProgress(italian, done, all)).toEqual({ completed: total, total });
    expect(lessonProgress(italian, done, [])).toEqual({ completed: total, total });
  });

  it('ignores chapter ids the opening no longer has, and never passes the total', () => {
    const all = italian.chapters.map((c) => c.id);
    expect(lessonProgress(italian, startLesson(italian, ['gone']), ['gone']).completed).toBe(0);
    // A lesson restarted after every chapter is done stays full.
    expect(lessonProgress(italian, startLesson(italian, all), all)).toEqual({ completed: total, total });
  });
});
