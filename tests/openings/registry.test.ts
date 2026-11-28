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
import { chapterSteps } from '../../src/teach/lesson';
import type { Color } from '../../src/types';
// Results of lookup/bookReplies taken from the single-file repertoire before it was split.
import before from './fixtures/repertoire-before.json';

const HISTORIES: string[][] = [
  [], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], ['e4', 'c5'], ['d4', 'd5', 'c4'], ['d4', 'd5', 'Bf4'],
];

/**
 * Moves added to the default trees since the split (paths from the start), by the side whose tree
 * they are in. Each path is the first node of an added line; taking it out takes out the whole line
 * below it. The old results are compared with these taken out, so every older node and text is still
 * compared exactly.
 * White: a move so a lesson chapter can end on the user's move (Italian).
 * Black: the early queen attacks in the Open Game (1.e4 e5 2.Qh5, the reply to 2.Bc4, 2.Qf3).
 */
const ADDED_SINCE_SPLIT: Record<Color, string[][]> = {
  w: [['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Be7', 'd4']],
  b: [['e4', 'e5', 'Qh5'], ['e4', 'e5', 'Bc4', 'Nf6'], ['e4', 'e5', 'Qf3']],
};

/** A copy of `got` without the ADDED_SINCE_SPLIT nodes of `color`; each must be in the tree. */
function withoutAdded(color: Color, history: string[], got: { lookup: unknown; bookReplies: RepertoireNode[] }): unknown {
  const added = ADDED_SINCE_SPLIT[color];
  for (const path of added) expect(bookReplies(color, path.slice(0, -1)).map((n) => n.san), path.join(' ')).toContain(path.at(-1));
  const isAdded = (path: string[]) => added.some((a) => a.join(' ') === path.join(' '));
  const prune = (nodes: RepertoireNode[], path: string[]): RepertoireNode[] => nodes
    .filter((n) => !isAdded([...path, n.san]))
    .map((n) => ({ ...n, children: prune(n.children, [...path, n.san]) }));
  const hit = got.lookup as { node: RepertoireNode } | null;
  return {
    lookup: hit && { ...hit, node: prune([hit.node], history.slice(0, -1))[0] },
    bookReplies: prune(got.bookReplies, history),
  };
}

describe('registry', () => {
  it('the default selection reproduces the old repertoire', () => {
    expect(activeSelection()).toEqual(DEFAULT_SELECTION);
    const results = before.results as Record<string, unknown>;
    for (const history of HISTORIES) {
      for (const color of ['w', 'b'] as Color[]) {
        const key = `${color}:${history.join(' ')}`;
        const got = { lookup: lookup(color, history), bookReplies: bookReplies(color, history) };
        expect(withoutAdded(color, history, got), key).toEqual(results[key]);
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

const SQUARE = /^[a-h][1-8]$/;

/**
 * Chapters allowed fewer than four user moves, with their count. The Italian Game's first chapter
 * stops at the opening's name, after three moves, and every other Italian chapter goes on from it.
 */
const FEW_USER_MOVES: Record<string, number> = { 'italian:first-moves': 3 };
const sentences = (t: string) => t.split(/[.!?](?:\s|$)/).filter((x) => x.trim()).length;
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

describe('lessons', () => {
  it('the Italian Game has its four chapters and three intro cards', () => {
    const o = openingById('italian')!;
    expect(o.chapters.map((c) => [c.id, c.title])).toEqual([
      ['first-moves', 'The first moves'], ['giuoco-piano', 'Against …Bc5'], ['two-knights', 'Against …Nf6'], ['hungarian', 'Against …Be7'],
    ]);
    expect(o.chapters[0].path).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    expect(o.intro.length).toBe(3);
    expect(o.intro[1].fen && o.intro[1].arrows?.length && o.intro[1].rings?.length).toBeTruthy();
  });

  for (const o of OPENINGS) {
    it(`${o.id}: has 3 intro cards and 3 to 5 chapters, with unique chapter ids`, () => {
      expect(o.intro.length).toBe(3);
      expect(o.chapters.length).toBeGreaterThanOrEqual(3);
      expect(o.chapters.length).toBeLessThanOrEqual(5);
      expect(new Set(o.chapters.map((c) => c.id)).size).toBe(o.chapters.length);
    });

    it(`${o.id}: every chapter has 4 to 8 user moves`, () => {
      for (const ch of o.chapters) {
        const user = ch.path.filter((_san, i) => isUserMove(o, ch.path.slice(0, i + 1))).length;
        const key = `${o.id}:${ch.id}`;
        if (FEW_USER_MOVES[key] !== undefined) expect(user, key).toBe(FEW_USER_MOVES[key]);
        else {
          expect(user, key).toBeGreaterThanOrEqual(4);
          expect(user, key).toBeLessThanOrEqual(8);
        }
      }
    });

    it(`${o.id}: every chapter passes through the opening's named line`, () => {
      for (const ch of o.chapters) {
        if (o.id === 'e5') {
          expect(ch.path.slice(0, 4), ch.id).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
          continue;
        }
        let level = o.tree;
        let named = false;
        for (const san of ch.path) {
          const node = level.find((n) => n.san === san);
          if (!node) break;
          if (node.name === o.name) named = true;
          level = node.children;
        }
        expect(named, ch.id).toBe(true);
      }
    });

    it(`${o.id}: every chapter path exists in its tree and ends on a user move`, () => {
      for (const ch of o.chapters) {
        let level = o.tree;
        for (const san of ch.path) {
          const node = level.find((n) => n.san === san);
          expect(node, `${ch.id}: ${san}`).toBeDefined();
          level = node!.children;
        }
        expect(isUserMove(o, ch.path), ch.id).toBe(true);
        for (const key of Object.keys(ch.prompts ?? {})) expect(isUserMove(o, ch.path.slice(0, Number(key) + 1)), `${ch.id} prompt ${key}`).toBe(true);
      }
    });

    it(`${o.id}: every user step has an idea and a prompt that names no move`, () => {
      const bad: string[] = [];
      o.chapters.forEach((ch, i) => {
        for (const [j, step] of chapterSteps(o, i).entries()) {
          if (step.by !== 'user') continue;
          const label = `${ch.id} ${j} ${step.san}`;
          if (!step.idea.trim()) bad.push(`${label}: no idea`);
          if (step.prompt === null || !step.prompt.trim()) { bad.push(`${label}: no prompt`); continue; }
          for (const leak of moveLeaks(step.prompt)) bad.push(`${label} prompt: ${leak}`);
          if (!validateClaims({ whatHappened: step.prompt }, { fen: step.fenBefore, hanging: [] })) bad.push(`${label} prompt: false claim`);
        }
      });
      expect(bad).toEqual([]);
    });

    it(`${o.id}: intro cards are short, with valid positions and squares`, () => {
      expect(o.intro.length).toBeGreaterThanOrEqual(2);
      expect(o.intro.length).toBeLessThanOrEqual(4);
      for (const card of o.intro) {
        expect(card.title.trim().length, card.title).toBeGreaterThan(0);
        expect(words(card.text), card.title).toBeLessThanOrEqual(40);
        if (card.fen !== undefined) {
          expect(() => new Chess(card.fen), card.title).not.toThrow();
          expect(validateClaims({ whatHappened: card.text }, { fen: card.fen, hanging: [] }), card.title).toBe(true);
        }
        for (const a of card.arrows ?? []) expect([a.from, a.to].every((sq) => SQUARE.test(sq)), card.title).toBe(true);
        for (const sq of card.rings ?? []) expect(sq, card.title).toMatch(SQUARE);
      }
    });

    it(`${o.id}: chapter summaries are at most two sentences and true at the chapter's end`, () => {
      for (const ch of o.chapters) {
        expect(ch.title.trim().length, ch.id).toBeGreaterThan(0);
        expect(sentences(ch.summary), ch.id).toBeGreaterThan(0);
        expect(sentences(ch.summary), ch.id).toBeLessThanOrEqual(2);
        const c = new Chess();
        for (const san of ch.path) c.move(san);
        expect(validateClaims({ whatHappened: ch.summary }, { fen: c.fen(), hanging: [] }), ch.id).toBe(true);
      }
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
