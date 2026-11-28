import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { positionKey, loadNames, nameAt } from '../../src/openings/names';
import { family } from '../../src/teach/naming';
import raw from '../../src/openings/names.json';

function fenAfter(sans: string[]): string {
  const c = new Chess();
  for (const s of sans) c.move(s);
  return c.fen();
}

describe('opening names', () => {
  it('positionKey ignores move counters', () => {
    const a = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const b = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 7 40';
    expect(positionKey(a)).toBe(positionKey(b));
    expect(positionKey(a)).not.toBe(positionKey(a.replace(' b ', ' w ')));
  });

  it('names the Italian Game after 1.e4 e5 2.Nf3 Nc6 3.Bc4', async () => {
    const table = await loadNames();
    const hit = nameAt(table, fenAfter(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']));
    expect(hit && family(hit.name)).toBe('Italian Game');
  });

  it("names the Queen's Gambit Declined after 1.d4 d5 2.c4 e6", async () => {
    const table = await loadNames();
    const hit = nameAt(table, fenAfter(['d4', 'd5', 'c4', 'e6']));
    expect(hit && family(hit.name)).toBe("Queen's Gambit Declined");
  });

  it('is keyed by position, so transpositions give the same entry', async () => {
    const table = await loadNames();
    const a = nameAt(table, fenAfter(['Nf3', 'd5', 'd4']));
    const b = nameAt(table, fenAfter(['d4', 'd5', 'Nf3']));
    expect(a).not.toBeNull();
    expect(a).toEqual(b);
  });

  it('returns null without a table', () => {
    expect(nameAt(null, new Chess().fen())).toBeNull();
  });

  it('has no entry for the start position', async () => {
    expect(nameAt(await loadNames(), new Chess().fen())).toBeNull();
  });

  it('keeps every line to 16 half-moves or fewer', async () => {
    const table = await loadNames();
    const entries = Object.values(table);
    expect(entries.length).toBeGreaterThan(1000);
    for (const e of entries) {
      expect(e.moves.length).toBeGreaterThan(0);
      expect(e.moves.length).toBeLessThanOrEqual(16);
    }
  });

  it('stays under 400 KB', () => {
    expect(JSON.stringify(raw).length).toBeLessThan(400 * 1024);
  });
});
