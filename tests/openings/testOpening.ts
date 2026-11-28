import { OPENINGS } from '../../src/openings/registry';
import type { Opening } from '../../src/openings/types';

/** A second White opening, for tests only: 1.d4 with one reply. */
export const TEST_WHITE: Opening = {
  id: 'test-white', name: 'Test Opening', slot: 'white', rootPlan: 'Take some of the center.',
  tree: [{
    san: 'd4', name: 'Test Opening', idea: 'Your d-pawn takes some of the center.', main: true,
    children: [{ san: 'd5', idea: 'Black takes some of the center too.', plan: 'Add a second pawn to the center.', children: [] }],
  }],
  intro: [], chapters: [],
};

/** Adds `opening` to the registry until the returned function is called. */
export function addTestOpening(opening: Opening = TEST_WHITE): () => void {
  OPENINGS.push(opening);
  return () => {
    const i = OPENINGS.indexOf(opening);
    if (i >= 0) OPENINGS.splice(i, 1);
  };
}
