import { describe, it, expect } from 'vitest';
import { suggestEvalOff, SUGGEST_EVAL_OFF } from '../../src/profile/evalBar';
import type { SavedGame } from '../../src/storage/db';
import type { Verdict } from '../../src/coach/classify';
import type { Theme } from '../../src/types';

const verdict = (theme: Theme = 'other', flagged = false): Verdict => ({
  flagged, severity: 'ok', cpLoss: 0, area: 'opening', theme, recommendation: 'play_on',
  bestUci: 'e2e4', bestSan: 'e4', refutationSan: [],
});
const g = (i: number, extra: Partial<SavedGame> = {}): SavedGame => ({
  id: 'g' + i, startedAt: i, userColor: 'w', moves: [], verdicts: [verdict()],
  result: { winner: 'w', reason: 'resign' }, evalBarMoves: 18, userMoves: 20, ...extra,
});

describe('suggestEvalOff', () => {
  it('copy is verbatim', () => {
    expect(SUGGEST_EVAL_OFF).toBe("You've been judging positions well — try turning the evaluation bar off so your moves count toward your progress.");
  });
  it('true for 3 qualifying games', () => {
    expect(suggestEvalOff([g(1), g(2), g(3)])).toBe(true);
  });
  it('uses the 3 most recent finished games', () => {
    expect(suggestEvalOff([g(0, { evalBarMoves: 0 }), g(1), g(2), g(3)])).toBe(true);
    expect(suggestEvalOff([g(1), g(2), g(3), g(4, { result: null, evalBarMoves: 0 })])).toBe(true);
  });
  it('false if one game is at 70%', () => {
    expect(suggestEvalOff([g(1), g(2, { evalBarMoves: 14 }), g(3)])).toBe(false);
  });
  it('false if one game has a flagged hanging_piece', () => {
    expect(suggestEvalOff([g(1), g(2, { verdicts: [verdict('hanging_piece', true)] }), g(3)])).toBe(false);
  });
  it('unflagged inaccuracy with a threat theme does not disqualify', () => {
    expect(suggestEvalOff([g(1), g(2, { verdicts: [verdict('hanging_piece', false)] }), g(3)])).toBe(true);
  });
  it('unflagged blunder/mistake with a threat theme disqualifies', () => {
    for (const severity of ['blunder', 'mistake'] as const) {
      const v = { ...verdict('hanging_piece', false), severity };
      expect(suggestEvalOff([g(1), g(2, { verdicts: [v] }), g(3)])).toBe(false);
    }
  });
  it('clamps the ratio at 1', () => {
    expect(suggestEvalOff([g(1), g(2, { evalBarMoves: 30, userMoves: 20 }), g(3)])).toBe(true);
  });
  it('false with only 2 games', () => {
    expect(suggestEvalOff([g(1), g(2)])).toBe(false);
  });
  it('old games without the fields count as off; short games do not qualify', () => {
    expect(suggestEvalOff([g(1), g(2), g(3, { evalBarMoves: undefined, userMoves: undefined })])).toBe(false);
    expect(suggestEvalOff([g(1), g(2), g(3, { userMoves: 9, evalBarMoves: 9 })])).toBe(false);
  });
  it('counts the bar only: attack lines on every move do not qualify', () => {
    const lines = (i: number) => g(i, { evalBarMoves: 0, attackLinesMoves: 20 });
    expect(suggestEvalOff([lines(1), lines(2), lines(3)])).toBe(false);
  });
  it('ignores teaching games', () => {
    expect(suggestEvalOff([g(1), g(2), g(3), g(4, { mode: 'teach', evalBarMoves: 0, userMoves: 3 })])).toBe(true);
  });
});
