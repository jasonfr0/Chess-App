import { describe, it, expect } from 'vitest';
import { evalFraction, evalLabel, evaluationFor, type Evaluation } from '../../src/coach/evalLabel';
import type { Analysis } from '../../src/types';

const cp = (n: number): Evaluation => ({ cp: n, mate: null });
const mate = (n: number): Evaluation => ({ cp: null, mate: n });

const WHITE_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1';
const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
const analysis = (fen: string, score: { cp: number | null; mate: number | null }): Analysis => (
  { fen, depth: 14, lines: [{ uci: ['e2e4'], ...score }] }
);

describe('evalLabel', () => {
  it('names the thresholds for the user', () => {
    expect(evalLabel(cp(0))).toBe('Even');
    expect(evalLabel(cp(79))).toBe('Even');
    expect(evalLabel(cp(80))).toBe("You're a little ahead");
    expect(evalLabel(cp(299))).toBe("You're a little ahead");
    expect(evalLabel(cp(300))).toBe("You're ahead");
    expect(evalLabel(cp(899))).toBe("You're ahead");
    expect(evalLabel(cp(900))).toBe("You're winning");
  });
  it('names the thresholds for the opponent', () => {
    expect(evalLabel(cp(-0))).toBe('Even');
    expect(evalLabel(cp(-79))).toBe('Even');
    expect(evalLabel(cp(-80))).toBe("They're a little ahead");
    expect(evalLabel(cp(-299))).toBe("They're a little ahead");
    expect(evalLabel(cp(-300))).toBe("They're ahead");
    expect(evalLabel(cp(-899))).toBe("They're ahead");
    expect(evalLabel(cp(-900))).toBe("They're winning");
    expect(evalLabel(cp(-665))).toBe("They're ahead"); // one hanging bishop, as this engine reports it
  });
  it('names a forced mate for and against', () => {
    expect(evalLabel(mate(3))).toBe('You can force checkmate in 3');
    expect(evalLabel(mate(-3))).toBe('They can force checkmate in 3');
  });
});

describe('evaluationFor', () => {
  it('keeps the sign when it is the user to move, flips it when it is the opponent', () => {
    expect(evaluationFor(analysis(WHITE_TO_MOVE, { cp: 120, mate: null }), WHITE_TO_MOVE, 'w')).toEqual(cp(120));
    expect(evaluationFor(analysis(BLACK_TO_MOVE, { cp: 120, mate: null }), BLACK_TO_MOVE, 'w')).toEqual(cp(-120));
    expect(evaluationFor(analysis(BLACK_TO_MOVE, { cp: 120, mate: null }), BLACK_TO_MOVE, 'b')).toEqual(cp(120));
    expect(evaluationFor(analysis(WHITE_TO_MOVE, { cp: 120, mate: null }), WHITE_TO_MOVE, 'b')).toEqual(cp(-120));
  });
  it('turns a mate score to the user for both colours', () => {
    // The side to move mates in 2: good for the user only when the user is the side to move.
    expect(evaluationFor(analysis(WHITE_TO_MOVE, { cp: null, mate: 2 }), WHITE_TO_MOVE, 'w')).toEqual(mate(2));
    expect(evaluationFor(analysis(WHITE_TO_MOVE, { cp: null, mate: 2 }), WHITE_TO_MOVE, 'b')).toEqual(mate(-2));
    expect(evaluationFor(analysis(BLACK_TO_MOVE, { cp: null, mate: -1 }), BLACK_TO_MOVE, 'w')).toEqual(mate(1));
    expect(evaluationFor(analysis(BLACK_TO_MOVE, { cp: null, mate: -1 }), BLACK_TO_MOVE, 'b')).toEqual(mate(-1));
  });
  it('a level position stays 0, not -0', () => {
    expect(Object.is(evaluationFor(analysis(BLACK_TO_MOVE, { cp: 0, mate: null }), BLACK_TO_MOVE, 'w')!.cp, 0)).toBe(true);
  });
  it('is null when the engine gave nothing', () => {
    expect(evaluationFor(null, WHITE_TO_MOVE, 'w')).toBeNull();
    expect(evaluationFor({ fen: WHITE_TO_MOVE, depth: 0, lines: [] }, WHITE_TO_MOVE, 'w')).toBeNull();
    expect(evaluationFor(analysis(WHITE_TO_MOVE, { cp: null, mate: null }), WHITE_TO_MOVE, 'w')).toBeNull();
  });
});

describe('evalFraction', () => {
  it('is half for an even position', () => {
    expect(evalFraction(cp(0))).toBe(0.5);
  });
  it('grows with the score and stays within 0.05–0.95', () => {
    const scores = [-5000, -900, -400, -100, -10, 0, 10, 100, 400, 900, 5000];
    const shares = scores.map((s) => evalFraction(cp(s)));
    for (let i = 1; i < shares.length; i++) expect(shares[i]).toBeGreaterThan(shares[i - 1] - 1e-12);
    expect(shares.every((f) => f >= 0.05 && f <= 0.95)).toBe(true);
    expect(evalFraction(cp(100))).toBeGreaterThan(0.5);
    expect(evalFraction(cp(-100))).toBeLessThan(0.5);
  });
  it('a forced mate fills the bar to its ends', () => {
    expect(evalFraction(mate(3))).toBe(0.95);
    expect(evalFraction(mate(-3))).toBe(0.05);
  });
});
