#!/usr/bin/env node
/**
 * Screenshots of every screen in the light and dark themes, for reviewing the look by eye and as a
 * visual record. It builds nothing: run it against a running preview.
 *
 *   npm run build && npx vite preview --port 4173
 *   node scripts/screenshots.mjs [baseUrl] [outDir] [scene,scene,...]
 *
 * baseUrl defaults to http://localhost:4173/Chess-App/ and outDir to screenshots/ (git-ignored).
 * Files are named {light,dark}-{scene}.png, at 360×740 and device scale 2. The theme is picked with
 * the browser's colour scheme (the app's default theme is "Match my phone"). Pages are captured whole;
 * the fixed bottom bar is drawn where it sits at the end of the page. The update bar is forced through a
 * small local proxy that serves a changed service worker, as a new release would.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { Chess } from 'chess.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = new URL(process.argv[2] ?? 'http://localhost:4173/Chess-App/');
const OUT = resolve(process.argv[3] ?? join(ROOT, 'screenshots'));
const ONLY = process.argv[4]?.split(',');
const italian = JSON.parse(readFileSync(join(ROOT, 'src/openings/data/italian.json'), 'utf8'));

// White to move; Ba6?? (f1-a6) drops the bishop: the coach calls it a blunder (as in e2e/smoke.spec.ts).
const HANGING = 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3';
// Black to move after 1.e4 e5 2.Nf3: Qf6?! brings the queen out early; the coach calls it a mistake, not a blunder.
const MISTAKE = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
// White to move: the black queen on d4 is en prise. A capture, so a teaching game past its first games guides.
const QUEEN = 'rnb1kbnr/pppp1ppp/8/4p3/3qP3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3';
// White to move: Qxf7 is mate.
const MATE = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
const PROMO = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';

const url = (query = '') => new URL(`?seed=7${query}`, BASE).href;
const board = (page) => page.locator('.board:visible').first();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Waits until the piece on `sq` has finished sliding in (a ?fen= start animates from the initial position). */
async function settled(page, sq) {
  for (let i = 0; i < 60; i++) {
    const a = await board(page).locator(`[data-square="${sq}"]`).boundingBox();
    const b = await board(page).locator(`[data-square="${sq}"] [data-piece]`).first().boundingBox().catch(() => null);
    if (a && b && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2) return;
    await sleep(80);
  }
}
async function tap(page, from, to) {
  await settled(page, from);
  await board(page).locator(`[data-square="${from}"]`).click();
  await board(page).locator(`[data-square="${to}"]`).click();
}
async function san(page, move) {
  const m = new Chess(await board(page).getAttribute('data-fen')).move(move);
  await tap(page, m.from, m.to);
}
const nav = (page, name) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true }).click();
const white = (page) => page.getByRole('button', { name: 'White', exact: true });
async function home(page, query) {
  await page.goto(url(query));
  await white(page).waitFor();
}
async function play(page, query = '', type = 'Play') {
  await home(page, query);
  if (type !== 'Play') await page.getByRole('radio', { name: type }).click();
  await white(page).click();
  if (query.includes('fen=')) await sleep(800); // the pieces slide from the initial position
}
const userTurn = (page) => page.getByRole('status').filter({ hasText: 'Your move.' }).waitFor({ timeout: 30_000 });

// ---- Seeding: a backup imported through Settings (the app reloads itself afterwards) ----

const THEMES = ['hanging_piece', 'ignored_threat', 'allowed_fork', 'missed_fork', 'missed_pin', 'missed_mate',
  'allowed_mate', 'early_queen', 'undeveloped', 'king_safety', 'bad_trade', 'endgame_technique', 'other'];
const SETTINGS = { model: 'claude-sonnet-5-5', levelOverride: {}, clockMinutes: null, opponentRating: 600, attackLines: false };

function profile(extra = {}) {
  const themes = Object.fromEntries(THEMES.map((t) => [t, { count: 0, lastSeen: 0, examples: [] }]));
  return {
    themes, moves: { opening: [], middlegame: [], endgame: [] },
    levels: { opening: 'full', middlegame: 'full', endgame: 'light' }, version: 2, ...extra,
  };
}
const backup = (b) => ({ app: 'chess-coach', version: 1, exportedAt: 1, games: [], currentGameId: null, settings: SETTINGS, ...b });

async function seed(page, data) {
  await home(page);
  await nav(page, 'Settings');
  const reloaded = page.waitForEvent('load');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup(data))),
  });
  await reloaded;
}

const guideTopic = { mode: 'guide', shown: 0, need: 5, recent: [] };
const GUIDE = profile({
  teaching: { gamesFinished: 5, topics: Object.fromEntries(['safety', 'captures', 'checks', 'development', 'endgame'].map((t) => [t, guideTopic])) },
});
const example = (ply, fen) => ({ gameId: 'g1', ply, fen });
const PATTERNS = profile({
  themes: {
    ...profile().themes,
    hanging_piece: {
      count: 3, lastSeen: 3, examples: [example(4, HANGING), example(10, HANGING), example(16, HANGING)],
      teachCount: 1, teachExamples: [example(6, HANGING)],
    },
    allowed_fork: { count: 1, lastSeen: 2, examples: [example(8, MISTAKE)] },
    early_queen: { count: 0, lastSeen: 1, examples: [], teachCount: 2, teachExamples: [example(2, QUEEN), example(4, QUEEN)] },
  },
});
// A game to resume as Black after 1.e4 e5 2.Bc4 d6 3.Bxf7+: the king in check, the last move and check on light squares.
const CHECK_GAME = {
  games: [{
    id: 'check', startedAt: 1, userColor: 'b', moves: ['e2e4', 'e7e5', 'f1c4', 'd7d6', 'c4f7'], verdicts: [], result: null,
  }],
  currentGameId: 'check',
};

// ---- The lesson ----

async function openLesson(page, name = 'Italian Game') {
  await home(page);
  await nav(page, 'Openings');
  await page.getByRole('listitem', { name }).getByRole('button', { name: 'Lesson', exact: true }).click();
  await page.locator('#intro-title').waitFor();
}
async function skipIntro(page) {
  while (await page.locator('#intro-title').isVisible()) await page.getByRole('button', { name: 'Next', exact: true }).click();
}
/** Plays chapter `c`'s moves; stops as its last move is played (the chapter end and its burst follow). */
async function playChapter(page, c) {
  const path = italian.chapters[c].path;
  for (;;) {
    await page.locator('.coach-text p.prompt').waitFor({ timeout: 10_000 });
    const fen = await board(page).getAttribute('data-fen');
    const [, turn, , , , full] = fen.split(' ');
    const ply = (Number(full) - 1) * 2 + (turn === 'b' ? 1 : 0);
    await san(page, path[ply]);
    if (ply >= path.length - 1) return;
    await page.getByText(`✓ ${path[ply]}.`).waitFor();
    await sleep(800);
  }
}

// ---- The update bar: a small proxy serves the preview, then a changed service worker, as a new release would ----

async function updatingProxy() {
  let changed = false;
  const server = createServer(async (req, res) => {
    try {
      const upstream = await fetch(new URL(req.url, BASE.origin), { headers: { accept: req.headers.accept ?? '*/*' } });
      let body = Buffer.from(await upstream.arrayBuffer());
      if (changed && req.url.endsWith('/sw.js')) body = Buffer.concat([body, Buffer.from('\n// a new release\n')]);
      const headers = Object.fromEntries([...upstream.headers].filter(([k]) => !['content-encoding', 'content-length', 'transfer-encoding'].includes(k)));
      res.writeHead(upstream.status, headers).end(body);
    } catch (e) {
      res.writeHead(502).end(String(e));
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    base: `http://localhost:${server.address().port}${BASE.pathname}`,
    release: () => { changed = true; },
    close: () => new Promise((r) => server.close(r)),
  };
}

async function showUpdateBar(page) {
  const proxy = await updatingProxy();
  page.once('close', () => { proxy.close(); });
  await page.goto(`${proxy.base}?seed=7`);
  await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 20_000 }).catch(() => {});
  await page.reload();
  await white(page).waitFor();
  proxy.release();
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
  await page.getByText('A new version is ready.').waitFor({ timeout: 20_000 });
}

/** Each scene leaves the page as it should be captured; `viewport: true` captures the screen rather than the whole page. */
const SCENES = {
  'new-game': async (page) => { await home(page); },
  'reset-notice': async (page) => {
    // A profile from before the level reset: the one-off note above the game.
    await seed(page, { profile: { ...profile(), version: 1 } });
    await page.getByRole('note').waitFor();
  },
  play: async (page) => {
    await play(page);
    await userTurn(page);
    await tap(page, 'e2', 'e4');
    await page.locator('.coach .what').waitFor({ timeout: 30_000 });
    await userTurn(page);
  },
  teach: async (page) => {
    await play(page, '', 'Play to learn');
    await page.locator('.teach-panel').getByRole('heading', { name: 'Good options' }).waitFor({ timeout: 30_000 });
  },
  guide: async (page) => {
    await seed(page, { profile: GUIDE });
    await play(page, `&fen=${encodeURIComponent(QUEEN)}`, 'Play to learn');
    await page.getByRole('button', { name: 'Show me options' }).waitFor({ timeout: 30_000 });
  },
  practice: async (page) => {
    await home(page);
    await nav(page, 'Openings');
    await page.getByRole('listitem', { name: 'Italian Game' }).getByRole('button', { name: 'Practice game' }).click();
    await page.locator('.teach-panel').getByRole('heading', { name: 'Good options' }).waitFor({ timeout: 30_000 });
  },
  blunder: async (page) => {
    await play(page, `&fen=${encodeURIComponent(HANGING)}`);
    await tap(page, 'f1', 'a6');
    await page.getByRole('alertdialog').waitFor({ timeout: 30_000 });
  },
  mistake: async (page) => {
    await home(page, `&fen=${encodeURIComponent(MISTAKE)}`);
    await page.getByRole('button', { name: 'Black', exact: true }).click();
    await userTurn(page);
    await tap(page, 'd8', 'f6');
    await page.getByRole('alertdialog').waitFor({ timeout: 30_000 });
    const heading = await page.getByRole('alertdialog').getByRole('heading').first().innerText();
    if (!heading.includes('Mistake')) throw new Error(`the card says "${heading}", not a mistake`);
  },
  hints: async (page) => {
    await SCENES.blunder(page);
    await page.getByRole('button', { name: 'Take it back' }).click();
    await page.getByRole('button', { name: 'Hint 1' }).click();
    await page.getByRole('button', { name: 'Hint 2' }).click();
  },
  watch: async (page) => {
    await SCENES.blunder(page);
    await page.getByRole('button', { name: '▶ Watch what happens' }).click();
    await page.getByRole('button', { name: 'Next move in line' }).click();
  },
  history: async (page) => {
    await SCENES.play(page);
    await page.getByRole('button', { name: 'Previous move' }).click();
    await page.getByRole('region', { name: 'History view' }).waitFor();
  },
  check: async (page) => {
    await seed(page, CHECK_GAME);
    await page.getByRole('button', { name: 'Resign' }).waitFor();
    await userTurn(page);
    // The nudge rings a square.
    await page.getByRole('button', { name: 'Need a nudge?' }).click({ timeout: 20_000 });
  },
  clock: async (page) => {
    await seed(page, { settings: { ...SETTINGS, clockMinutes: 10 } });
    await SCENES.play(page);
  },
  error: async (page, context) => {
    // The app has no way into its error screen, so the start screen's heading is made to throw while drawing.
    await context.route(/\/assets\/index-[^/]*\.js$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/(["`])New game: play as\1/, '(()=>{throw Error("Cannot read properties of undefined (reading \'fen\')")})()');
      await route.fulfill({ response, body });
    });
    await page.goto(url());
    await page.getByRole('alert').waitFor();
    return { viewport: true };
  },
  promotion: async (page) => {
    await play(page, `&fen=${encodeURIComponent(PROMO)}`);
    await userTurn(page);
    await tap(page, 'a7', 'a8');
    await page.getByRole('dialog', { name: 'Promote pawn to' }).waitFor();
    return { viewport: true };
  },
  recap: async (page) => {
    await SCENES.play(page);
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Resign' }).click();
    await page.getByRole('region', { name: 'Game over' }).waitFor();
  },
  'eval-bar': async (page) => {
    await seed(page, { settings: { ...SETTINGS, evalBar: true } });
    await SCENES.play(page);
    await page.locator('.eval-bar[role="img"]:not(.empty)').waitFor();
  },
  'eval-bar-mate': async (page) => {
    await seed(page, { settings: { ...SETTINGS, evalBar: true } });
    await play(page, `&fen=${encodeURIComponent(MATE)}`);
    await page.getByRole('img', { name: /force checkmate/ }).waitFor({ timeout: 30_000 });
  },
  'eval-bar-black': async (page) => {
    await seed(page, { settings: { ...SETTINGS, evalBar: true } });
    await home(page, `&fen=${encodeURIComponent(QUEEN)}`);
    await page.getByRole('button', { name: 'Black', exact: true }).click();
    await page.locator('.eval-bar[role="img"]:not(.empty)').waitFor({ timeout: 30_000 });
  },
  'eval-bar-empty': async (page, context) => {
    await seed(page, { settings: { ...SETTINGS, evalBar: true } });
    // No engine: the bar has no value to show.
    await context.route(/stockfish/, (route) => route.abort());
    await play(page);
    await page.getByRole('img', { name: 'No evaluation yet' }).waitFor();
  },
  openings: async (page) => { await home(page); await nav(page, 'Openings'); },
  'lesson-intro': async (page) => { await openLesson(page); },
  'lesson-wrong': async (page) => {
    await openLesson(page);
    await skipIntro(page);
    await page.locator('.coach-text p.prompt').waitFor();
    await tap(page, 'a2', 'a3');
    await page.locator('.feedback').waitFor();
  },
  'lesson-right': async (page) => {
    await openLesson(page);
    await skipIntro(page);
    await page.locator('.coach-text p.prompt').waitFor();
    await san(page, italian.chapters[0].path[0]);
    await page.getByRole('heading', { name: 'Now' }).waitFor({ timeout: 5000 });
  },
  'lesson-chapter-end': async (page) => {
    await openLesson(page);
    await skipIntro(page);
    await playChapter(page, 0);
    await page.locator('.celebration').waitFor({ timeout: 10_000 });
    await page.evaluate(() => document.querySelector('.lesson-end')?.scrollIntoView({ block: 'center' }));
    await sleep(300); // mid-burst
    return { viewport: true, settle: 0 };
  },
  'lesson-done': async (page) => {
    await openLesson(page);
    await skipIntro(page);
    for (let c = 0; c < italian.chapters.length; c++) {
      await playChapter(page, c);
      await page.locator('.lesson-end .actions button.primary').waitFor({ timeout: 10_000 });
      await page.locator('.lesson-end .actions button.primary').click(); // Next chapter, and at the end Next
    }
    await page.getByRole('button', { name: 'Play it' }).waitFor();
    await sleep(1600); // after the burst
  },
  'patterns-empty': async (page) => { await home(page); await nav(page, 'Patterns'); },
  patterns: async (page) => {
    await seed(page, { profile: PATTERNS });
    await white(page).waitFor();
    await nav(page, 'Patterns');
  },
  settings: async (page) => { await home(page); await nav(page, 'Settings'); },
  'settings-update-bar': async (page) => {
    await showUpdateBar(page);
    await nav(page, 'Settings');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    return { viewport: true };
  },
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failed = [];
for (const scheme of ['light', 'dark']) {
  for (const [name, scene] of Object.entries(SCENES)) {
    if (ONLY && !ONLY.includes(name)) continue;
    const context = await browser.newContext({
      viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, colorScheme: scheme,
      // Only the update bar needs the service worker; elsewhere it would serve the engine around page.route.
      serviceWorkers: name === 'settings-update-bar' ? 'allow' : 'block',
    });
    const page = await context.newPage();
    const file = join(OUT, `${scheme}-${name}.png`);
    try {
      const { viewport = false, settle = 500 } = (await scene(page, context)) ?? {};
      await sleep(settle);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      if (!viewport) {
        // As tall as the page, so the fixed bottom bar is drawn where it sits at the end of scrolling.
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        await page.setViewportSize({ width: 360, height: Math.max(740, height) });
        await sleep(300);
      }
      await page.screenshot({ path: file });
      console.log(`${scheme}-${name}.png${scrollWidth > 360 ? `  WIDER THAN THE SCREEN: ${scrollWidth}px` : ''}`);
    } catch (e) {
      failed.push(`${scheme}-${name}`);
      console.log(`${scheme}-${name}: FAILED: ${String(e.message).split('\n')[0]}`);
      await page.screenshot({ path: join(OUT, `${scheme}-${name}-failed.png`), fullPage: true }).catch(() => {});
    }
    await context.close();
  }
}
await browser.close();
console.log(failed.length ? `Failed: ${failed.join(', ')}` : `All screenshots in ${OUT}`);
process.exitCode = failed.length ? 1 : 0;
