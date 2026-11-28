// Bundled opening names (Lichess chess-openings data, CC0), keyed by position so a name is
// found whatever move order reached it. Built by scripts/build-opening-names.mjs.

export interface NamedPosition { name: string; moves: string[] }
export type NameTable = Record<string, NamedPosition>;

/** cyrb64: two 32-bit hashes of the text, written as 14 base-36 characters. Same as the build script. */
function hash64(text: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 >>> 0).toString(36).padStart(7, '0') + (h2 >>> 0).toString(36).padStart(7, '0');
}

/**
 * Pieces, side to move, castling rights and en-passant square of a FEN (its first four fields),
 * as a short hash. Move counters never matter.
 */
export function positionKey(fen: string): string {
  return hash64(fen.split(' ').slice(0, 4).join(' '));
}

let cached: Promise<NameTable> | null = null;

/** The name table, loaded on first use as its own chunk and then kept. */
export function loadNames(): Promise<NameTable> {
  cached ??= import('./names.json').then((mod) => {
    const raw = mod.default as unknown as Record<string, [string, string]>;
    const table: NameTable = {};
    for (const [key, [name, moves]] of Object.entries(raw)) table[key] = { name, moves: moves.split(' ') };
    return table;
  }).catch((err: unknown) => {
    cached = null; // let a later call retry
    throw err;
  });
  return cached;
}

/** The table's entry for the position, or null (no table yet, or an unnamed position). */
export function nameAt(table: NameTable | null, fen: string): NamedPosition | null {
  if (!table) return null;
  return table[positionKey(fen)] ?? null;
}
