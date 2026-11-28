import { describe, it, expect, beforeAll } from 'vitest';
import { Chess } from 'chess.js';
import { teachOptions, previewLine, afterDash, NO_REASON, MAX_OPTIONS, PREVIEW_PLIES } from '../../src/teach/options';
import { findJargon } from '../../src/coach/jargon';
import type { TeachOption } from '../../src/teach/options';
import type { Color } from '../../src/types';
import { bookReplies } from '../../src/openings/repertoire';
import { loadNames } from '../../src/openings/names';
import type { NameTable } from '../../src/openings/names';
import { deriveReasons, reasonText } from '../../src/coach/reasons';
import type { Analysis, EngineLine } from '../../src/types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const analysis = (fen: string, lines: EngineLine[]): Analysis => ({ fen, depth: 14, lines });

describe('teachOptions', () => {
  it('a custom start position where no repertoire move is legal is out of book', () => {
    const fen = '4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1';
    expect(bookReplies('w', []).length).toBeGreaterThan(0);
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: [], area: 'endgame',
      analysis: analysis(fen, [{ uci: ['e1e2', 'e8e7'], cp: 0, mate: null }]),
    });
    expect(r.inBook).toBe(false);
    expect(r.options.map((o) => o.uci)).toEqual(['e1e2']);
    expect(teachOptions({ fen, userColor: 'w', sanHistory: [], area: 'endgame', analysis: null })).toEqual({ inBook: false, options: [], bestReasons: null });
  });

  it('a custom start position is never in book, even where the repertoire move is legal', () => {
    // The standard start without Black's a-pawn: 1.e4 is legal, but this is not the repertoire's position.
    const fen = 'rnbqkbnr/1ppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(teachOptions({ fen, userColor: 'w', sanHistory: [], area: 'opening', analysis: null }).inBook).toBe(true);
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: [], area: 'opening', customStart: true,
      analysis: analysis(fen, [{ uci: ['g1f3', 'g8f6'], cp: 30, mate: null }]),
    });
    expect(r.inBook).toBe(false);
    expect(r.options.map((o) => o.uci)).toEqual(['g1f3']);
    expect(teachOptions({ fen, userColor: 'w', sanHistory: [], area: 'opening', customStart: true, analysis: null }))
      .toEqual({ inBook: false, options: [], bestReasons: null });
  });

  it('in the repertoire, the options are the book moves, main line first', () => {
    const r = teachOptions({ fen: START, userColor: 'w', sanHistory: [], area: 'opening', analysis: null });
    const nodes = bookReplies('w', []);
    const main = nodes.find((n) => n.main) ?? nodes[0];
    expect(r.inBook).toBe(true);
    expect(r.options[0].san).toBe(main.san);
    expect(r.options.length).toBeLessThanOrEqual(MAX_OPTIONS);
    for (const o of r.options) expect(o.reason.length).toBeGreaterThan(0);
    expect(r.bestReasons).not.toBeNull();
    // With no engine line, Watch follows the repertoire's continuation.
    expect(r.options[0].watch?.[0].uci).toBe('e2e4');
  });

  it("the engine's favourite is not added in book", () => {
    const r = teachOptions({
      fen: START, userColor: 'w', sanHistory: [], area: 'opening',
      analysis: analysis(START, [{ uci: ['a2a3', 'e7e5'], cp: 40, mate: null }, { uci: ['e2e4', 'e7e5', 'g1f3'], cp: 30, mate: null }]),
    });
    expect(r.inBook).toBe(true);
    expect(r.options.some((o) => o.uci === 'a2a3')).toBe(false);
    expect(r.options[0].watch?.map((p) => p.uci)).toEqual(['e2e4', 'e7e5', 'g1f3']);
  });

  it('a forced mate only pairs with forced mates', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1';
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: ['h3', 'h6'], area: 'opening',
      analysis: analysis(fen, [{ uci: ['f3f7'], cp: null, mate: 1 }, { uci: ['d2d3'], cp: 300, mate: null }]),
    });
    expect(r.inBook).toBe(false);
    expect(r.options.map((o) => o.uci)).toEqual(['f3f7']);
    expect(r.bestReasons?.checkmate).toBe(true);
  });

  it('drops lines more than 50 worse', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1';
    // Precondition: the dropped move has a checked reason, so only the margin can drop it.
    expect(reasonText('Bc4', deriveReasons(fen, 'f1c4', { book: null, area: 'middlegame', line: ['f1c4'] }))).not.toBeNull();
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: ['h3'], area: 'middlegame',
      analysis: analysis(fen, [
        { uci: ['d2d4', 'e5d4'], cp: 80, mate: null },
        { uci: ['b1c3', 'g8f6'], cp: 40, mate: null },
        { uci: ['f1c4', 'g8f6'], cp: 20, mate: null },
      ]),
    });
    expect(r.inBook).toBe(false);
    expect(r.options.map((o) => o.uci)).toEqual(['d2d4', 'b1c3']);
    expect(r.options[0].watch?.length).toBe(2);
  });

  it('one analysed line gives one option', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1';
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: ['h3'], area: 'middlegame',
      analysis: analysis(fen, [{ uci: ['d2d4', 'e5d4'], cp: 80, mate: null }, { uci: ['d2d4', 'c6d4'], cp: 75, mate: null }]),
    });
    expect(r.options).toHaveLength(1);
  });

  it('the best move with no checked reason gets the honest line', () => {
    const fen = '4k3/8/8/8/8/8/P7/4K3 w - - 0 1';
    expect(reasonText('Kf1', deriveReasons(fen, 'e1f1', { book: null, area: 'endgame', line: ['e1f1'] }))).toBeNull();
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: ['h3'], area: 'endgame',
      analysis: analysis(fen, [{ uci: ['e1f1'], cp: 0, mate: null }]),
    });
    expect(r.options).toHaveLength(1);
    expect(r.options[0].reason).toBe(NO_REASON);
    expect(r.bestReasons).not.toBeNull();
  });

  it('a non-best move with no checked reason is dropped', () => {
    const fen = '4k3/8/8/8/8/8/P7/4K3 w - - 0 1';
    expect(reasonText('Kf1', deriveReasons(fen, 'e1f1', { book: null, area: 'endgame', line: ['e1f1'] }))).toBeNull();
    expect(reasonText('a4', deriveReasons(fen, 'a2a4', { book: null, area: 'endgame', line: ['a2a4'] }))).not.toBeNull();
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: ['h3'], area: 'endgame',
      analysis: analysis(fen, [{ uci: ['a2a4'], cp: 500, mate: null }, { uci: ['e1f1'], cp: 490, mate: null }]),
    });
    expect(r.options.map((o) => o.uci)).toEqual(['a2a4']);
  });

  it('no analysis out of book gives no options', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1';
    const r = teachOptions({ fen, userColor: 'w', sanHistory: ['h3'], area: 'middlegame', analysis: null });
    expect(r.inBook).toBe(false);
    expect(r.options).toEqual([]);
    expect(r.bestReasons).toBeNull();
  });
});

/** A reason reads after "{san} – ": it never opens with the move again, and it has no jargon. */
function expectReadable(options: TeachOption[]) {
  for (const o of options) {
    expect(o.reason.startsWith(o.san), `${o.san} – ${o.reason}`).toBe(false);
    expect(o.reason.charAt(0)).toBe(o.reason.charAt(0).toUpperCase());
    expect(findJargon(o.reason), o.reason).toEqual([]);
  }
}

describe('option reasons', () => {
  it("a book option's reason is the repertoire node's idea", () => {
    const fen = new Chess(); fen.move('e4'); fen.move('e5');
    const r = teachOptions({ fen: fen.fen(), userColor: 'w', sanHistory: ['e4', 'e5'], area: 'opening', analysis: null });
    const nodes = bookReplies('w', ['e4', 'e5']);
    expect(r.inBook).toBe(true);
    for (const o of r.options) expect(o.reason).toBe(nodes.find((n) => n.san === o.san)!.idea);
    expect(r.bestReasons).not.toBeNull();
  });

  it('no book option in the repertoire repeats its move, and none has jargon', () => {
    let positions = 0;
    const visit = (color: Color, history: string[]) => {
      if (history.length > 24) return;
      const chess = new Chess();
      for (const san of history) chess.move(san);
      if (chess.turn() === color) {
        const r = teachOptions({ fen: chess.fen(), userColor: color, sanHistory: history, area: 'opening', analysis: null });
        expectReadable(r.options);
        positions++;
      }
      for (const n of bookReplies(color, history)) visit(color, [...history, n.san]);
    };
    visit('w', []);
    visit('b', []);
    expect(positions).toBeGreaterThan(10);
  });

  it('out of book, a reason reads after the move: no SAN at the start', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1';
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: ['h3'], area: 'middlegame',
      analysis: analysis(fen, [{ uci: ['d2d4', 'e5d4'], cp: 80, mate: null }, { uci: ['b1c3', 'g8f6'], cp: 40, mate: null }]),
    });
    expect(r.options.map((o) => o.san)).toEqual(['d4', 'Nc3']);
    expectReadable(r.options);
    const full = reasonText('Nc3', deriveReasons(fen, 'b1c3', { book: null, area: 'middlegame', line: ['b1c3', 'g8f6'] }))!;
    expect(full.startsWith('Nc3 ')).toBe(true);
    expect(r.options[1].reason).toBe(full.charAt(4).toUpperCase() + full.slice(5));
  });

  it('a mate option reads "Checkmate. …"', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1';
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: ['h3', 'h6'], area: 'opening',
      analysis: analysis(fen, [{ uci: ['f3f7'], cp: null, mate: 1 }]),
    });
    expect(r.options[0].san).toBe('Qxf7#');
    expect(r.options[0].reason).toBe('Checkmate. That ends the game: you win.');
    expectReadable(r.options);
  });

  it('afterDash strips the move and keeps other text as is', () => {
    expect(afterDash('Qxf7#', 'Qxf7# is checkmate. That ends the game: you win.')).toBe('Checkmate. That ends the game: you win.');
    expect(afterDash('d4', 'd4 is part of the Queen\'s Gambit. Take the centre.')).toBe('Part of the Queen\'s Gambit. Take the centre.');
    expect(afterDash('Nc3', 'Nc3 brings your knight out.')).toBe('Brings your knight out.');
    expect(afterDash('Nc3', 'Something else.')).toBe('Something else.');
    expect(afterDash('Nc3', null)).toBeNull();
  });
});

describe('previewLine', () => {
  const line = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f8c5'];

  it('one ply is not worth watching', () => {
    expect(previewLine(START, ['e2e4'])).toBeNull();
  });

  it('caps at 6 plies, user first, alternating, with replayed positions', () => {
    const p = previewLine(START, line)!;
    expect(p).toHaveLength(PREVIEW_PLIES);
    const c = new Chess(START);
    p.forEach((ply, i) => {
      expect(ply.by).toBe(i % 2 === 0 ? 'user' : 'opponent');
      const m = c.move({ from: line[i].slice(0, 2), to: line[i].slice(2, 4) });
      expect(ply.uci).toBe(line[i]);
      expect(ply.san).toBe(m.san);
      expect(ply.fen).toBe(c.fen());
    });
  });

  it('stops at an illegal move', () => {
    expect(previewLine(START, ['e2e4', 'e7e5', 'e1e3'])).toHaveLength(2);
  });
});

describe('opening notes', () => {
  let names: NameTable;
  beforeAll(async () => { names = await loadNames(); });
  const fenAfter = (sans: string[]) => {
    const c = new Chess();
    for (const s of sans) c.move(s);
    return c.fen();
  };
  const optionsAt = (userColor: Color, sanHistory: string[], familyBefore: string | null, lines: EngineLine[] = [], table: NameTable | null = names) => {
    const fen = fenAfter(sanHistory);
    return teachOptions({
      fen, userColor, sanHistory, area: 'opening', analysis: lines.length ? analysis(fen, lines) : null, names: table, familiesBefore: familyBefore ? [familyBefore] : [],
    }).options;
  };

  it('an option that enters a named opening says so', () => {
    const r = optionsAt('w', ['e4', 'e5', 'Nf3', 'Nc6'], "King's Pawn Opening");
    expect(r.find((o) => o.san === 'Bc4')?.note).toBe('This is the Italian Game.');
  });

  it('no note inside the same family', () => {
    // In the repertoire: unnamed book moves inside the Giuoco Piano.
    const book = optionsAt('w', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], 'Giuoco Piano');
    expect(book.length).toBeGreaterThan(0);
    for (const o of book) expect(o.note).toBeUndefined();
    // Outside it: the table names the Alapin a Sicilian Defense, the family the game is already in.
    const engine = optionsAt('w', ['e4', 'c5'], 'Sicilian Defense', [{ uci: ['c2c3', 'd7d5'], cp: 30, mate: null }]);
    expect(engine.map((o) => o.san)).toEqual(['c3']);
    expect(engine[0].note).toBeUndefined();
  });

  it('no table, no notes', () => {
    const book = optionsAt('w', ['e4', 'e5', 'Nf3', 'Nc6'], "King's Pawn Opening", [], null);
    const engine = optionsAt('b', ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3'], 'Three Knights Opening', [{ uci: ['g8f6', 'f1b5'], cp: -20, mate: null }], null);
    expect(book.length + engine.length).toBeGreaterThan(1);
    for (const o of [...book, ...engine]) expect(o.note).toBeUndefined();
  });

  it('an engine option outside the repertoire gets a table name', () => {
    const same = optionsAt('b', ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3'], 'Three Knights Opening', [{ uci: ['g8f6', 'f1b5'], cp: -20, mate: null }]);
    expect(same.map((o) => o.san)).toEqual(['Nf6']);
    expect(same[0].note).toBe('This is the Four Knights Game.');
    const other = optionsAt('b', ['e4', 'e5', 'Nc3', 'Nc6', 'Nf3'], 'Three Knights Opening', [{ uci: ['g8f6', 'f1b5'], cp: -20, mate: null }]);
    expect(other[0].note).toBe('This reaches the Four Knights Game by a different move order.');
  });

  it('an option that returns to the repertoire says so', () => {
    // 1.Nf3 Nf6 2.c4 e6 3.d4 is outside the tree; ...d5 reaches its 1.d4 d5 2.c4 e6 3.Nf3 Nf6.
    const r = optionsAt('b', ['Nf3', 'Nf6', 'c4', 'e6', 'd4'], 'Indian Defense', [{ uci: ['d7d5', 'b1c3'], cp: -20, mate: null }]);
    expect(r.map((o) => o.san)).toEqual(['d5']);
    expect(r[0].note).toBe("This gets back to your Queen's Gambit Declined by a different move order.");
  });

  it('"gets back" names only an opening of the user\'s own side, else says "your openings"', () => {
    // 1.e4 Nc6 2.Nf3 e5 is the e5 tree's 1.e4 e5 2.Nf3 Nc6; its only names (King's Pawn Opening) are White's.
    const e5 = optionsAt('b', ['e4', 'Nc6', 'Nf3'], "King's Pawn Opening", [{ uci: ['e7e5', 'f1c4'], cp: -30, mate: null }]);
    expect(e5.map((o) => o.san)).toEqual(['e5']);
    expect(e5[0].note).toBe('This gets back to your openings by a different move order.');
    // 1.d4 Nf6 2.Bf4 d5 is the qgd tree's answer to the London System, which is White's line.
    const london = optionsAt('b', ['d4', 'Nf6', 'Bf4'], 'Indian Defense', [{ uci: ['d7d5', 'e2e3'], cp: -20, mate: null }]);
    expect(london.map((o) => o.san)).toEqual(['d5']);
    expect(london[0].note).toBe('This gets back to your openings by a different move order.');
    // As White: 1.e4 e5 2.Bc4 Nf6 3.d3 Nc6 4.Nf3 is the tree's Two Knights Defense, a name on Black's move.
    const white = optionsAt('w', ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Nc6'], "Bishop's Opening", [{ uci: ['g1f3', 'f8c5'], cp: 30, mate: null }]);
    expect(white.map((o) => o.san)).toEqual(['Nf3']);
    expect(white[0].note).toBe('This gets back to your Italian Game by a different move order.');
  });

  it('after a transposition the book options follow the tree, without "gets back" again', () => {
    // 1.Nf3 d5 2.d4 Nf6 3.c4 is the tree's 1.d4 d5 2.Nf3 Nf6 3.c4.
    const r = teachOptions({
      fen: fenAfter(['Nf3', 'd5', 'd4', 'Nf6', 'c4']), userColor: 'b', sanHistory: ['Nf3', 'd5', 'd4', 'Nf6', 'c4'],
      area: 'opening', analysis: null, names, familiesBefore: ["Queen's Pawn Opening"],
    });
    expect(r.inBook).toBe(true);
    expect(r.options.map((o) => o.san)).toEqual(bookReplies('b', ['d4', 'd5', 'Nf3', 'Nf6', 'c4']).map((n) => n.san));
    expect(r.options[0].note).toBe("This is the Queen's Gambit Declined.");
  });

  it('a custom start position gets no notes', () => {
    const fen = fenAfter(['e4', 'e5', 'Nf3', 'Nc6']);
    const r = teachOptions({
      fen, userColor: 'w', sanHistory: [], area: 'opening', customStart: true, names, familiesBefore: [],
      analysis: analysis(fen, [{ uci: ['f1c4', 'f8c5'], cp: 30, mate: null }]),
    });
    expect(r.options.map((o) => o.san)).toEqual(['Bc4']);
    expect(r.options[0].note).toBeUndefined();
  });
});
