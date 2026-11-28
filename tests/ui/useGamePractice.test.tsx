import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor, cleanup } from '@testing-library/react';
import { Chess } from 'chess.js';
import { useGame, type CoachApi, type GameDeps } from '../../src/ui/useGame';
import type { Engine } from '../../src/engine/engine';
import type { Verdict } from '../../src/coach/classify';
import type { CoachMessage } from '../../src/coach/coach';
import type { Analysis, ProfileData, Theme } from '../../src/types';
import { openDb, DEFAULT_SETTINGS, defaultProfile, type Db, type SavedGame, type Settings } from '../../src/storage/db';
import { DEFAULT_SELECTION } from '../../src/openings/registry';
import { activateSelection, activeSelection } from '../../src/openings/repertoire';

afterEach(() => {
  cleanup();
  activateSelection(DEFAULT_SELECTION);
});

let n = 0;

/** Searches answer at once with no lines: unsteered, the opponent plays a book or safe move chosen by rng. */
const engine: Engine = {
  analyse: (fen: string): Promise<Analysis> => Promise.resolve({ fen, depth: 1, lines: [] }),
  stop: () => {},
  busy: () => false,
};

const SETTINGS: Settings = { ...DEFAULT_SETTINGS, repertoire: { ...DEFAULT_SELECTION } };

/** A teaching coach: every turn has one option; the user's second move is flagged. */
function teachCoach() {
  let id = 0;
  let attempt = 0;
  const coach = {
    onUpdate: vi.fn(),
    cancelPending: vi.fn(),
    setMode: vi.fn(),
    preMove: vi.fn(async () => null),
    teachTurn: vi.fn(async (): Promise<CoachMessage | null> => ({
      id: `teach-${++id}`, kind: 'teach', source: 'template', arrows: [], explanation: { whatHappened: 'The position.' },
      teach: {
        topic: 'safety', mode: 'show', position: 'The position.', optionsOpen: true, inBook: false,
        options: [{ uci: 'e7e5', san: 'e5', reason: 'It takes the centre.', watch: null }],
      },
    })),
    openOptions: vi.fn(() => null),
    onUserMove: vi.fn(async (_g: unknown, move: { uci: string; san: string }) => {
      attempt++;
      const flagged = attempt === 2;
      const theme: Theme = 'hanging_piece';
      const verdict: Verdict = {
        flagged, severity: flagged ? 'blunder' : 'ok', cpLoss: flagged ? 400 : 0, area: 'opening', theme,
        recommendation: flagged ? 'take_back' : 'play_on', bestUci: move.uci, bestSan: move.san, refutationSan: [],
      };
      const message: CoachMessage = flagged
        ? {
          id: `mistake-${attempt}`, kind: 'mistake', source: 'template', verdict, reveal: true, arrows: [],
          explanation: { whatHappened: 'That loses a piece.', better: 'Something else was better.' },
        }
        : {
          id: `post-${attempt}`, kind: 'post_move', source: 'template', verdict, summary: '✓ Good move.',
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
    recap: vi.fn((): CoachMessage => ({ id: 'recap', kind: 'recap', arrows: [], source: 'template', explanation: { whatHappened: 'Play recap.' } })),
    teachRecap: vi.fn((): CoachMessage => ({ id: 'teach-recap', kind: 'recap', arrows: [], source: 'template', explanation: { whatHappened: 'Teaching recap.' } })),
  } satisfies CoachApi;
  return coach;
}

interface SetupOpts { profile?: ProfileData; settings?: Settings; prepare?: (db: Db) => Promise<void>; rng?: () => number }

async function setup(o: SetupOpts = {}) {
  const db = await openDb(`use-game-practice-${n++}`);
  await o.prepare?.(db);
  const coach = teachCoach();
  const start = o.profile ?? defaultProfile();
  const onProfile = vi.fn((_p: ProfileData) => {});
  const onSettings = vi.fn((_s: Settings) => {});
  const deps: GameDeps = {
    db, engine, coach, profile: start, settings: o.settings ?? SETTINGS, onProfile, onSettings, rng: o.rng ?? (() => 0.5),
  };
  const hook = renderHook(() => useGame(deps));
  const view = () => hook.result.current[0];
  const actions = () => hook.result.current[1];
  const profile = (): ProfileData => (onProfile.mock.calls.at(-1)?.[0] as ProfileData | undefined) ?? start;
  return { db, coach, onSettings, view, actions, profile };
}

type Setup = Awaited<ReturnType<typeof setup>>;

const current = async (db: Db) => db.getGame((await db.currentGameId()) ?? '');
const sans = (s: Setup) => s.view().game!.history().map((m) => m.san);

async function userTurn(s: Setup) {
  await waitFor(() => {
    expect(s.view().phase).toBe('user');
    expect(s.view().coachMsg?.kind).toBe('teach');
  });
}

function playAny(s: Setup) {
  const m = new Chess(s.view().game!.fen()).moves({ verbose: true })[0];
  let ok = false;
  act(() => { ok = s.actions().userMove(m.from + m.to + (m.promotion ?? '')); });
  expect(ok).toBe(true);
}

/** Strips the teaching-only fields, leaving what the assessment reads. */
function withoutTeaching(p: ProfileData): ProfileData {
  const { teaching: _t, ...rest } = p;
  const themes = Object.fromEntries(Object.entries(rest.themes).map(([k, v]) => {
    const { teachCount: _c, teachExamples: _e, ...stat } = v;
    return [k, stat];
  })) as ProfileData['themes'];
  return { ...rest, themes };
}

describe('useGame: practice games', () => {
  it('a practice game fixes the colour and saves its opening', async () => {
    const s = await setup();
    await waitFor(() => expect(s.view().phase).toBe('setup'));
    act(() => s.actions().start('w', 'teach', 'caro-kann'));
    expect(s.view().mode).toBe('teach');
    expect(s.view().practice).toBe('caro-kann');
    expect(s.view().game!.userColor).toBe('b');
    expect(s.coach.setMode).toHaveBeenCalledWith('teach');
    expect(activeSelection()).toEqual({ ...DEFAULT_SELECTION, black_e4: 'caro-kann' });
    await waitFor(async () => expect(await current(s.db)).toMatchObject({
      userColor: 'b', mode: 'teach', practice: 'caro-kann', selection: { ...DEFAULT_SELECTION, black_e4: 'caro-kann' },
    }));
    expect(SETTINGS.repertoire!.black_e4).toBe('e5');

    // Later saves keep it.
    await userTurn(s);
    playAny(s);
    await waitFor(async () => expect((await current(s.db))?.moves).toHaveLength(3));
    expect(await current(s.db)).toMatchObject({ practice: 'caro-kann', mode: 'teach' });
  });

  it("a practice game ignores 'random' and the mode it is given", async () => {
    const s = await setup();
    await waitFor(() => expect(s.view().phase).toBe('setup'));
    act(() => s.actions().start('random', 'play', 'italian'));
    expect(s.view().mode).toBe('teach');
    expect(s.view().game!.userColor).toBe('w');
    expect(s.view().practice).toBe('italian');
  });

  it("as Black the opponent opens with the slot's move", async () => {
    // rng 0.5 would pick 1.d4 from the ordinary book for Black; the Caro-Kann is played against 1.e4.
    const caro = await setup({ rng: () => 0.5 });
    await waitFor(() => expect(caro.view().phase).toBe('setup'));
    act(() => caro.actions().start('b', 'teach', 'caro-kann'));
    await userTurn(caro);
    expect(sans(caro)).toEqual(['e4']);
    cleanup();

    // rng 0.1 would pick 1.e4 from the ordinary book; the Slav is played against 1.d4.
    const slav = await setup({ rng: () => 0.1 });
    await waitFor(() => expect(slav.view().phase).toBe('setup'));
    act(() => slav.actions().start('b', 'teach', 'slav'));
    await userTurn(slav);
    expect(sans(slav)).toEqual(['d4']);
  });

  it('a reloaded practice game still steers and keeps its colour', async () => {
    const selection = { ...DEFAULT_SELECTION, black_e4: 'caro-kann' };
    const s = await setup({
      prepare: async (db) => {
        await db.saveGame({
          id: 'p1', startedAt: 1, userColor: 'b', moves: ['e2e4', 'c7c6'], verdicts: [], result: null,
          mode: 'teach', practice: 'caro-kann', selection,
        });
        await db.setCurrentGame('p1');
      },
    });
    await userTurn(s);
    expect(s.view().practice).toBe('caro-kann');
    expect(s.view().mode).toBe('teach');
    expect(s.view().game!.userColor).toBe('b');
    expect(activeSelection()).toEqual(selection);
    // Unsteered, rng 0.5 would pick 2.Nc3 from the tree's four replies; every chapter plays 2.d4.
    expect(sans(s)).toEqual(['e4', 'c6', 'd4']);
    await waitFor(async () => expect(await s.db.getGame('p1')).toMatchObject({ practice: 'caro-kann', moves: ['e2e4', 'c7c6', 'd2d4'] }));
  });

  it('a practice game does not touch the assessment', async () => {
    const start = defaultProfile();
    start.levels = { opening: 'solo', middlegame: 'solo', endgame: 'solo' };
    const snapshot = structuredClone(start);
    const s = await setup({ profile: start });
    await waitFor(() => expect(s.view().phase).toBe('setup'));
    act(() => s.actions().start('w', 'teach', 'slav'));
    for (let move = 1; move <= 3; move++) {
      await userTurn(s);
      playAny(s);
      if (move === 2) {
        await waitFor(() => expect(s.view().phase).toBe('mistake'));
        act(() => s.actions().playOn());
      }
    }
    await userTurn(s);
    act(() => s.actions().resign());
    await waitFor(() => expect(s.view().recap?.id).toBe('teach-recap'));

    const end = s.profile();
    expect(withoutTeaching(end)).toEqual(snapshot);
    expect(start).toEqual(snapshot);
    expect(end.themes.hanging_piece.teachCount).toBe(1);
    expect(end.teaching?.gamesFinished).toBe(1);
    expect(s.onSettings).not.toHaveBeenCalled();
    expect(s.coach.recap).not.toHaveBeenCalled();
    expect(s.coach.preMove).not.toHaveBeenCalled();
    expect(s.view().levelNotes).toEqual([]);
    expect(s.view().clockSuggestion).toBe(false);
    expect(s.view().linesOffSuggestion).toBe(false);
    let saved: SavedGame | undefined;
    await waitFor(async () => {
      saved = (await s.db.listGames())[0];
      expect(saved?.result).not.toBeNull();
    });
    expect(saved).toMatchObject({ mode: 'teach', practice: 'slav' });
    expect(saved!.userMoves).toBeUndefined();
  });

  it('settings.repertoire is unchanged by a practice game', async () => {
    const settings: Settings = { ...DEFAULT_SETTINGS, repertoire: { ...DEFAULT_SELECTION } };
    const before = structuredClone(settings);
    const s = await setup({ settings });
    await waitFor(() => expect(s.view().phase).toBe('setup'));
    act(() => s.actions().start('b', 'teach', 'caro-kann'));
    await userTurn(s);
    expect(settings).toEqual(before);
    expect(s.onSettings).not.toHaveBeenCalled();
    expect((await s.db.getSettings()).repertoire).toBeUndefined();
  });

  it('a new game without an opening, and New game, end the practice', async () => {
    const s = await setup();
    await waitFor(() => expect(s.view().phase).toBe('setup'));
    act(() => s.actions().start('w', 'teach', 'italian'));
    expect(s.view().practice).toBe('italian');
    act(() => s.actions().newGame());
    expect(s.view().practice).toBeNull();
    act(() => s.actions().start('b', 'teach', 'caro-kann'));
    expect(s.view().practice).toBe('caro-kann');
    act(() => s.actions().start('w', 'teach'));
    expect(s.view().practice).toBeNull();
    expect(activeSelection()).toEqual(DEFAULT_SELECTION);
    await waitFor(async () => expect((await current(s.db))?.practice).toBeUndefined());
  });
});
