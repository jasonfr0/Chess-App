import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { OpeningsScreen } from '../../src/ui/OpeningsScreen';
import { DEFAULT_SETTINGS, defaultProfile, type Settings } from '../../src/storage/db';
import { DEFAULT_SELECTION, openingById } from '../../src/openings/registry';
import type { ProfileData } from '../../src/types';

vi.mock('react-chessboard', () => ({ Chessboard: () => <div data-testid="board" /> }));

afterEach(cleanup);

function setup(o: { profile?: ProfileData; settings?: Settings; gameInProgress?: boolean } = {}) {
  const onSettings = vi.fn((_s: Settings) => {});
  const onProfile = vi.fn((_p: ProfileData) => {});
  const onPractice = vi.fn((_id: string) => {});
  render(
    <OpeningsScreen
      settings={o.settings ?? DEFAULT_SETTINGS} profile={o.profile ?? defaultProfile()}
      onSettings={onSettings} onProfile={onProfile} gameInProgress={o.gameInProgress ?? false} onPractice={onPractice}
    />,
  );
  return { onSettings, onProfile, onPractice };
}

const row = (name: string) => screen.getByRole('listitem', { name });
const nameOf = (id: string) => openingById(id)!.name;

describe('OpeningsScreen', () => {
  it('lists six openings in three groups with the current choices marked', () => {
    setup();
    expect(screen.getByRole('heading', { level: 1, name: 'Openings' })).toBeInTheDocument();
    const groups: [string, string[]][] = [
      ['As White', [nameOf('italian'), nameOf('london')]],
      ['As Black against 1.e4', [nameOf('e5'), nameOf('caro-kann')]],
      ['As Black against 1.d4', [nameOf('qgd'), nameOf('slav')]],
    ];
    for (const [title, names] of groups) {
      const group = screen.getByRole('region', { name: title });
      expect(within(group).getByRole('heading', { name: title })).toBeInTheDocument();
      expect(within(group).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual(names);
    }
    for (const id of Object.values(DEFAULT_SELECTION)) {
      const r = row(openingById(id)!.name);
      expect(within(r).getByText('✓ In your games')).toBeInTheDocument();
      expect(within(r).queryByRole('button', { name: 'Use in my games' })).not.toBeInTheDocument();
    }
    for (const name of ['london', 'caro-kann', 'slav'].map(nameOf)) {
      const r = row(name);
      expect(within(r).queryByText('✓ In your games')).not.toBeInTheDocument();
      for (const b of ['Lesson', 'Practice game', 'Use in my games']) expect(within(r).getByRole('button', { name: b })).toBeInTheDocument();
    }
  });

  it("each opening's Lesson is its primary action; Practice game and Use in my games stay secondary, in that order", () => {
    setup();
    for (const r of screen.getAllByRole('listitem')) {
      const buttons = within(r).getAllByRole('button');
      expect(buttons.map((b) => b.textContent)).toEqual(
        within(r).queryByRole('button', { name: 'Use in my games' }) ? ['Lesson', 'Practice game', 'Use in my games'] : ['Lesson', 'Practice game'],
      );
      expect(buttons[0]).toHaveClass('primary');
      for (const b of buttons.slice(1)) expect(b).not.toHaveClass('primary');
    }
  });

  it('Use in my games confirms, then saves the selection', () => {
    const { onSettings } = setup();
    fireEvent.click(within(row(nameOf('london'))).getByRole('button', { name: 'Use in my games' }));
    expect(onSettings).not.toHaveBeenCalled();
    expect(screen.getByText(`Use the ${nameOf('london')} in your games from now on? Games in progress are not changed.`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(onSettings).toHaveBeenCalledTimes(1);
    expect(onSettings.mock.calls[0][0].repertoire).toEqual({ ...DEFAULT_SELECTION, white: 'london' });
  });

  it('Cancel changes nothing', () => {
    const { onSettings } = setup();
    fireEvent.click(within(row(nameOf('slav'))).getByRole('button', { name: 'Use in my games' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSettings).not.toHaveBeenCalled();
    expect(screen.queryByText(/in your games from now on/)).not.toBeInTheDocument();
    expect(within(row(nameOf('slav'))).getByRole('button', { name: 'Use in my games' })).toBeInTheDocument();
  });

  it('shows a progress bar and "2 of 4 chapters"', () => {
    const italian = openingById('italian')!;
    const profile = { ...defaultProfile(), lessons: { italian: { done: [italian.chapters[0].id, italian.chapters[1].id, 'gone'] } } };
    setup({ profile });
    const r = row(nameOf('italian'));
    expect(italian.chapters).toHaveLength(4);
    expect(within(r).getByText('2 of 4 chapters')).toBeInTheDocument();
    const bar = within(r).getByRole('progressbar', { name: `${italian.name} lesson progress` });
    expect(bar).toHaveAttribute('aria-valuenow', '2');
    expect(bar).toHaveAttribute('aria-valuemax', '4');
    const london = openingById('london')!;
    expect(within(row(london.name)).getByText(`0 of ${london.chapters.length} chapters`)).toBeInTheDocument();
    expect(within(row(london.name)).getByRole('progressbar', { name: `${london.name} lesson progress` })).toHaveAttribute('aria-valuenow', '0');
  });

  it('"In your games" is a chip', () => {
    setup();
    expect(within(row(nameOf('italian'))).getByText('✓ In your games')).toHaveClass('chip');
  });

  it('Practice game asks before ending a game in progress', () => {
    const { onPractice } = setup({ gameInProgress: true });
    fireEvent.click(within(row(nameOf('london'))).getByRole('button', { name: 'Practice game' }));
    expect(screen.getByText('This ends the game you have in progress. Start a practice game?')).toBeInTheDocument();
    expect(onPractice).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onPractice).not.toHaveBeenCalled();
    fireEvent.click(within(row(nameOf('london'))).getByRole('button', { name: 'Practice game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onPractice).toHaveBeenCalledWith('london');
  });

  it('starts at once with none', () => {
    const { onPractice } = setup();
    fireEvent.click(within(row(nameOf('caro-kann'))).getByRole('button', { name: 'Practice game' }));
    expect(onPractice).toHaveBeenCalledWith('caro-kann');
    expect(screen.queryByText(/This ends the game/)).not.toBeInTheDocument();
  });

  it('Lesson opens the lesson and ← Openings returns', () => {
    setup();
    fireEvent.click(within(row(nameOf('london'))).getByRole('button', { name: 'Lesson' }));
    expect(screen.getByRole('heading', { level: 1, name: `${nameOf('london')} · Lesson 1 of ${openingById('london')!.chapters.length}: ${openingById('london')!.chapters[0].title}` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '← Openings' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Openings' })).toBeInTheDocument();
  });
});
