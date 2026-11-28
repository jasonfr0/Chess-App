import { Chess } from 'chess.js';
import type { Color } from '../types';
import { chapterSteps } from '../teach/lesson';
import { positionKey } from './names';
import { DEFAULT_SELECTION, normalizeSelection, openingById } from './registry';
import type { Opening, RepertoireNode, Selection, Slot } from './types';

export type { RepertoireNode } from './types';
/** `lineName`: the deepest name on the path, whoever's move carried it. */
export interface BookHit { node: RepertoireNode; lineName: string; inBook: true }

/** The selection the lookups below read; set per game (useGame) and on load (App). */
let active: Selection = { ...DEFAULT_SELECTION };
let roots: Record<Color, RepertoireNode[]> = rootsFor(active);
/** Every tree position by positionKey, built on first use for the active selection. */
let positions: Record<Color, Map<string, Indexed>> | null = null;

interface Indexed { node: RepertoireNode; path: string[]; lineName: string; ownLineName: string }

/** True when the move at `ply` (0 = White's first move) was played by `color`. */
const playedBy = (color: Color, ply: number) => (ply % 2 === 0) === (color === 'w');

/** Only called with a normalised selection, so every id is known. */
function opening(s: Selection, slot: Slot): Opening {
  return openingById(s[slot])!;
}

/** White: the white opening's tree. Black: the 1.e4 tree followed by the 1.d4 tree. */
function rootsFor(s: Selection): Record<Color, RepertoireNode[]> {
  return { w: opening(s, 'white').tree, b: [...opening(s, 'black_e4').tree, ...opening(s, 'black_d4').tree] };
}

/** Makes `s` (normalised) the repertoire that lookup, bookReplies and rootPlan read. */
export function activateSelection(s: Selection): void {
  active = normalizeSelection(s);
  roots = rootsFor(active);
  positions = null;
}

export function activeSelection(): Selection {
  return { ...active };
}

/**
 * The opening plan before the user's first move: the root plan for White, and for Black the plan
 * after the opponent's first book move.
 */
export function rootPlan(color: Color): string {
  return color === 'w' ? opening(active, 'white').rootPlan : (roots.b[0].plan ?? '');
}

/** Follows sanHistory down the tree; returns the visited nodes, or null if a move leaves the book. */
function walk(userColor: Color, sanHistory: string[]): RepertoireNode[] | null {
  const path: RepertoireNode[] = [];
  let level = roots[userColor];
  for (const san of sanHistory) {
    const next = level.find((n) => n.san === san);
    if (!next) return null;
    path.push(next);
    level = next.children;
  }
  return path;
}

/** The book node for the last move played, named after the deepest named line on the way there. */
export function lookup(userColor: Color, sanHistory: string[]): BookHit | null {
  const path = walk(userColor, sanHistory);
  const node = path?.at(-1);
  if (!path || !node) return null;
  const lineName = path.reduce((name, n) => n.name ?? name, '');
  return { node, lineName, inBook: true };
}

/** Book moves available after sanHistory (empty when out of book). */
export function bookReplies(userColor: Color, sanHistory: string[]): RepertoireNode[] {
  const path = walk(userColor, sanHistory);
  if (!path) return [];
  return path.at(-1)?.children ?? roots[userColor];
}

/** Main children first, the rest in data order. */
const mainFirst = (nodes: RepertoireNode[]) => [...nodes.filter((n) => n.main), ...nodes.filter((n) => !n.main)];

/** The position after each tree node; a position on several paths keeps the first in tree order (depth first, main line first). */
function indexTree(userColor: Color, nodes: RepertoireNode[]): Map<string, Indexed> {
  const out = new Map<string, Indexed>();
  const chess = new Chess();
  const visit = (level: RepertoireNode[], path: string[], lineName: string, ownLineName: string) => {
    for (const node of mainFirst(level)) {
      chess.move(node.san);
      const here = [...path, node.san];
      const name = node.name ?? lineName;
      const own = (playedBy(userColor, path.length) && node.name) || ownLineName;
      const key = positionKey(chess.fen());
      if (!out.has(key)) out.set(key, { node, path: here, lineName: name, ownLineName: own });
      visit(node.children, here, name, own);
      chess.undo();
    }
  };
  visit(nodes, [], '', '');
  return out;
}

/** The deepest name on a move played by `userColor` along `path` ('' when none). */
function ownName(userColor: Color, path: RepertoireNode[]): string {
  return path.reduce((name, n, ply) => (playedBy(userColor, ply) && n.name) || name, '');
}

/**
 * Teaching games: the book hit by move order, else by position (the first tree path to `fen` in tree
 * order, main line first). `path` is the tree's own SAN path to the node; `transposed` is true when
 * the hit was found by position only. `ownLineName` is the deepest name on a move of the user's own
 * side along that path ('' when none): the user's opening, never the opponent's line.
 */
export function teachLookup(
  userColor: Color, sanHistory: string[], fen: string,
): { hit: BookHit; path: string[]; transposed: boolean; ownLineName: string } | null {
  const direct = lookup(userColor, sanHistory);
  if (direct) {
    return { hit: direct, path: [...sanHistory], transposed: false, ownLineName: ownName(userColor, walk(userColor, sanHistory) ?? []) };
  }
  positions ??= { w: indexTree('w', roots.w), b: indexTree('b', roots.b) };
  const found = positions[userColor].get(positionKey(fen));
  if (!found) return null;
  return { hit: { node: found.node, lineName: found.lineName, inBook: true }, path: [...found.path], transposed: true, ownLineName: found.ownLineName };
}

/** Per opening: the opponent moves its chapters teach, by the positionKey of the position before them. */
const chapterIndex = new WeakMap<Opening, Map<string, { san: string; main: boolean }[]>>();

function indexChapters(opening: Opening): Map<string, { san: string; main: boolean }[]> {
  const out = new Map<string, { san: string; main: boolean }[]>();
  opening.chapters.forEach((chapter, c) => {
    // The tree nodes along the path, for their main flags (step i plays path[i]).
    let level = opening.tree;
    chapterSteps(opening, c).forEach((step, i) => {
      const node = level.find((n) => n.san === chapter.path[i])!;
      level = node.children;
      if (step.by !== 'opponent') return;
      const key = positionKey(step.fenBefore);
      const replies = out.get(key) ?? [];
      const known = replies.find((r) => r.san === step.san);
      if (known) known.main ||= node.main === true;
      else replies.push({ san: step.san, main: node.main === true });
      out.set(key, replies);
    });
  });
  return out;
}

/** Opponent moves (SAN) taught by any chapter of `opening` from this position, matched by position; main-line moves flagged. */
export function chapterReplies(opening: Opening, fen: string): { san: string; main: boolean }[] {
  let index = chapterIndex.get(opening);
  if (!index) { index = indexChapters(opening); chapterIndex.set(opening, index); }
  return (index.get(positionKey(fen)) ?? []).map((r) => ({ ...r }));
}
