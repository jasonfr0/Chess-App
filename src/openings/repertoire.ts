import type { Color } from '../types';
import { DEFAULT_SELECTION, normalizeSelection, openingById } from './registry';
import type { Opening, RepertoireNode, Selection, Slot } from './types';

export type { RepertoireNode } from './types';
export interface BookHit { node: RepertoireNode; lineName: string; inBook: true }

/** The selection the lookups below read; set per game (useGame) and on load (App). */
let active: Selection = { ...DEFAULT_SELECTION };
let roots: Record<Color, RepertoireNode[]> = rootsFor(active);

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
