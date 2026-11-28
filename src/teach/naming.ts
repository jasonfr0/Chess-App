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

/** A short note about the opening a move reached, or null when there is nothing new to say. */
export function openingNote(input: {
  familyBefore: string | null;
  repertoireName: string | null;
  table: NamedPosition | null;
  gameMoves: string[];
  backToRepertoire: string | null;
}): string | null {
  const { familyBefore, repertoireName, table, gameMoves, backToRepertoire } = input;
  const rawName = repertoireName ?? table?.name;
  const shown = rawName ? displayName(rawName) : null;
  if (shown === null) return null;
  if (backToRepertoire) return `This gets back to your ${backToRepertoire} by a different move order.`;
  if (family(shown) !== familyBefore) {
    const sameOrder = table !== null && table.moves.length === gameMoves.length && table.moves.every((m, i) => m === gameMoves[i]);
    if (table && !sameOrder) return `This reaches the ${shown} by a different move order.`;
    return `This is the ${shown}.`;
  }
  if (repertoireName) return `This is the ${shown}.`;
  return null;
}
