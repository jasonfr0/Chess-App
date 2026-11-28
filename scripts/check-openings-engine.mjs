// Engine check of taught opening moves.
// Usage: node scripts/check-openings-engine.mjs [file ...]
// Defaults to every JSON under src/openings/data/ plus src/openings/repertoire.json while it exists.
// For every move made by the opening's own side, analyses the position before it (depth 14, multipv 3)
// with the bundled Stockfish and prints the best move and the centipawn loss of the taught move.
// Exit code 1 if any loss is 150 or more (a best line that mates for the user only counts as a failure
// when the taught move is not also winning by 800 or more).
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEPTH = 14;
const MULTIPV = 3;
const FAIL_LOSS = 150;
const WINNING = 800;
const MATE_CP = 100000;

/** Files to check: arguments, else the data folder and the legacy repertoire file. */
function defaultFiles() {
  const files = [];
  const dir = join(root, 'src', 'openings', 'data');
  if (existsSync(dir)) {
    for (const f of readdirSync(dir).sort()) if (f.endsWith('.json')) files.push(join(dir, f));
  }
  const legacy = join(root, 'src', 'openings', 'repertoire.json');
  if (existsSync(legacy)) files.push(legacy);
  return files;
}

/**
 * Normalises either file shape to a list of { label, userColor, roots }.
 * Legacy: { white, black }. Opening: { id, slot: 'white' | 'black_e4' | 'black_d4', tree }.
 */
function trees(file) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (Array.isArray(data.tree)) {
    return [{ label: data.id ?? data.slot, userColor: data.slot === 'white' ? 'w' : 'b', roots: data.tree }];
  }
  const out = [];
  if (data.white) out.push({ label: 'white', userColor: 'w', roots: data.white });
  if (data.black) out.push({ label: 'black', userColor: 'b', roots: data.black });
  return out;
}

/** Walks a tree, calling visit(path, node, fenBefore) for every move by the user's side. */
function* userMoves(userColor, nodes, game = new Chess(), path = []) {
  for (const node of nodes) {
    const fenBefore = game.fen();
    const mover = game.turn();
    const move = game.move(node.san);
    const here = [...path, node.san];
    if (mover === userColor) yield { path: here, node, fenBefore, uci: move.from + move.to + (move.promotion ?? '') };
    yield* userMoves(userColor, node.children ?? [], game, here);
    game.undo();
  }
}

function pathLabel(path) {
  return path.map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}.${san}` : san)).join(' ');
}

// ---- engine ----
const engine = require('stockfish')('lite-single', onLine);
let waiter = null;
function onLine(line) {
  if (typeof line !== 'string') return;
  waiter?.(line);
}
function send(cmd) { engine.processCommand(cmd); }

/** Runs one search; resolves with the final info line per multipv index. */
function search(fen, multipv) {
  return new Promise((resolve) => {
    const lines = new Map();
    waiter = (line) => {
      if (line.startsWith('info') && / depth (\d+)/.test(line)) {
        const pv = line.match(/ multipv (\d+)/);
        const sc = line.match(/ score (cp|mate) (-?\d+)/);
        const moves = line.match(/ pv (.+)$/);
        if (sc && moves) {
          const n = Number(sc[2]);
          lines.set(pv ? Number(pv[1]) : 1, {
            score: sc[1] === 'cp' ? n : Math.sign(n) * (MATE_CP - Math.abs(n)),
            mate: sc[1] === 'mate' ? n : null,
            move: moves[1].split(' ')[0],
          });
        }
      } else if (line.startsWith('bestmove')) {
        waiter = null;
        resolve([...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v));
      }
    };
    send('ucinewgame');
    send(`setoption name MultiPV value ${multipv}`);
    send(`position fen ${fen}`);
    send(`go depth ${DEPTH}`);
  });
}

function afterMove(fen, san) {
  const g = new Chess(fen);
  g.move(san);
  return g.fen();
}

const cache = new Map();
async function check(m) {
  let top = cache.get(m.fenBefore);
  if (!top) { top = await search(m.fenBefore, MULTIPV); cache.set(m.fenBefore, top); }
  const best = top[0];
  const found = top.find((l) => l.move === m.uci);
  let taught;
  if (found) taught = found.score;
  else {
    const fenAfter = afterMove(m.fenBefore, m.node.san);
    const reply = await search(fenAfter, 1);
    taught = reply.length ? -reply[0].score : (new Chess(fenAfter).isCheckmate() ? MATE_CP : 0);
  }
  const loss = Math.max(0, best.score - taught);
  const mateForUser = best.mate !== null && best.mate > 0;
  const fail = loss >= FAIL_LOSS && !(mateForUser && taught >= WINNING);
  return { best, taught, loss, fail, mateForUser };
}

const args = process.argv.slice(2);
const files = args.length ? args : defaultFiles();
if (!files.length) { console.error('No opening files found.'); process.exit(2); }

send('uci');
let failures = 0;
let checked = 0;
for (const file of files) {
  for (const t of trees(file)) {
    console.log(`# ${relative(root, file)} (${t.label})`);
    for (const m of userMoves(t.userColor, t.roots)) {
      const r = await check(m);
      checked++;
      if (r.fail) failures++;
      const lossText = r.mateForUser && !r.fail && r.loss >= FAIL_LOSS ? 'ok (mate available, taught move still winning)' : String(r.loss);
      console.log(`${r.fail ? 'FAIL' : 'ok  '}  ${pathLabel(m.path)}  best=${r.best.move}  loss=${lossText}`);
    }
  }
}
console.log(`\nChecked ${checked} moves, ${failures} failing (loss >= ${FAIL_LOSS}).`);
engine.terminate?.();
process.exit(failures ? 1 : 0);
