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
  it('names White at each threshold', () => {
    expect(evalLabel(cp(0))).toBe('Even');
    expect(evalLabel(cp(79))).toBe('Even');
    expect(evalLabel(cp(80))).toBe('White is a little ahead');
    expect(evalLabel(cp(299))).toBe('White is a little ahead');
    expect(evalLabel(cp(300))).toBe('White is ahead');
    expect(evalLabel(cp(899))).toBe('White is ahead');
    expect(evalLabel(cp(900))).toBe('White is winning');
  });
  it('names Black at each threshold', () => {
    expect(evalLabel(cp(-0))).toBe('Even');
    expect(evalLabel(cp(-79))).toBe('Even');
    expect(evalLabel(cp(-80))).toBe('Black is a little ahead');
    expect(evalLabel(cp(-299))).toBe('Black is a little ahead');
    expect(evalLabel(cp(-300))).toBe('Black is ahead');
    expect(evalLabel(cp(-899))).toBe('Black is ahead');
    expect(evalLabel(cp(-900))).toBe('Black is winning');
    expect(evalLabel(cp(-665))).toBe('Black is ahead'); // one hanging bishop, as this engine reports it
  });
  it('names a forced mate for either colour', () => {
    expect(evalLabel(mate(3))).toBe('White can force checkmate in 3');
    expect(evalLabel(mate(-3))).toBe('Black can force checkmate in 3');
  });
  it('never says you, they or a bare number', () => {
    for (const e of [cp(0), cp(150), cp(-450), cp(2000), mate(2), mate(-1)]) {
      expect(evalLabel(e)).not.toMatch(/\b(you|they)\b|^-?\d+$/i);
    }
  });
});

describe('evaluationFor (White\'s point of view)', () => {
  it('keeps the sign with White to move, flips it with Black to move', () => {
    expect(evaluationFor(analysis(WHITE_TO_MOVE, { cp: 120, mate: null }), WHITE_TO_MOVE)).toEqual(cp(120));
    expect(evaluationFor(analysis(BLACK_TO_MOVE, { cp: 120, mate: null }), BLACK_TO_MOVE)).toEqual(cp(-120));
  });
  it('turns a mate score to White for either side to move', () => {
    // The side to move mates in 2.
    expect(evaluationFor(analysis(WHITE_TO_MOVE, { cp: null, mate: 2 }), WHITE_TO_MOVE)).toEqual(mate(2));
    expect(evaluationFor(analysis(BLACK_TO_MOVE, { cp: null, mate: 2 }), BLACK_TO_MOVE)).toEqual(mate(-2));
    // The side to move is mated in 1.
    expect(evaluationFor(analysis(WHITE_TO_MOVE, { cp: null, mate: -1 }), WHITE_TO_MOVE)).toEqual(mate(-1));
    expect(evaluationFor(analysis(BLACK_TO_MOVE, { cp: null, mate: -1 }), BLACK_TO_MOVE)).toEqual(mate(1));
  });
  it('does not depend on which colour the user plays: the label names the colour', () => {
    // Black to move, Black 2.5 pawns up: "Black is ahead" whether the user is White or Black.
    const e = evaluationFor(analysis(BLACK_TO_MOVE, { cp: 450, mate: null }), BLACK_TO_MOVE)!;
    expect(evalLabel(e)).toBe('Black is ahead');
    expect(evalFraction(e)).toBeLessThan(0.5); // the white part is the smaller
  });
  it('a level position stays 0, not -0', () => {
    expect(Object.is(evaluationFor(analysis(BLACK_TO_MOVE, { cp: 0, mate: null }), BLACK_TO_MOVE)!.cp, 0)).toBe(true);
  });
  it('is null when the engine gave nothing', () => {
    expect(evaluationFor(null, WHITE_TO_MOVE)).toBeNull();
    expect(evaluationFor({ fen: WHITE_TO_MOVE, depth: 0, lines: [] }, WHITE_TO_MOVE)).toBeNull();
    expect(evaluationFor(analysis(WHITE_TO_MOVE, { cp: null, mate: null }), WHITE_TO_MOVE)).toBeNull();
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
  it('is gentle enough to agree with the labels: one piece down leaves about a fifth', () => {
    expect(evalFraction(cp(-665))).toBeGreaterThan(0.2);
    expect(evalFraction(cp(-665))).toBeLessThan(0.25);
    expect(1 - evalFraction(cp(665))).toBeGreaterThan(0.2);
    expect(1 - evalFraction(cp(665))).toBeLessThan(0.25);
    expect(evalFraction(cp(300))).toBeCloseTo(0.5 + 0.45 * Math.tanh(300 / 900), 10);
  });
  it('a forced mate gives White (or Black) the most of the bar', () => {
    expect(evalFraction(mate(3))).toBe(0.95);
    expect(evalFraction(mate(-3))).toBe(0.05);
  });
});
