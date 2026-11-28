import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { DEFAULT_SELECTION, OPENINGS, normalizeSelection, openingById, openingsBySlot } from '../../src/openings/registry';
import { activeSelection, bookReplies, lookup, rootPlan } from '../../src/openings/repertoire';
import type { Opening, RepertoireNode } from '../../src/openings/types';
import { findJargon } from '../../src/coach/jargon';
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
  }
});
