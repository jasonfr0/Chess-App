import { findJargon } from '../coach/jargon';
import type { NamedPosition } from '../openings/names';

/** The text before the first ':' , trimmed. */
export function family(name: string): string {
  const i = name.indexOf(':');
  return (i < 0 ? name : name.slice(0, i)).trim();
}

/** The name to show: the full name if it passes findJargon, else its family if that passes, else null. */
export function displayName(name: string): string | null {
  if (findJargon(name).length === 0) return name;
  const fam = family(name);
  return fam !== name && findJargon(fam).length === 0 ? fam : null;
}

/**
 * A short note about the opening a move reached, or null when there is nothing new to say.
 * `familiesBefore`: the families the game was already in (the repertoire's and the table's names for
 * the latest named position). `backToRepertoire`: the move gets back into the tree by a different move
 * order; `name` is the user's own line name there, or null when the path names none of the user's moves.
 */
export function openingNote(input: {
  familiesBefore: readonly string[];
  repertoireName: string | null;
  table: NamedPosition | null;
  gameMoves: string[];
  backToRepertoire: { name: string | null } | null;
}): string | null {
  const { familiesBefore, repertoireName, table, gameMoves, backToRepertoire } = input;
  if (backToRepertoire) {
    const own = backToRepertoire.name ? displayName(backToRepertoire.name) : null;
    return `This gets back to your ${own ?? 'openings'} by a different move order.`;
  }
  const rawName = repertoireName ?? table?.name;
  const shown = rawName ? displayName(rawName) : null;
  if (shown === null) return null;
  if (!familiesBefore.includes(family(shown))) {
    const sameOrder = table !== null && table.moves.length === gameMoves.length && table.moves.every((m, i) => m === gameMoves[i]);
    if (table && !sameOrder) return `This reaches the ${shown} by a different move order.`;
    return `This is the ${shown}.`;
  }
  if (repertoireName) return `This is the ${shown}.`;
  return null;
}
