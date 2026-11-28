import type { Opening, Selection, Slot } from './types';
import italian from './data/italian.json';
import e5 from './data/e5.json';
import qgd from './data/qgd.json';
import london from './data/london.json';
import caroKann from './data/caro-kann.json';
import slav from './data/slav.json';

/**
 * TypeScript types a JSON file's chapter `prompts` as a union in which each chapter lacks some keys
 * (typed `undefined`), which a direct `as Opening` rejects; the opening data tests check the shape.
 */
const asOpening = (data: unknown): Opening => data as Opening;

/** Every bundled opening; the default for each slot comes first. */
export const OPENINGS: Opening[] = [italian, e5, qgd, london, caroKann, slav].map(asOpening);

const SLOTS: Slot[] = ['white', 'black_e4', 'black_d4'];

export const DEFAULT_SELECTION: Selection = { white: 'italian', black_e4: 'e5', black_d4: 'qgd' };

export function openingById(id: string): Opening | undefined {
  return OPENINGS.find((o) => o.id === id);
}

export function openingsBySlot(slot: Slot): Opening[] {
  return OPENINGS.filter((o) => o.slot === slot);
}

/** Unknown ids, ids in the wrong slot, and missing slots fall back to the default for that slot. Never throws. */
export function normalizeSelection(s: Partial<Selection> | undefined): Selection {
  const out = { ...DEFAULT_SELECTION };
  if (!s || typeof s !== 'object') return out;
  for (const slot of SLOTS) {
    const id = s[slot];
    if (typeof id === 'string' && openingById(id)?.slot === slot) out[slot] = id;
  }
  return out;
}
