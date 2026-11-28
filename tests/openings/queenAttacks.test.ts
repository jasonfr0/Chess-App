import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { bookReplies, lookup } from '../../src/openings/repertoire';
import { openingById } from '../../src/openings/registry';
import type { RepertoireNode } from '../../src/openings/types';
import { moveLeaks } from '../../src/coach/leaks';
import { findJargon } from '../../src/coach/jargon';
import { positionFacts } from '../../src/coach/facts';

// The early queen attacks on f7 in the Open Game (1.e4 e5), as Black.

/** History so far, and the book reply the coach should know there. */
const BOOK: [string[], string][] = [
  [['e4', 'e5', 'Qh5'], 'Nc6'],
  [['e4', 'e5', 'Qh5', 'Nc6', 'Bc4'], 'g6'],
  [['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3'], 'Nf6'],
  [['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3', 'Nf6', 'Ne2'], 'Bg7'],
  [['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3', 'Nf6', 'g4'], 'Nd4'],
  [['e4', 'e5', 'Bc4'], 'Nf6'],
  [['e4', 'e5', 'Bc4', 'Nf6', 'Qf3'], 'Nc6'],
  [['e4', 'e5', 'Bc4', 'Nf6', 'Qf3', 'Nc6', 'Ne2'], 'Bc5'],
  [['e4', 'e5', 'Qf3'], 'Nf6'],
  [['e4', 'e5', 'Qf3', 'Nf6', 'Bc4'], 'Nc6'],
];

/** The first node of each added line, as in the registry test's ADDED_SINCE_SPLIT. */
const ADDED_ROOTS: string[][] = [['e4', 'e5', 'Qh5'], ['e4', 'e5', 'Bc4', 'Nf6'], ['e4', 'e5', 'Qf3']];

function nodeAt(path: string[]): RepertoireNode {
  let level = openingById('e5')!.tree;
  let node: RepertoireNode | undefined;
  for (const san of path) {
    node = level.find((n) => n.san === san);
    if (!node) throw new Error(`not in the tree: ${path.join(' ')}`);
    level = node.children;
  }
  return node!;
}

/** Every node in the added lines, with its path. */
function addedNodes(): { path: string[]; node: RepertoireNode }[] {
  const out: { path: string[]; node: RepertoireNode }[] = [];
  const visit = (node: RepertoireNode, path: string[]) => {
    out.push({ path, node });
    for (const c of node.children) visit(c, [...path, c.san]);
  };
  for (const root of ADDED_ROOTS) visit(nodeAt(root), root);
  return out;
}

/** The position after `moves`, with the side to move swapped (what White threatens if Black passes). */
function whiteToMoveAfter(moves: string[]): string {
  const c = new Chess();
  for (const san of moves) c.move(san);
  const parts = c.fen().split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  return parts.join(' ');
}

describe('early queen attacks in the Open Game', () => {
  for (const [history, reply] of BOOK) {
    it(`after ${history.join(' ')} the book reply is ${reply}`, () => {
      const hit = lookup('b', history);
      expect(hit, history.join(' ')).not.toBeNull();
      expect(hit!.node.children.map((n) => n.san)).toEqual([reply]);
      expect(hit!.node.children[0].main).toBe(true);
      expect(bookReplies('b', history).map((n) => n.san)).toEqual([reply]);
      expect(lookup('b', [...history, reply])?.node.san).toBe(reply);
    });
  }

  it('names the queen attacks after the name table', () => {
    expect(lookup('b', ['e4', 'e5', 'Qh5'])?.lineName).toBe('Wayward Queen Attack');
    expect(lookup('b', ['e4', 'e5', 'Qf3'])?.lineName).toBe('Napoleon Attack');
    expect(lookup('b', ['e4', 'e5', 'Bc4', 'Nf6'])?.lineName).toBe("Bishop's Opening");
  });

  it('every added node has an idea, every added opponent move with a reply has a plan, and no plan names a move', () => {
    const nodes = addedNodes();
    expect(nodes.length).toBe(19);
    for (const { path, node } of nodes) {
      const label = path.join(' ');
      expect(node.idea.trim(), label).not.toBe('');
      expect(findJargon(node.idea), label).toEqual([]);
      const byWhite = path.length % 2 === 1;
      if (byWhite && node.children.length) {
        expect(node.plan?.trim(), label).toBeTruthy();
        expect(moveLeaks(node.plan!), label).toEqual([]);
        expect(findJargon(node.plan!), label).toEqual([]);
      }
      if (!byWhite) expect(node.plan, label).toBeUndefined();
    }
  });

  it('after 1.e4 e5 2.Qh5 Nc6 3.Bc4 White threatens checkmate on f7, and the book reply stops it', () => {
    const line = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4'];
    const threat = new Chess(whiteToMoveAfter(line));
    const mate = threat.move('Qxf7');
    expect(mate.san).toBe('Qxf7#');
    expect(threat.isCheckmate()).toBe(true);
    expect(positionFacts(threat.fen()).inCheck).toBe(true);
    // The text says so.
    expect(nodeAt(line).idea).toMatch(/threatens checkmate on f7/);

    // After 3...g6 the queen cannot reach f7 and is attacked by the pawn on g6.
    const after = new Chess(whiteToMoveAfter([...line, 'g6']));
    expect(after.moves()).not.toContain('Qxf7#');
    expect(after.moves()).not.toContain('Qxf7+');
    const c = new Chess();
    for (const san of [...line, 'g6']) c.move(san);
    expect(positionFacts(c.fen()).attackedBy('g7g6').map((p) => `${p.piece}${p.square}`)).toEqual(['qh5']);
  });

  it('after 4.Qf3 White threatens checkmate on f7 again, and 4...Nf6 stops it', () => {
    const line = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3'];
    const threat = new Chess(whiteToMoveAfter(line));
    threat.move('Qxf7');
    expect(threat.isCheckmate()).toBe(true);
    expect(nodeAt(line).idea).toMatch(/threatens checkmate on f7/);
    const after = new Chess(whiteToMoveAfter([...line, 'Nf6']));
    expect(after.moves().filter((m) => m.startsWith('Qxf7'))).toEqual([]);
  });

  it('only the lines that threaten mate say so', () => {
    const says = addedNodes().filter(({ node }) => /checkmate/.test(node.idea)).map(({ path }) => path.join(' '));
    expect(says).toEqual(['e4 e5 Qh5 Nc6 Bc4', 'e4 e5 Qh5 Nc6 Bc4 g6 Qf3']);
    for (const { path, node } of addedNodes()) {
      if (path.length % 2 === 0) continue;
      const c = new Chess(whiteToMoveAfter(path));
      const mates = c.moves().filter((m) => m.endsWith('#'));
      expect(mates.length > 0, `${path.join(' ')}: ${node.idea}`).toBe(/checkmate/.test(node.idea));
    }
  });

  it('after 5.g4 taking the pawn allows mate on f7, and the book reply attacks the queen instead', () => {
    const line = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3', 'Nf6', 'g4'];
    const c = new Chess();
    for (const san of line) c.move(san);
    expect(c.moves()).toContain('Nxg4');
    c.move('Nxg4');
    expect(c.moves()).toContain('Qxf7#');
    c.move('Qxf7#');
    expect(c.isCheckmate()).toBe(true);

    const d = new Chess();
    for (const san of [...line, 'Nd4']) d.move(san);
    expect(positionFacts(d.fen()).attackedBy('c6d4').map((p) => `${p.piece}${p.square}`).sort()).toEqual(['pc2', 'qf3']);
    // The plan's goal (attack the queen with another piece, leave the pawn) is met by the book move only.
    const before = new Chess();
    for (const san of line) before.move(san);
    const attackQueen = before.moves().filter((m) => {
      before.move(m);
      const hits = before.attackers('f3', 'b').length > 0;
      before.undo();
      return hits;
    });
    expect(attackQueen).toEqual(['Nd4']);
    expect(nodeAt(line).plan).toMatch(/Leave the pawn alone/);
  });

  it('the advice after the queen is blocked first asks what White attacks', () => {
    for (const path of [
      ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3', 'Nf6'],
      ['e4', 'e5', 'Bc4', 'Nf6', 'Qf3', 'Nc6'],
      ['e4', 'e5', 'Qf3', 'Nf6', 'Bc4', 'Nc6'],
    ]) {
      const idea = nodeAt(path).idea;
      expect(idea, path.join(' ')).toContain("Next, check what White's queen and bishop attack, then get your dark-squared bishop out");
      expect(idea, path.join(' ')).not.toMatch(/Next, get your dark-squared bishop out/);
    }
    // White's queen on f3 also guards f2, so it is not called weak there.
    expect(nodeAt(['e4', 'e5', 'Bc4', 'Nf6', 'Qf3', 'Nc6', 'Ne2', 'Bc5']).idea).not.toMatch(/weak/);
  });
});
