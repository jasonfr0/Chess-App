import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { SettingsScreen } from '../../src/ui/SettingsScreen';
import { DEFAULT_SETTINGS, defaultProfile, type Db } from '../../src/storage/db';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('SettingsScreen export', () => {
  it('revokes the download URL only after the download has had time to start', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const create = vi.fn(() => 'blob:backup');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const db = { exportAll: async () => '{}' } as unknown as Db;
    render(
      <SettingsScreen db={db} settings={DEFAULT_SETTINGS} profile={defaultProfile()} onSettings={() => {}} onImported={() => {}} />,
    );
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Export backup' })); });
    expect(click).toHaveBeenCalled();
    expect(screen.getByText(/Backup downloaded/)).toBeInTheDocument();
    expect(revoke).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(revoke).toHaveBeenCalledWith('blob:backup');
  });
});

describe('SettingsScreen import', () => {
  it("writes the imported theme to the pre-paint mirror before the app reloads", async () => {
    localStorage.setItem('chess-coach-theme', 'light');
    let mirrorAtReload: string | null = null;
    const db = {
      importAll: vi.fn(async () => {}),
      getSettings: async () => ({ ...DEFAULT_SETTINGS, theme: 'dark' as const }),
    } as unknown as Db;
    const onImported = vi.fn(() => { mirrorAtReload = localStorage.getItem('chess-coach-theme'); });
    const { container } = render(
      <SettingsScreen db={db} settings={DEFAULT_SETTINGS} profile={defaultProfile()} onSettings={() => {}} onImported={onImported} />,
    );
    const file = new File(['{}'], 'backup.json', { type: 'application/json' });
    await act(async () => { fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } }); });
    expect(onImported).toHaveBeenCalled();
    expect(mirrorAtReload).toBe('dark');
    localStorage.removeItem('chess-coach-theme');
  });

  it('a failure to read the restored theme never blocks the reload or shows an error', async () => {
    const db = {
      importAll: vi.fn(async () => {}),
      getSettings: vi.fn(async () => { throw new Error('read failed'); }),
    } as unknown as Db;
    const onImported = vi.fn();
    const { container } = render(
      <SettingsScreen db={db} settings={DEFAULT_SETTINGS} profile={defaultProfile()} onSettings={() => {}} onImported={onImported} />,
    );
    const file = new File(['{}'], 'backup.json', { type: 'application/json' });
    await act(async () => { fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } }); });
    expect(db.getSettings).toHaveBeenCalled();
    expect(onImported).toHaveBeenCalledOnce();
    expect(screen.getByText('Backup restored.')).toBeInTheDocument();
    expect(screen.queryByText('read failed')).not.toBeInTheDocument();
  });

  it('a failed import shows its error and does not reload', async () => {
    const db = {
      importAll: vi.fn(async () => { throw new Error('Not a backup file'); }),
      getSettings: vi.fn(async () => DEFAULT_SETTINGS),
    } as unknown as Db;
    const onImported = vi.fn();
    const { container } = render(
      <SettingsScreen db={db} settings={DEFAULT_SETTINGS} profile={defaultProfile()} onSettings={() => {}} onImported={onImported} />,
    );
    const file = new File(['{}'], 'backup.json', { type: 'application/json' });
    await act(async () => { fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } }); });
    expect(onImported).not.toHaveBeenCalled();
    expect(screen.getByText('Not a backup file')).toBeInTheDocument();
  });
});

describe('SettingsScreen appearance', () => {
  const renderWith = (settings = DEFAULT_SETTINGS) => {
    const onSettings = vi.fn();
    render(<SettingsScreen db={{} as Db} settings={settings} profile={defaultProfile()} onSettings={onSettings} onImported={() => {}} />);
    return onSettings;
  };

  it('the Appearance group offers Light, Dark and Match my phone, with Match my phone selected by default', () => {
    renderWith();
    const group = screen.getByRole('region', { name: 'Appearance' });
    const choice = within(group).getByRole('radiogroup', { name: 'Theme' });
    expect(within(choice).getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual(['Light', 'Dark', 'Match my phone']);
    expect(within(choice).getByRole('radio', { name: 'Match my phone' })).toBeChecked();
    expect(within(choice).getByRole('radio', { name: 'Light' })).not.toBeChecked();
  });

  it('choosing Dark saves theme: dark', () => {
    const onSettings = renderWith();
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(onSettings).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, theme: 'dark' });
  });

  it('shows a saved theme as selected', () => {
    renderWith({ ...DEFAULT_SETTINGS, theme: 'light' });
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Match my phone' })).not.toBeChecked();
  });
});

describe('SettingsScreen attack lines', () => {
  it('shows the toggle with its label and saves attackLines', () => {
    const onSettings = vi.fn();
    render(
      <SettingsScreen db={{} as Db} settings={DEFAULT_SETTINGS} profile={defaultProfile()} onSettings={onSettings} onImported={() => {}} />,
    );
    const box = screen.getByRole('checkbox', { name: 'Show attack lines — moves made with this on count as helped' });
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    expect(onSettings).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, attackLines: true });
  });
});

describe('SettingsScreen evaluation bar', () => {
  it('a checkbox in the Game group, off by default, with its helper line; saves evalBar', () => {
    const onSettings = vi.fn();
    const { rerender } = render(
      <SettingsScreen db={{} as Db} settings={DEFAULT_SETTINGS} profile={defaultProfile()} onSettings={onSettings} onImported={() => {}} />,
    );
    const game = screen.getByRole('region', { name: 'Game' });
    const box = within(game).getByRole('checkbox', { name: 'Evaluation bar' });
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription('Shows who is ahead. Moves made with it on count as helped.');
    fireEvent.click(box);
    expect(onSettings).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, evalBar: true });
    rerender(
      <SettingsScreen db={{} as Db} settings={{ ...DEFAULT_SETTINGS, evalBar: true }} profile={defaultProfile()} onSettings={onSettings} onImported={() => {}} />,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Evaluation bar' }));
    expect(onSettings).toHaveBeenLastCalledWith({ ...DEFAULT_SETTINGS, evalBar: false });
  });
});

describe('SettingsScreen groups', () => {
  it('the four group headings are present and every existing control is still found by its label', () => {
    render(<SettingsScreen db={{} as Db} settings={DEFAULT_SETTINGS} profile={defaultProfile()} onSettings={() => {}} onImported={() => {}} />);
    const group = (name: string) => screen.getByRole('region', { name });
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Coach', 'Game', 'Appearance', 'Data']);
    const coach = group('Coach');
    within(coach).getByLabelText('API key');
    within(coach).getByRole('button', { name: 'Test key' });
    within(coach).getByLabelText('Model');
    for (const area of ['Opening', 'Middlegame', 'Endgame']) within(coach).getByRole('combobox', { name: area });
    const game = group('Game');
    within(game).getByRole('combobox', { name: 'Minutes per side' });
    within(game).getByText(`Takes effect from your next game. Opponent strength: ${DEFAULT_SETTINGS.opponentRating}.`);
    within(game).getByRole('checkbox', { name: 'Show attack lines — moves made with this on count as helped' });
    within(group('Appearance')).getByRole('radiogroup', { name: 'Theme' });
    const data = group('Data');
    within(data).getByRole('button', { name: 'Export backup' });
    within(data).getByText('Import backup');
  });
});
