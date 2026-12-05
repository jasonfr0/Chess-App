import type { SavedGame } from '../storage/db';
import { mostlyHelped } from './attackLines';

export const SUGGEST_EVAL_OFF =
  "You've been judging positions well — try turning the evaluation bar off so your moves count toward your progress.";

/** The attack-lines rule with the evaluation bar's counts: 3 recent finished Play games, each ≥80% of ≥10 moves with the bar, no threat blunders. */
export function suggestEvalOff(lastGames: SavedGame[]): boolean {
  return mostlyHelped(lastGames, (g) => g.evalBarMoves ?? 0);
}
