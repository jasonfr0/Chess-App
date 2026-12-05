import { test, expect, type Page } from '@playwright/test';

const TABS = ['Play', 'Openings', 'Patterns', 'Settings'] as const;
// Every caption the evaluation bar shows for a value the engine reported: colour-named, never "you" or a bare number.
const EVALUATED = /^(Even|(White|Black) (is a little ahead|is ahead|is winning|can force checkmate in \d+))$/;

// White to move: Ba6?? (f1-a6) drops the bishop (as in smoke.spec.ts).
const HANGING_FEN = 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3';

/** True once the piece on `square` has finished sliding in (a ?fen= start animates from the initial position). */
async function settled(page: Page, square: string): Promise<boolean> {
  const sq = await page.locator(`.board [data-square="${square}"]`).boundingBox();
  const piece = await page.locator(`.board [data-square="${square}"] [data-piece]`).first().boundingBox();
  return !!sq && !!piece && Math.abs(sq.x - piece.x) < 2 && Math.abs(sq.y - piece.y) < 2;
}

const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true }).click();
const scrollWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

async function open(page: Page) {
  await page.goto('./?seed=7');
  await page.getByRole('button', { name: 'White', exact: true }).waitFor();
}

/** The screens a tab can show: the tab itself, plus a game or a lesson for Play and Openings. */
const SCREENS: { name: string; show: (page: Page) => Promise<void> }[] = [
  { name: 'new game', show: async (page) => { await tab(page, 'Play'); } },
  {
    name: 'a game', show: async (page) => {
      await tab(page, 'Play');
      await page.getByRole('button', { name: 'White', exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Your move.' })).toBeVisible();
    },
  },
  { name: 'Openings', show: async (page) => { await tab(page, 'Openings'); } },
  {
    name: 'a lesson', show: async (page) => {
      await tab(page, 'Openings');
      await page.getByRole('listitem', { name: 'Italian Game' }).getByRole('button', { name: 'Lesson', exact: true }).click();
      await page.locator('#intro-title').waitFor();
    },
  },
  { name: 'Patterns', show: async (page) => { await tab(page, 'Patterns'); } },
  { name: 'Settings', show: async (page) => { await tab(page, 'Settings'); } },
];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test('no horizontal scroll at 360px on every tab', async ({ page }) => {
      await open(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      for (const screen of SCREENS) {
        await screen.show(page);
        expect(await scrollWidth(page), screen.name).toBeLessThanOrEqual(360);
      }
    });

    test('the last control on each screen can be scrolled above the bottom bar', async ({ page }) => {
      await open(page);
      for (const screen of SCREENS) {
        await screen.show(page);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        const gap = await page.evaluate(() => {
          const bar = document.querySelector('.bottom-nav')!.getBoundingClientRect();
          // The last thing on the page above the bar: its last button, link-button or labelled control.
          const shown = [...document.querySelectorAll('main button, main .button, main a, main .card')]
            .filter((el) => !el.closest('.bottom-nav') && el.getClientRects().length > 0);
          const last = shown.reduce((a, b) => (b.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? b : a));
          return bar.top - last.getBoundingClientRect().bottom;
        });
        expect(gap, screen.name).toBeGreaterThanOrEqual(0);
      }
    });
  });
}

test('dark theme survives a reload with no light flash', async ({ page }) => {
  // The phone says light: dark must come from the saved setting, before the app's script runs.
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { themeAtLoad?: string }).themeAtLoad = document.documentElement.dataset.theme;
    });
  });
  await open(page);
  await tab(page, 'Settings');
  await page.getByRole('radio', { name: 'Dark' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await page.getByRole('button', { name: 'White', exact: true }).waitFor();
  expect(await page.evaluate(() => (window as unknown as { themeAtLoad?: string }).themeAtLoad)).toBe('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#101626');
});

test('long text wraps', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = '20px'; });
  const overflowing = () => page.evaluate(() =>
    [...document.querySelectorAll('.card *')]
      // A select's closed width is its own; screen-reader-only text is clipped on purpose.
      .filter((el) => el.getClientRects().length > 0 && !(el instanceof HTMLSelectElement) && !el.closest('.visually-hidden'))
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}: ${el.textContent?.slice(0, 40)}`));
  for (const screen of SCREENS) {
    await screen.show(page);
    expect(await overflowing(), screen.name).toEqual([]);
    expect(await scrollWidth(page), screen.name).toBeLessThanOrEqual(360);
  }
  // The wordiest cards: a teaching turn's options and the mistake card.
  await tab(page, 'Play');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Resign' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('radio', { name: 'Play to learn' }).click();
  await page.getByRole('button', { name: 'White', exact: true }).click();
  await expect(page.locator('.teach-panel').getByRole('heading', { name: 'Good options' })).toBeVisible({ timeout: 20_000 });
  expect(await overflowing(), 'a teaching turn').toEqual([]);
  await page.goto(`./?seed=7&fen=${encodeURIComponent(HANGING_FEN)}`);
  await page.evaluate(() => { document.documentElement.style.fontSize = '20px'; });
  await page.getByRole('button', { name: 'White', exact: true }).click();
  await expect.poll(() => settled(page, 'f1')).toBe(true);
  await page.locator('.board [data-square="f1"]').click();
  await page.locator('.board [data-square="a6"]').click();
  await expect(page.getByRole('alertdialog')).toBeVisible({ timeout: 20_000 });
  expect(await overflowing(), 'the mistake card').toEqual([]);
  expect(await scrollWidth(page), 'the mistake card').toBeLessThanOrEqual(360);

  // The bottom bar's labels stay whole words, even at much larger text.
  await page.evaluate(() => { document.documentElement.style.fontSize = '28px'; });
  for (const name of TABS) {
    const label = page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true }).locator('.nav-label');
    expect(await label.evaluate((el) => el.getClientRects().length === 1 && el.scrollHeight < 1.5 * parseFloat(getComputedStyle(el).lineHeight)), name).toBe(true);
  }
});

test('the evaluation bar appears when switched on and shows a label', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'White', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your move.' })).toBeVisible();
  await expect(page.locator('.eval-bar')).toHaveCount(0);

  await tab(page, 'Settings');
  await page.getByRole('checkbox', { name: 'Evaluation bar' }).check();
  await tab(page, 'Play');
  // A two-tone strip on the board's left, named by its caption, which sits right under the board.
  const bar = page.getByRole('img', { name: /^(Even|No evaluation|White|Black)/ });
  await expect(bar).toBeVisible();
  const caption = page.locator('.eval-caption');
  // Wait for a real value (not a "No evaluation…" caption); caption and name are read together, in one snapshot.
  await expect.poll(async () => {
    const { text, name } = await page.evaluate(() => ({
      text: document.querySelector<HTMLElement>('.eval-caption')?.innerText ?? '',
      name: document.querySelector('.eval-bar')?.getAttribute('aria-label') ?? '',
    }));
    return { evaluated: EVALUATED.test(text), named: name === text || name === `${text} (updating)` };
  }, { timeout: 20_000 }).toEqual({ evaluated: true, named: true });
  const [barBox, boardBox, captionBox] = await Promise.all([bar.boundingBox(), page.locator('.board').boundingBox(), caption.boundingBox()]);
  expect(barBox!.x + barBox!.width).toBeLessThanOrEqual(boardBox!.x);
  expect(Math.abs(barBox!.height - boardBox!.height)).toBeLessThan(2);
  expect(captionBox!.y).toBeGreaterThanOrEqual(boardBox!.y + boardBox!.height);
  expect(await scrollWidth(page)).toBeLessThanOrEqual(360);
});
