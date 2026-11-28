import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { renderHook, act, waitFor, cleanup } from '@testing-library/react';
import { useGame, type CoachApi, type GameDeps } from '../../src/ui/useGame';
import type { Engine } from '../../src/engine/engine';
import type { CoachMessage } from '../../src/coach/coach';
import type { Verdict } from '../../src/coach/classify';
import type { Analysis } from '../../src/types';
import { openDb, DEFAULT_SETTINGS, defaultProfile, type Db, type Settings } from '../../src/storage/db';
import { DEFAULT_SELECTION } from '../../src/openings/registry';
import { activateSelection, activeSelection } from '../../src/openings/repertoire';
import type { Selection } from '../../src/openings/types';
import { addTestOpening } from '../openings/testOpening';

let removeOpening = () => {};
beforeEach(() => { removeOpening = addTestOpening(); });
afterEach(() => {
  cleanup();
  activateSelection(DEFAULT_SELECTION);
  removeOpening();
});

let n = 0;

const engine: Engine = {
  analyse: (fen: string): Promise<Analysis> => Promise.resolve({ fen, depth: 1, lines: [] }),
  stop: () => {},
  busy: () => false,
};

const OTHER: Selection = { ...DEFAULT_SELECTION, white: 'test-white' };

/** A play-mode coach that says nothing and records the active selection at each coach call. */
function quietCoach() {
  const seen: Selection[] = [];
  const note = () => { seen.push(activeSelection()); };
  const verdict: Verdict = {
    flagged: false, severity: 'ok', cpLoss: 0, area: 'opening', theme: 'other',
    recommendation: 'play_on', bestUci: 'e2e4', bestSan: 'e4', refutationSan: [],
  };
  const coach = {
    onUpdate: vi.fn(),
    cancelPending: vi.fn(),
    setMode: vi.fn(),
    preMove: vi.fn(async () => { note(); return null; }),
    teachTurn: vi.fn(async () => { note(); return null; }),
    openOptions: vi.fn(() => null),
    onUserMove: vi.fn(async () => {
      note();
      const message: CoachMessage = {
        id: 'post', kind: 'post_move', source: 'template', verdict, summary: '✓ Good move.',
        topKind: 'top', explained: true, arrows: [], explanation: { whatHappened: 'A fine move.' },
      };
      return { verdict, message };
    }),
    explainTopMove: vi.fn(async () => {}),
    hintStep: vi.fn(() => ({ text: '', highlight: [] as string[] })),
    showMe: vi.fn(() => null),
    playOnReveal: vi.fn(() => null),
    playOn: vi.fn(),
    checkConsequence: vi.fn(() => null),
    recap: vi.fn((): CoachMessage => ({ id: 'recap', kind: 'recap', arrows: [], source: 'template', explanation: { whatHappened: 'Recap.' } })),
    teachRecap: vi.fn((): CoachMessage => ({ id: 'teach-recap', kind: 'recap', arrows: [], source: 'template', explanation: { whatHappened: 'Recap.' } })),
  } satisfies CoachApi;
  return { coach, seen };
}

async function setup(o: { settings?: Settings; prepare?: (db: Db) => Promise<void>; startFen?: string } = {}) {
  const db = await openDb(`use-game-selection-${n++}`);
  await o.prepare?.(db);
  const { coach, seen } = quietCoach();
  const deps: GameDeps = {
    db, engine, coach, profile: defaultProfile(), settings: o.settings ?? DEFAULT_SETTINGS,
    onProfile: vi.fn(), onSettings: vi.fn(), rng: () => 0.5, startFen: o.startFen,
  };
  const hook = renderHook(() => useGame(deps));
  return { db, coach, seen, view: () => hook.result.current[0], actions: () => hook.result.current[1] };
}

const current = async (db: Db) => db.getGame((await db.currentGameId()) ?? '');

describe('useGame: the opening selection', () => {
  it('a new game saves the selection it started with', async () => {
    const s = await setup({ settings: { ...DEFAULT_SETTINGS, repertoire: OTHER } });
    await waitFor(() => expect(s.view().phase).toBe('setup'));
    act(() => s.actions().start('w'));
    expect(activeSelection()).toEqual(OTHER);
    await waitFor(() => expect(s.view().phase).toBe('user'));
    expect(s.seen[0]).toEqual(OTHER);
    await waitFor(async () => expect((await current(s.db))?.selection).toEqual(OTHER));

    // Later saves keep it.
    act(() => { s.actions().userMove('d2d4'); });
    await waitFor(async () => expect(await current(s.db)).toMatchObject({ userMoves: 1, selection: OTHER }));
  });

  it('a new game normalises the setting it saves', async () => {
    const s = await setup({ settings: { ...DEFAULT_SETTINGS, repertoire: { ...DEFAULT_SELECTION, white: 'nope' } } });
    await waitFor(() => expect(s.view().phase).toBe('setup'));
    act(() => s.actions().start('b', 'teach'));
    await waitFor(async () => expect((await current(s.db))?.selection).toEqual(DEFAULT_SELECTION));
    expect(activeSelection()).toEqual(DEFAULT_SELECTION);
  });

  it('a resumed game activates its own selection, not the current setting', async () => {
    const s = await setup({
      settings: DEFAULT_SETTINGS,
      prepare: async (db) => {
        await db.saveGame({ id: 'g1', startedAt: 1, userColor: 'w', moves: [], verdicts: [], result: null, selection: OTHER });
        await db.setCurrentGame('g1');
      },
    });
    await waitFor(() => expect(s.view().phase).toBe('user'));
    expect(activeSelection()).toEqual(OTHER);
    expect(s.seen[0]).toEqual(OTHER);
  });

  it('a resumed game saved before selections existed uses the defaults', async () => {
    const s = await setup({
      settings: { ...DEFAULT_SETTINGS, repertoire: OTHER },
      prepare: async (db) => {
        await db.saveGame({ id: 'g1', startedAt: 1, userColor: 'w', moves: [], verdicts: [], result: null });
        await db.setCurrentGame('g1');
      },
    });
    await waitFor(() => expect(s.view().phase).toBe('user'));
    expect(activeSelection()).toEqual(DEFAULT_SELECTION);
    expect(s.seen[0]).toEqual(DEFAULT_SELECTION);
  });

  it('a custom start position game uses the current setting and is not saved', async () => {
    const s = await setup({
      settings: { ...DEFAULT_SETTINGS, repertoire: OTHER },
      startFen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1',
    });
    await waitFor(() => expect(s.view().phase).toBe('setup'));
    act(() => s.actions().start('w'));
    expect(activeSelection()).toEqual(OTHER);
    expect(await s.db.listGames()).toEqual([]);
  });
});
