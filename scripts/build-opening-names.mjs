// Builds src/openings/names.json from the Lichess chess-openings data (CC0).
// Run: node scripts/build-opening-names.mjs   (needs network; the output is committed,
// this script is not part of the build.)
// Output: { [positionKey]: [name, moves] } where moves is the line's SAN moves joined by
// spaces (the loader splits it). The key is a 64-bit hash of the first four FEN fields (the
// full FEN text would make the file over 400 KB); the hash below must match
// positionKey() in src/openings/names.ts, and the script fails on any collision. Lines longer than 16 half-moves are skipped; when two lines
// reach the same position the shorter one wins, then the first seen.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const BASE = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master/';
const MAX_HALF_MOVES = 16;

// cyrb64: two 32-bit hashes of the text, written as 14 base-36 characters.
function hash64(text) {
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
const key = (fen) => hash64(fen.split(' ').slice(0, 4).join(' '));

const table = {};
const texts = {};
let seen = 0;
for (const file of ['a', 'b', 'c', 'd', 'e']) {
  const res = await fetch(`${BASE}${file}.tsv`);
  if (!res.ok) throw new Error(`${file}.tsv: HTTP ${res.status}`);
  const rows = (await res.text()).split('\n').slice(1).filter((r) => r.trim());
  for (const row of rows) {
    const [, name, pgn] = row.split('\t');
    const chess = new Chess();
    chess.loadPgn(pgn);
    const moves = chess.history();
    if (moves.length === 0 || moves.length > MAX_HALF_MOVES) continue;
    seen++;
    const fields = chess.fen().split(' ').slice(0, 4).join(' ');
    const k = key(chess.fen());
    if (texts[k] !== undefined && texts[k] !== fields) throw new Error(`hash collision on ${k}`);
    texts[k] = fields;
    const prev = table[k];
    if (prev && prev[1].split(' ').length <= moves.length) continue;
    table[k] = [name, moves.join(' ')];
  }
}

const out = fileURLToPath(new URL('../src/openings/names.json', import.meta.url));
writeFileSync(out, JSON.stringify(table) + '\n');
console.log(`${seen} lines kept, ${Object.keys(table).length} positions written to ${out}`);
