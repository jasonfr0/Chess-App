import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { DEFAULT_SELECTION, OPENINGS, normalizeSelection, openingById, openingsBySlot } from '../../src/openings/registry';
import { activeSelection, bookReplies, lookup, rootPlan } from '../../src/openings/repertoire';
import type { Opening, RepertoireNode } from '../../src/openings/types';
import { findJargon } from '../../src/coach/jargon';
import { moveLeaks } from '../../src/coach/leaks';
import { validateClaims } from '../../src/coach/claude';
import { loadNames, nameAt } from '../../src/openings/names';
import { family } from '../../src/teach/naming';
import type { Color } from '../../src/types';
// Results of lookup/bookReplies taken from the single-file repertoire before it was split.
import before from './fixtures/repertoire-before.json';

const HISTORIES: string[][] = [
  [], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], ['e4', 'c5'], ['d4', 'd5', 'c4'], ['d4', 'd5', 'Bf4'],
];

describe('registry', () => {
  it('the default selection reproduces the old repertoire', () => {
    expect(activeSelection()).toEqual(DEFAULT_SELECTION);
    const results = before.results as Record<string, unknown>;
    for (const history of HISTORIES) {
      for (const color of ['w', 'b'] as Color[]) {
        const key = `${color}:${history.join(' ')}`;
        expect({ lookup: lookup(color, history), bookReplies: bookReplies(color, history) }, key).toEqual(results[key]);
      }
    }
    expect(rootPlan('w')).toBe('Claim the center with a pawn, so your pieces have room to come out.');
    expect(rootPlan('b')).toBe('Claim your share of the center with a pawn.');
    expect(before.rootPlan).toEqual({ w: rootPlan('w'), b: rootPlan('b') });
  });

  it('the default selection is the three current openings', () => {
    expect(DEFAULT_SELECTION).toEqual({ white: 'italian', black_e4: 'e5', black_d4: 'qgd' });
    for (const [slot, id] of Object.entries(DEFAULT_SELECTION)) expect(openingById(id)?.slot).toBe(slot);
  });

  it('finds openings by id and slot', () => {
    expect(openingById('italian')?.name).toBe('Italian Game');
    expect(openingById('nope')).toBeUndefined();
    expect(openingsBySlot('white').map((o) => o.id)).toContain('italian');
    expect(openingsBySlot('black_e4').map((o) => o.id)).toContain('e5');
    expect(openingsBySlot('black_d4').map((o) => o.id)).toContain('qgd');
    for (const o of openingsBySlot('black_d4')) expect(o.slot).toBe('black_d4');
  });

  it('openingsBySlot returns two openings per slot, default first', () => {
    expect(openingsBySlot('white').map((o) => o.id)).toEqual(['italian', 'london']);
    expect(openingsBySlot('black_e4').map((o) => o.id)).toEqual(['e5', 'caro-kann']);
    expect(openingsBySlot('black_d4').map((o) => o.id)).toEqual(['qgd', 'slav']);
    expect(openingById('london')?.name).toBe('London System');
    expect(openingById('caro-kann')?.name).toBe('Caro-Kann Defense');
    expect(openingById('slav')?.name).toBe('Slav Defense');
    for (const id of ['london', 'caro-kann', 'slav']) {
      expect(openingById(id)?.intro).toEqual([]);
      expect(openingById(id)?.chapters).toEqual([]);
    }
  });

  it('normalizeSelection falls back to the default for each missing, unknown or wrong-slot id', () => {
    expect(normalizeSelection(undefined)).toEqual(DEFAULT_SELECTION);
    expect(normalizeSelection({})).toEqual(DEFAULT_SELECTION);
    expect(normalizeSelection({ white: 'nope' })).toEqual(DEFAULT_SELECTION);
    expect(normalizeSelection({ white: 'e5' })).toEqual(DEFAULT_SELECTION);
    expect(normalizeSelection({ black_e4: 'qgd', black_d4: 'e5' })).toEqual(DEFAULT_SELECTION);
    expect(normalizeSelection({ white: 'italian', black_e4: 'e5', black_d4: 'qgd' })).toEqual(DEFAULT_SELECTION);
    // Whatever a backup holds, it never throws.
    expect(normalizeSelection({ white: 3, black_e4: null } as never)).toEqual(DEFAULT_SELECTION);
    expect(normalizeSelection(null as never)).toEqual(DEFAULT_SELECTION);
  });
});

function walk(nodes: RepertoireNode[], path: string[], visit: (node: RepertoireNode, path: string[]) => void): void {
  for (const node of nodes) {
    const here = [...path, node.san];
    visit(node, here);
    walk(node.children, here, visit);
  }
}

function texts(o: Opening): string[] {
  const out = [o.name, o.rootPlan];
  walk(o.tree, [], (n) => out.push(n.idea, ...(n.name ? [n.name] : []), ...(n.plan ? [n.plan] : [])));
  for (const card of o.intro) out.push(card.title, card.text);
  for (const ch of o.chapters) out.push(ch.title, ch.summary, ...Object.values(ch.prompts ?? {}));
  return out;
}

describe('opening data', () => {
  it('has unique ids', () => {
    const ids = OPENINGS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const o of OPENINGS) {
    it(`${o.id}: every tree move is legal from its parent`, () => {
      let count = 0;
      walk(o.tree, [], (_node, path) => {
        const chess = new Chess();
        for (const san of path) expect(() => chess.move(san), path.join(' ')).not.toThrow();
        expect(chess.history().at(-1)).toBe(path.at(-1));
        count++;
      });
      expect(count).toBeGreaterThan(0);
    });

    it(`${o.id}: its roots fit its slot`, () => {
      const roots = o.tree.map((n) => n.san);
      if (o.slot === 'white') {
        for (const san of roots) expect(() => new Chess().move(san), san).not.toThrow();
      } else {
        expect(roots).toEqual([o.slot === 'black_e4' ? 'e4' : 'd4']);
        expect(o.rootPlan).toBe(o.tree[0].plan);
      }
    });

    it(`${o.id}: every text passes the jargon check`, () => {
      const bad = texts(o).filter((t) => findJargon(t).length > 0);
      expect(bad).toEqual([]);
    });

    it(`${o.id}: every idea is short, at most two sentences`, () => {
      walk(o.tree, [], (node, path) => {
        expect(node.idea.trim().length, path.join(' ')).toBeGreaterThan(0);
        expect(node.idea.length, path.join(' ')).toBeLessThanOrEqual(300);
        expect(node.idea.split(/[.!?](?:\s|$)/).filter((s) => s.trim()).length, path.join(' ')).toBeLessThanOrEqual(2);
      });
    });

    it(`${o.id}: main marks exactly one of the user's moves at each choice, and no opponent move`, () => {
      const userParity = o.slot === 'white' ? 1 : 0;
      const check = (siblings: RepertoireNode[], ply: number, where: string) => {
        expect(siblings.filter((n) => n.main).length, where).toBe(ply % 2 === userParity ? 1 : 0);
      };
      check(o.tree, 1, 'roots');
      walk(o.tree, [], (node, path) => {
        if (node.children.length) check(node.children, path.length + 1, path.join(' '));
      });
    });

    it(`${o.id}: every opponent move before a user move has a plan, and no plan names a move`, () => {
      const bad: string[] = [];
      walk(o.tree, [], (node, path) => {
        const label = path.join(' ');
        if (isUserMove(o, path)) {
          if (node.plan !== undefined) bad.push(`${label}: plan on a user move`);
          for (const leak of moveLeaks(node.idea, [node.san])) bad.push(`${label} idea: ${leak}`);
          return;
        }
        if (node.children.length && !node.plan?.trim()) bad.push(`${label}: no plan`);
        if (node.plan && node.plan.length > 220) bad.push(`${label}: plan too long`);
        for (const leak of moveLeaks(node.plan ?? '')) bad.push(`${label} plan: ${leak}`);
        for (const leak of moveLeaks(node.idea, [node.san])) bad.push(`${label} idea: ${leak}`);
      });
      expect(moveLeaks(o.rootPlan)).toEqual([]);
      expect(bad).toEqual([]);
    });

    it(`${o.id}: every "<piece> on <square>" claim is true in its position`, () => {
      const bad: string[] = [];
      walk(o.tree, [], (node, path) => {
        const c = new Chess();
        for (const san of path.slice(0, -1)) c.move(san);
        const fen = c.fen();
        c.move(node.san);
        if (!validateClaims({ whatHappened: node.idea }, { fen, fenAfter: c.fen(), hanging: [] })) bad.push(`${path.join(' ')}: ${node.idea}`);
        if (node.plan && !validateClaims({ whatHappened: node.plan }, { fen: c.fen(), hanging: [] })) bad.push(`${path.join(' ')} plan: ${node.plan}`);
      });
      expect(bad).toEqual([]);
    });
  }
});

/** True when the last move of `path` is played by the side the opening is for. */
function isUserMove(o: Opening, path: string[]): boolean {
  return (path.length % 2 === 1) === (o.slot === 'white');
}

/**
 * Named nodes whose family differs from the name table's at that position, with the reason.
 * The table files every London position under "Queen's Pawn Game: (Accelerated) London System" or
 * "Indian Defense: Accelerated London System"; the trees show the opening's own name, as the
 * default qgd tree already does for 2.Bf4.
 */
const NAME_EXCEPTIONS: Record<string, string> = {
  'london: d4 d5 Bf4': "Queen's Pawn Game: Accelerated London System",
  'london: d4 Nf6 Bf4': 'Indian Defense: Accelerated London System',
  'slav: d4 d5 Bf4': "Queen's Pawn Game: Accelerated London System",
};

describe('opening names', () => {
  // The three default openings keep their names unchanged, so Play mode behaves as before; the
  // check covers the openings added with the name table.
  for (const id of ['london', 'caro-kann', 'slav']) {
    it(`${id}: every named node agrees with the name table`, async () => {
      const table = await loadNames();
      const o = openingById(id)!;
      const bad: string[] = [];
      const exceptionsSeen: string[] = [];
      const visit = (nodes: RepertoireNode[], path: string[], tableName: string) => {
        for (const node of nodes) {
          const here = [...path, node.san];
          const c = new Chess();
          for (const san of here) c.move(san);
          // A position the table does not name inherits the last table name on the way there.
          const named = nameAt(table, c.fen())?.name ?? tableName;
          if (node.name) {
            const key = `${id}: ${here.join(' ')}`;
            if (NAME_EXCEPTIONS[key] !== undefined) {
              exceptionsSeen.push(key);
              expect(named, key).toBe(NAME_EXCEPTIONS[key]);
            } else if (family(node.name) !== family(named)) bad.push(`${key}: ${node.name} vs ${named}`);
          }
          visit(node.children, here, named);
        }
      };
      visit(o.tree, [], '');
      expect(bad).toEqual([]);
      expect(exceptionsSeen.sort()).toEqual(Object.keys(NAME_EXCEPTIONS).filter((k) => k.startsWith(`${id}:`)).sort());
    });
  }
});
