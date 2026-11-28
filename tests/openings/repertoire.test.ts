import { describe, it, expect, afterEach } from 'vitest';
import { Chess } from 'chess.js';
import data from './legacyData';
import { lookup, bookReplies, rootPlan, activateSelection, activeSelection, teachLookup, type RepertoireNode } from '../../src/openings/repertoire';
import { DEFAULT_SELECTION } from '../../src/openings/registry';
import { addTestOpening } from './testOpening';
import { moveLeaks } from '../../src/coach/leaks';
import type { Color } from '../../src/types';
import { validateClaims } from '../../src/coach/claude';

const trees: Record<Color, RepertoireNode[]> = { w: data.white, b: data.black };

function walk(
  nodes: RepertoireNode[],
  path: string[],
  visit: (node: RepertoireNode, path: string[], siblings: RepertoireNode[]) => void,
): void {
  for (const node of nodes) {
    const here = [...path, node.san];
    visit(node, here, nodes);
    walk(node.children, here, visit);
  }
}

describe('repertoire tree', () => {
  for (const color of ['w', 'b'] as const) {
    it(`replays every ${color} path legally`, () => {
      let count = 0;
      walk(trees[color], [], (_node, path) => {
        const chess = new Chess();
        for (const san of path) expect(() => chess.move(san), path.join(' ')).not.toThrow();
        expect(chess.history().at(-1)).toBe(path.at(-1));
        count++;
      });
      expect(count).toBeGreaterThan(10);
    });

    it(`has a short, non-empty idea on every ${color} node`, () => {
      walk(trees[color], [], (node, path) => {
        expect(node.idea.trim().length, path.join(' ')).toBeGreaterThan(0);
        expect(node.idea.length, path.join(' ')).toBeLessThanOrEqual(300);
        const sentences = node.idea.split(/[.!?](?:\s|$)/).filter((s) => s.trim()).length;
        expect(sentences, path.join(' ')).toBeLessThanOrEqual(2);
      });
    });

    it(`marks main only on the user's own ${color} moves, one per choice`, () => {
      const userParity = color === 'w' ? 1 : 0; // white moves are odd plies
      const check = (siblings: RepertoireNode[], ply: number) => {
        const mains = siblings.filter((n) => n.main);
        if (ply % 2 === userParity) expect(mains.length).toBe(1);
        else expect(mains.length).toBe(0);
      };
      check(trees[color], 1);
      walk(trees[color], [], (node, path) => {
        if (node.children.length) check(node.children, path.length + 1);
      });
    });
  }

  it('names the Italian Game for White', () => {
    expect(lookup('w', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])?.lineName).toContain('Italian');
  });

  it('uses the deepest named ancestor for the line name', () => {
    const hit = lookup('w', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3']);
    expect(hit?.lineName).toBe('Giuoco Piano');
    expect(hit?.node.san).toBe('c3');
    expect(hit?.inBook).toBe(true);
  });

  it("names the Queen's Gambit Declined for Black", () => {
    expect(lookup('b', ['d4', 'd5', 'c4', 'e6'])?.lineName).toContain("Queen's Gambit Declined");
  });

  it('returns null when out of book', () => {
    expect(lookup('w', ['a3'])).toBeNull();
    expect(lookup('w', [])).toBeNull();
    expect(lookup('w', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'h6', 'Ng5'])).toBeNull();
  });

  it('offers e5 as a book reply to 1.e4 for Black', () => {
    expect(bookReplies('b', ['e4']).map((n) => n.san)).toContain('e5');
  });

  it('offers root moves for an empty history and nothing out of book', () => {
    expect(bookReplies('w', []).map((n) => n.san)).toEqual(['e4']);
    expect(bookReplies('b', []).map((n) => n.san).sort()).toEqual(['d4', 'e4']);
    expect(bookReplies('w', ['a3'])).toEqual([]);
  });
});

/** True when the node's move is the opponent's (the user plays `color`). */
const isOpponent = (color: Color, path: string[]) => (path.length % 2 === 1 ? 'w' : 'b') !== color;

describe('repertoire before-move texts give no move away', () => {
  for (const color of ['w', 'b'] as const) {
    it(`has a short plan on every ${color} opponent-move node`, () => {
      let count = 0;
      walk(trees[color], [], (node, path) => {
        if (!isOpponent(color, path)) return;
        count++;
        expect(node.plan?.trim().length ?? 0, path.join(' ')).toBeGreaterThan(0);
        expect(node.plan!.length, path.join(' ')).toBeLessThanOrEqual(220);
      });
      expect(count).toBeGreaterThan(10);
    });

    it(`names no move in any ${color} plan or opponent idea`, () => {
      const bad: string[] = [];
      walk(trees[color], [], (node, path) => {
        if (!isOpponent(color, path)) return;
        for (const leak of moveLeaks(node.plan ?? '')) bad.push(`${path.join(' ')} plan: ${leak}`);
        for (const leak of moveLeaks(node.idea, [node.san])) bad.push(`${path.join(' ')} idea: ${leak}`);
      });
      expect(bad).toEqual([]);
    });

    it(`names no move but its own in any ${color} user-move idea (shown before the next decision)`, () => {
      const bad: string[] = [];
      walk(trees[color], [], (node, path) => {
        if (isOpponent(color, path)) return;
        for (const leak of moveLeaks(node.idea, [node.san])) bad.push(`${path.join(' ')} idea: ${leak}`);
      });
      expect(bad).toEqual([]);
    });
  }

  it('has a move-free plan for move 1 as White', () => {
    expect(rootPlan('w').trim().length).toBeGreaterThan(0);
    expect(rootPlan('w').length).toBeLessThanOrEqual(220);
    expect(moveLeaks(rootPlan('w'))).toEqual([]);
  });

  it("uses the opponent's first move plan for Black", () => {
    expect(rootPlan('b')).toBe(data.black[0].plan);
    expect(rootPlan('b').trim().length).toBeGreaterThan(0);
    expect(rootPlan('b').length).toBeLessThanOrEqual(220);
    expect(moveLeaks(rootPlan('b'))).toEqual([]);
  });
});

describe('repertoire ideas pass the claim checks Claude is held to', () => {
  it('every "<piece> on <square>" and "free"/"hanging" claim is true in its position', () => {
    const bad: string[] = [];
    for (const color of ['w', 'b'] as Color[]) {
      walk(trees[color], [], (node, path) => {
        const c = new Chess();
        for (const san of path.slice(0, -1)) c.move(san);
        const fen = c.fen();
        c.move(node.san);
        if (!validateClaims({ whatHappened: node.idea }, { fen, fenAfter: c.fen(), hanging: [] })) bad.push(`${path.join(' ')}: ${node.idea}`);
        // A plan is read in the position after the opponent's move.
        if (node.plan && !validateClaims({ whatHappened: node.plan }, { fen: c.fen(), hanging: [] })) bad.push(`${path.join(' ')} plan: ${node.plan}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('warns not to block the c-pawn with the last knight (Nc3 would stop c3), without naming a move', () => {
    const hit = lookup('w', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7', 'O-O']);
    expect(hit?.node.idea).toContain('without blocking your c-pawn');
  });

  it('after the exchange dxc6 says what the move does, not a queen fork to look for next', () => {
    const hit = lookup('b', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6']);
    expect(hit?.node.idea).toBe('Your queen and your bishop on c8 now have open lines.');
  });

  it('after 3...d6 says the f8 bishop can only go to e7', () => {
    expect(lookup('w', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'd6'])?.node.idea)
      .toContain('hems in the bishop on f8, which can now only go to e7');
    const c = new Chess();
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'd6', 'a3']) c.move(san);
    expect(c.moves({ square: 'f8' })).toEqual(['Be7']);
  });
});

describe('the active selection', () => {
  let remove = () => {};
  afterEach(() => { activateSelection(DEFAULT_SELECTION); remove(); });

  it('activateSelection switches lookups', () => {
    remove = addTestOpening();
    expect(activeSelection()).toEqual(DEFAULT_SELECTION);
    activateSelection({ ...DEFAULT_SELECTION, white: 'test-white' });
    expect(activeSelection()).toEqual({ ...DEFAULT_SELECTION, white: 'test-white' });
    expect(bookReplies('w', []).map((n) => n.san)).toEqual(['d4']);
    expect(lookup('w', ['d4'])?.lineName).toBe('Test Opening');
    expect(lookup('w', ['e4'])).toBeNull();
    expect(rootPlan('w')).toBe('Take some of the center.');
    // Black is untouched.
    expect(bookReplies('b', []).map((n) => n.san)).toEqual(['e4', 'd4']);
    activateSelection(DEFAULT_SELECTION);
    expect(bookReplies('w', []).map((n) => n.san)).toEqual(['e4']);
  });

  it('activating the London switches White lookups', () => {
    const blackBefore = [['e4'], ['e4', 'e5', 'Nf3', 'Nc6'], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']]
      .map((h) => ({ lookup: lookup('b', h), bookReplies: bookReplies('b', h) }));
    activateSelection({ ...DEFAULT_SELECTION, white: 'london' });
    expect(bookReplies('w', []).map((n) => n.san)).toEqual(['d4']);
    expect(lookup('w', ['d4', 'd5', 'Bf4'])?.lineName).toBe('London System');
    expect(lookup('w', ['d4', 'Nf6', 'Bf4'])?.lineName).toBe('London System');
    expect(lookup('w', ['e4'])).toBeNull();
    expect(rootPlan('w')).toBe('Claim the center with a pawn, then build the same calm setup every game.');
    // Black lookups against 1.e4 are unchanged by that switch.
    const blackAfter = [['e4'], ['e4', 'e5', 'Nf3', 'Nc6'], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']]
      .map((h) => ({ lookup: lookup('b', h), bookReplies: bookReplies('b', h) }));
    expect(blackAfter).toEqual(blackBefore);
  });

  it('activating the Caro-Kann and the Slav switches Black lookups', () => {
    activateSelection({ ...DEFAULT_SELECTION, black_e4: 'caro-kann', black_d4: 'slav' });
    expect(bookReplies('b', []).map((n) => n.san)).toEqual(['e4', 'd4']);
    expect(bookReplies('b', ['e4']).map((n) => n.san)).toEqual(['c6']);
    expect(bookReplies('b', ['d4', 'd5', 'c4']).map((n) => n.san)).toEqual(['c6']);
    expect(lookup('b', ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'])?.lineName).toBe('Caro-Kann Defense: Advance Variation');
    expect(lookup('b', ['d4', 'd5', 'c4', 'c6'])?.lineName).toBe('Slav Defense');
    expect(rootPlan('b')).toBe("Prepare a safe way to challenge White's pawn on e4.");
    // White is untouched.
    expect(bookReplies('w', []).map((n) => n.san)).toEqual(['e4']);
  });

  it('activating the default twice is idempotent', () => {
    activateSelection(DEFAULT_SELECTION);
    activateSelection(DEFAULT_SELECTION);
    expect(activeSelection()).toEqual(DEFAULT_SELECTION);
    expect(lookup('w', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])?.lineName).toBe('Italian Game');
  });

  it('an unknown id falls back to the default for its slot', () => {
    activateSelection({ ...DEFAULT_SELECTION, black_d4: 'nope' });
    expect(activeSelection()).toEqual(DEFAULT_SELECTION);
  });
});

describe('teachLookup', () => {
  const fenAfter = (sans: string[]) => {
    const c = new Chess();
    for (const s of sans) c.move(s);
    return c.fen();
  };

  it('teachLookup finds a transposed position', () => {
    // The same position is the qgd tree's 1.d4 d5 2.c4 e6 3.Nf3 Nf6 (first in tree order) and 1.d4 d5 2.Nf3 Nf6 3.c4 e6.
    const history = ['Nf3', 'd5', 'd4', 'Nf6', 'c4', 'e6'];
    expect(lookup('b', history)).toBeNull();
    const r = teachLookup('b', history, fenAfter(history))!;
    expect(r.transposed).toBe(true);
    expect(r.hit.lineName).toBe("Queen's Gambit Declined");
    expect(r.path).toEqual(['d4', 'd5', 'c4', 'e6', 'Nf3', 'Nf6']);
    expect(lookup('b', r.path)?.node).toBe(r.hit.node);
    expect(fenAfter(r.path).split(' ').slice(0, 4)).toEqual(fenAfter(history).split(' ').slice(0, 4));
  });

  it('a direct move order is not a transposition', () => {
    const history = ['d4', 'd5', 'Nf3', 'Nf6', 'c4', 'e6'];
    const r = teachLookup('b', history, fenAfter(history))!;
    expect(r.transposed).toBe(false);
    expect(r.path).toEqual(history);
    expect(r.hit).toEqual(lookup('b', history));
  });

  it('an unknown position gives null', () => {
    // 2.Qh5 was the example here until the e5 tree gained the early queen attacks.
    const history = ['e4', 'e5', 'Ke2'];
    expect(teachLookup('b', history, fenAfter(history))).toBeNull();
    expect(teachLookup('w', [], fenAfter([]))).toBeNull();
  });

  it('follows the active selection', () => {
    const remove = addTestOpening();
    try {
      activateSelection({ ...DEFAULT_SELECTION, white: 'test-white' });
      expect(teachLookup('w', ['d4'], fenAfter(['d4']))?.hit.lineName).toBe('Test Opening');
      expect(teachLookup('w', ['e4'], fenAfter(['e4']))).toBeNull();
    } finally {
      activateSelection(DEFAULT_SELECTION);
      remove();
    }
    expect(teachLookup('w', ['e4'], fenAfter(['e4']))?.hit.lineName).toBe("King's Pawn Opening");
  });
});
