import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import { App } from '../../src/ui/App';
import { DEFAULT_SETTINGS, openDb } from '../../src/storage/db';
import { DEFAULT_SELECTION, openingById } from '../../src/openings/registry';
import { activeSelection } from '../../src/openings/repertoire';

vi.mock('react-chessboard', () => ({ Chessboard: () => <div data-testid="board" /> }));
vi.mock('../../src/engine/engine', () => ({
  createEngine: () => ({
    analyse: (fen: string) => Promise.resolve({ fen, depth: 1, lines: [] }), stop: () => {}, busy: () => false,
  }),
}));

afterEach(async () => {
  cleanup();
  localStorage.removeItem('chess-coach-theme');
  const db = await openDb();
  await db.saveSettings(DEFAULT_SETTINGS);
  await db.setCurrentGame(null);
});

const tabs = () => within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('button');

describe('App', () => {
  it('applies the saved theme on load and a new choice from Settings', async () => {
    const db = await openDb();
    await db.saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark' });
    try {
      render(<App />);
      await screen.findByRole('button', { name: 'White' });
      expect(document.documentElement.dataset.theme).toBe('dark');
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
      expect(document.documentElement.dataset.theme).toBe('light');
      expect(localStorage.getItem('chess-coach-theme')).toBe('light');
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it('the Openings tab shows between Play and Patterns', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'White' });
    expect(tabs().map((b) => b.textContent)).toEqual(['Play', 'Openings', 'Patterns', 'Settings']);
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Openings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Openings' })).toHaveAttribute('aria-current', 'page');
  });

  it('the Patterns page still has its own heading', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'White' });
    fireEvent.click(screen.getByRole('button', { name: 'Patterns' }));
    expect(screen.getByRole('button', { name: 'Patterns' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 2, name: 'My patterns' })).toBeInTheDocument();
  });

  it('a settings repertoire with an unknown id still renders the page', async () => {
    const db = await openDb();
    await db.saveSettings({ ...DEFAULT_SETTINGS, repertoire: { ...DEFAULT_SELECTION, white: 'nope' } });
    render(<App />);
    await screen.findByRole('button', { name: 'White' });
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }));
    const italian = screen.getByRole('listitem', { name: openingById('italian')!.name });
    expect(within(italian).getByText('✓ In your games')).toBeInTheDocument();
  });

  it('Use in my games activates the new choice when no game is in progress', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'White' });
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }));
    const london = screen.getByRole('listitem', { name: openingById('london')!.name });
    fireEvent.click(within(london).getByRole('button', { name: 'Use in my games' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(activeSelection().white).toBe('london'));
    expect((await (await openDb()).getSettings()).repertoire?.white).toBe('london');
  });

  it('Practice game switches to Play and starts a teaching game in that opening', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'White' });
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }));
    const slav = openingById('slav')!;
    fireEvent.click(within(screen.getByRole('listitem', { name: slav.name })).getByRole('button', { name: 'Practice game' }));
    expect(screen.getByRole('button', { name: 'Play' })).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText(slav.name, { selector: '.chip' })).toBeInTheDocument();
    expect(screen.getByText("Teaching game · doesn't count toward your level")).toBeInTheDocument();
  });

  it('an open lesson survives a switch to another tab and back', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'White' });
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }));
    const italian = openingById('italian')!;
    fireEvent.click(within(screen.getByRole('listitem', { name: italian.name })).getByRole('button', { name: 'Lesson' }));
    // Move on one intro card, so the lesson has state of its own to keep.
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { level: 2, name: italian.intro[1].title })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Patterns' }));
    expect(screen.queryByRole('heading', { level: 2, name: italian.intro[1].title })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }));
    expect(screen.getByRole('heading', { level: 2, name: italian.intro[1].title })).toBeInTheDocument();
    // ← Openings still closes it.
    fireEvent.click(screen.getByRole('button', { name: '← Openings' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Openings' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Patterns' }));
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Openings' })).toBeInTheDocument();
  });

  it('Use in my games during a game keeps the game\'s own openings', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'White' }));
    await screen.findByRole('button', { name: 'Resign' });
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }));
    const london = screen.getByRole('listitem', { name: openingById('london')!.name });
    fireEvent.click(within(london).getByRole('button', { name: 'Practice game' }));
    expect(screen.getByText('This ends the game you have in progress. Start a practice game?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(london).getByRole('button', { name: 'Use in my games' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(async () => expect((await (await openDb()).getSettings()).repertoire?.white).toBe('london'));
    expect(activeSelection().white).toBe('italian');
  });
});
