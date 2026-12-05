import { test, expect, type Page } from '@playwright/test';
import { Chess } from 'chess.js';
import italian from '../src/openings/data/italian.json' with { type: 'json' };

const TEACH_LABEL = "Teaching game · doesn't count toward your level";

// The board on screen: the Play tab's board stays mounted (hidden) while another tab is open.
const board = (page: Page) => page.locator('.board:visible');
const boardFen = (page: Page) => board(page).getAttribute('data-fen');

/** True once the piece on `square` has finished animating into it. */
async function settled(page: Page, square: string): Promise<boolean> {
  const sq = await board(page).locator(`[data-square="${square}"]`).boundingBox();
  const piece = await board(page).locator(`[data-square="${square}"] [data-piece]`).first().boundingBox();
  return !!sq && !!piece && Math.abs(sq.x - piece.x) < 2 && Math.abs(sq.y - piece.y) < 2;
}

async function tapMove(page: Page, from: string, to: string) {
  await expect.poll(() => settled(page, from)).toBe(true);
  await board(page).locator(`[data-square="${from}"]`).click();
  await board(page).locator(`[data-square="${to}"]`).click();
}

/** Plays a SAN move on the visible board, converting it to squares with the board's own position. */
async function playSan(page: Page, san: string) {
  const fen = (await boardFen(page))!;
  const move = new Chess(fen).move(san);
  await tapMove(page, move.from, move.to);
}

const openOpenings = (page: Page) => page.getByRole('button', { name: 'Openings', exact: true }).click();
const italianRow = (page: Page) => page.getByRole('listitem', { name: 'Italian Game' });
const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

async function openItalianLesson(page: Page) {
  await openOpenings(page);
  await italianRow(page).getByRole('button', { name: 'Lesson', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Italian Game · Lesson 1 of 4/ })).toBeVisible();
}

test('runs a lesson chapter and plays it', async ({ page }) => {
  await page.goto('./?seed=7');
  await openItalianLesson(page);

  // Step through the intro cards.
  const next = page.getByRole('button', { name: 'Next', exact: true });
  while (await page.locator('#intro-title').isVisible()) await next.click();
  await expect(page.getByRole('region', { name: 'Coach' })).toBeVisible();

  // Chapter 1's moves come from the opening's data; White's are played, Black's are shown.
  const path: string[] = italian.chapters[0].path;
  const white = path.filter((_, i) => i % 2 === 0);
  expect(white.length).toBeGreaterThan(1);

  // A deliberately wrong first move is refused and the board stays as it was.
  const start = (await boardFen(page))!;
  await tapMove(page, 'a2', 'a3');
  await expect(page.getByText(/^Not that one\./)).toBeVisible();
  expect(await boardFen(page)).toBe(start);

  // Moves only: no Next between them.
  for (const san of white) {
    await playSan(page, san);
    await expect(page.getByText(`✓ ${san}.`)).toBeVisible();
    await expect(next).toHaveCount(0);
    if (san !== white[white.length - 1]) {
      // Black's reply plays by itself after a 600 ms pause, with the next question under the last move.
      await expect(page.getByText(/^They play /)).toBeVisible();
      await expect(page.locator('.coach-text p.prompt')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText(`✓ ${san}.`)).toBeVisible();
      await expect(next).toHaveCount(0);
    }
  }
  await expect(page.getByRole('button', { name: 'Next chapter' })).toBeVisible({ timeout: 10_000 });
  await expect(next).toHaveCount(0);

  await page.reload();
  await openOpenings(page);
  await expect(italianRow(page).getByText('1 of 4 chapters')).toBeVisible();
});

test('a practice game stays in the opening', async ({ page }) => {
  await page.goto('./?seed=7');
  await openOpenings(page);
  await italianRow(page).getByRole('button', { name: 'Practice game' }).click();
  // A practice game: the opening as a chip, the teaching line beneath.
  await expect(page.locator('.game-mode .chip')).toHaveText('Italian Game');
  await expect(page.getByText(TEACH_LABEL)).toBeVisible();

  const coach = page.locator('.teach-panel');
  let sawName = false;
  let fenAfterBlack = '';
  for (let turn = 0; turn < 3; turn++) {
    await expect(coach.getByRole('heading', { name: 'Good options' })).toBeVisible({ timeout: 20_000 });
    const first = coach.locator('ol.options li').first();
    await expect(first).toBeVisible();
    const san = (await first.locator('strong').innerText()).trim();
    const fen = (await boardFen(page))!;
    await playSan(page, san);
    // Wait for the opponent's reply: White to move again on a new position.
    await expect.poll(async () => {
      const f = (await boardFen(page)) ?? '';
      return f !== fen && f.split(' ')[1] === 'w' ? f : '';
    }, { timeout: 30_000 }).not.toBe('');
    fenAfterBlack = (await boardFen(page))!;
    if (turn === 0) {
      // The opponent was steered into 1...e5.
      expect(new Chess(fenAfterBlack).get('e5')).toMatchObject({ type: 'p', color: 'b' });
    }
    if (turn === 1) {
      // ...and then into the taught 2...Nc6.
      expect(new Chess(fenAfterBlack).get('c6')).toMatchObject({ type: 'n', color: 'b' });
    }
    await expect(coach.getByRole('heading', { name: 'Good options' })).toBeVisible({ timeout: 20_000 });
    await expect(coach.locator('ol.options li').first()).toBeVisible();
    if (!sawName) {
      // Opening names come from a lazily loaded table: wait for them to appear.
      sawName = await expect
        .poll(() => coach.locator('ol.options').innerText(), { timeout: 5_000 })
        .toContain('This is the Italian Game.')
        .then(() => true, () => false);
    }
  }
  expect(sawName).toBe(true);
});

test('switching repertoire changes the next game', async ({ page }) => {
  await page.goto('./?seed=7');
  await openOpenings(page);
  const london = page.getByRole('listitem', { name: 'London System' });
  await london.getByRole('button', { name: 'Use in my games' }).click();
  await page.getByRole('group', { name: 'Confirm' }).getByRole('button', { name: 'Yes' }).click();
  await expect(london.getByText('✓ In your games')).toBeVisible();

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('radio', { name: 'Play to learn' }).click();
  await page.getByRole('button', { name: 'White', exact: true }).click();
  const coach = page.locator('.teach-panel');
  await expect(coach.getByRole('heading', { name: 'Good options' })).toBeVisible({ timeout: 20_000 });
  const moves = await coach.locator('ol.options li strong').allInnerTexts();
  expect(moves.map((m) => m.trim())).toContain('d4');
  expect(moves.map((m) => m.trim())).not.toContain('e4');
});

test('fits a 360px screen on the Openings page and a lesson step', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./?seed=7');
  await openOpenings(page);
  await expect(italianRow(page)).toBeVisible();
  await noHorizontalScroll(page);

  await italianRow(page).getByRole('button', { name: 'Lesson', exact: true }).click();
  await expect(page.locator('#intro-title')).toBeVisible();
  await noHorizontalScroll(page);
  while (await page.locator('#intro-title').isVisible()) await page.getByRole('button', { name: 'Next', exact: true }).click();
  const first = italian.chapters[0].path[0];
  await playSan(page, first);
  await expect(page.getByText(`✓ ${first}.`)).toBeVisible();
  await noHorizontalScroll(page);
});
