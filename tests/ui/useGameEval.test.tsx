import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor, cleanup } from '@testing-library/react';
import { useGame, type CoachApi, type GameDeps } from '../../src/ui/useGame';
import type { Engine } from '../../src/engine/engine';
import type { Verdict } from '../../src/coach/classify';
import type { CoachMessage } from '../../src/coach/coach';
import type { Analysis, ProfileData } from '../../src/types';
import { openDb, DEFAULT_SETTINGS, defaultProfile, type Db, type SavedGame, type Settings } from '../../src/storage/db';

afterEach(cleanup);

let n = 0;

/** Searches answer at once with no lines: the opponent then plays a safe move chosen by rng. */
const engine: Engine = {
  analyse: (fen: string): Promise<Analysis> => Promise.resolve({ fen, depth: 1, lines: [] }),
  stop: () => {},
  busy: () => false,
};

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const BAR_ON: Settings = { ...DEFAULT_SETTINGS, evalBar: true };

const verdictFor = (uci: string, san: string, flagged: boolean): Verdict => ({
  flagged, severity: flagged ? 'blunder' : 'ok', cpLoss: flagged ? 400 : 0, area: 'opening', theme: 'hanging_piece',
  recommendation: flagged ? 'take_back' : 'play_on', bestUci: uci, bestSan: san, refutationSan: [],
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

/**
 * A Play coach whose cache is `table` (fen → finished search). `flagged` lists the user moves
 * (1-based attempts) it stops the game for; `judged` is added to the table when a move is judged.
 */
function evalCoach(o: { flagged?: number[]; judged?: (fenAfter: string) => Analysis | null } = {}) {
  const table = new Map<string, Analysis>();
  const waiting = new Map<string, ReturnType<typeof deferred<Analysis | null>>>();
  let attempt = 0;
  const coach = {
    onUpdate: vi.fn(),
    cancelPending: vi.fn(),
    setMode: vi.fn(),
    preMove: vi.fn(async () => null),
    teachTurn: vi.fn(async () => null),
    openOptions: vi.fn(() => null),
    onUserMove: vi.fn(async (_g: unknown, move: { uci: string; san: string; fenAfter: string }) => {
      attempt++;
      const judged = o.judged?.(move.fenAfter);
      if (judged) table.set(move.fenAfter, judged);
      const flagged = (o.flagged ?? []).includes(attempt);
      const verdict = verdictFor(move.uci, move.san, flagged);
      const message: CoachMessage | null = flagged
        ? { id: `mistake-${attempt}`, kind: 'mistake', source: 'template', verdict, arrows: [], explanation: { whatHappened: 'Oops.' } }
        : null;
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
    evaluation: vi.fn((fen: string) => table.get(fen) ?? null),
    whenEvaluated: vi.fn((fen: string): Promise<Analysis | null> => {
      const w = waiting.get(fen);
      return w ? w.promise : Promise.resolve(table.get(fen) ?? null);
    }),
  } satisfies CoachApi;
  /** The search for `fen` is still running: whenEvaluated waits until `finish` puts `a` in the cache. */
  const hold = (fen: string) => { waiting.set(fen, deferred<Analysis | null>()); };
  const finish = (fen: string, a: Analysis) => { table.set(fen, a); waiting.get(fen)?.resolve(a); waiting.delete(fen); };
  return { coach, table, hold, finish };
}

const scored = (fen: string, cp: number | null, mate: number | null = null): Analysis => (
  { fen, depth: 14, lines: [{ uci: ['a2a3'], cp, mate }] }
);

interface SetupOpts { settings?: Settings; coach?: ReturnType<typeof evalCoach>; prepare?: (db: Db) => Promise<void> }

async function setup(o: SetupOpts = {}) {
  const db = await openDb(`use-game-eval-${n++}`);
  await o.prepare?.(db);
  const c = o.coach ?? evalCoach();
  const start = defaultProfile();
  const onProfile = vi.fn((_p: ProfileData) => {});
  const deps: GameDeps = {
    db, engine, coach: c.coach, profile: start, settings: o.settings ?? DEFAULT_SETTINGS,
    onProfile, onSettings: () => {}, rng: () => 0.5,
  };
  const hook = renderHook((p: GameDeps) => useGame(p), { initialProps: deps });
  const view = () => hook.result.current[0];
  const actions = () => hook.result.current[1];
  const setSettings = (settings: Settings) => hook.rerender({ ...deps, settings });
  const lastRecord = () => (onProfile.mock.calls.at(-1)?.[0] as ProfileData | undefined)?.moves.opening.at(-1);
  const saved = async (): Promise<SavedGame | undefined> => db.getGame((await db.currentGameId())!);
  return { db, c, onProfile, view, actions, setSettings, lastRecord, saved };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const userTurn = (s: Setup) => waitFor(() => expect(s.view().phase).toBe('user'));
/** Starts a game once the resume check has finished. */
const start = async (s: Setup, mode: 'play' | 'teach' = 'play') => {
  await waitFor(() => expect(s.view().phase).toBe('setup'));
  act(() => s.actions().start('w', mode));
  await userTurn(s);
};
const play = (s: Setup, uci: string) => {
  let ok = false;
  act(() => { ok = s.actions().userMove(uci); });
  expect(ok).toBe(true);
};

describe('useGame: the evaluation bar counts as help in Play', () => {
  it('a Play move with the bar shown is recorded as helped', async () => {
    const s = await setup({ settings: BAR_ON });
    await start(s);
    act(() => s.actions().evalShown(START));
    play(s, 'e2e4');
    await waitFor(() => expect(s.onProfile).toHaveBeenCalled());
    expect(s.lastRecord()?.assisted).toBe(true);
    await waitFor(async () => expect(await s.saved()).toMatchObject({ userMoves: 1, evalBarMoves: 1, attackLinesMoves: 0 }));
  });

  it('a move with the bar off is not', async () => {
    const s = await setup();
    await start(s);
    play(s, 'e2e4');
    await waitFor(() => expect(s.onProfile).toHaveBeenCalled());
    expect(s.lastRecord()?.assisted).toBeUndefined();
    await waitFor(async () => expect(await s.saved()).toMatchObject({ userMoves: 1, evalBarMoves: 0 }));
  });

  it('shown then switched off before moving still counts', async () => {
    const s = await setup({ settings: BAR_ON });
    await start(s);
    act(() => s.actions().evalShown(START));
    s.setSettings(DEFAULT_SETTINGS);
    play(s, 'e2e4');
    await waitFor(() => expect(s.onProfile).toHaveBeenCalled());
    expect(s.lastRecord()?.assisted).toBe(true);
    await waitFor(async () => expect(await s.saved()).toMatchObject({ userMoves: 1, evalBarMoves: 1 }));
  });

  it('a position where it was shown before the opponent moved does not count for the next one', async () => {
    const s = await setup({ settings: BAR_ON });
    await start(s);
    act(() => s.actions().evalShown(START));
    s.setSettings(DEFAULT_SETTINGS);
    play(s, 'e2e4');
    await waitFor(() => expect(s.view().game!.history()).toHaveLength(2));
    await userTurn(s);
    s.onProfile.mockClear();
    play(s, 'd2d4');
    await waitFor(() => expect(s.onProfile).toHaveBeenCalled());
    expect(s.lastRecord()?.assisted).toBeUndefined();
    await waitFor(async () => expect(await s.saved()).toMatchObject({ userMoves: 2, evalBarMoves: 1 }));
  });

  it('take-back decrements the count', async () => {
    const s = await setup({ settings: BAR_ON, coach: evalCoach({ flagged: [1] }) });
    await start(s);
    play(s, 'e2e4');
    await waitFor(() => expect(s.view().phase).toBe('mistake'));
    await waitFor(async () => expect(await s.saved()).toMatchObject({ userMoves: 1, evalBarMoves: 1 }));
    act(() => s.actions().takeBack());
    await waitFor(async () => expect(await s.saved()).toMatchObject({ userMoves: 0, evalBarMoves: 0 }));
    play(s, 'd2d4');
    await waitFor(async () => expect(await s.saved()).toMatchObject({ userMoves: 1, evalBarMoves: 1 }));
  });

  it('a teaching game with the bar on records no assisted moves and saves no evalBarMoves', async () => {
    const s = await setup({ settings: BAR_ON });
    await start(s, 'teach');
    act(() => s.actions().evalShown(START));
    play(s, 'e2e4');
    await waitFor(() => expect(s.view().game!.history()).toHaveLength(2));
    await waitFor(async () => expect((await s.saved())?.moves).toHaveLength(2));
    const g = await s.saved();
    expect(g?.mode).toBe('teach');
    expect(g).not.toHaveProperty('evalBarMoves');
    expect(g).not.toHaveProperty('userMoves');
    for (const [p] of s.onProfile.mock.calls) {
      const records = Object.values((p as ProfileData).moves).flat();
      expect(records.some((r) => r.assisted)).toBe(false);
    }
  });

  describe('the turn-it-off suggestion', () => {
    // A resumed game one move from mate (scholar's mate), after two earlier games played with the bar.
    const SCHOLAR = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6'];
    const qualifying = async (db: Db) => {
      for (let i = 1; i <= 2; i++) {
        await db.saveGame({ id: `g${i}`, startedAt: i, userColor: 'w', moves: [], verdicts: [],
          result: { winner: 'w', reason: 'checkmate' }, userMoves: 12, evalBarMoves: 12 });
      }
      await db.saveGame({ id: 'g3', startedAt: 3, userColor: 'w', moves: SCHOLAR, verdicts: [], result: null,
        userMoves: 12, evalBarMoves: 12 });
      await db.setCurrentGame('g3');
    };

    it('appears at game end while the setting is on, and is dismissed', async () => {
      const s = await setup({ settings: BAR_ON, prepare: qualifying });
      await userTurn(s);
      play(s, 'h5f7');
      await waitFor(() => expect(s.view().evalOffSuggestion).toBe(true));
      expect(s.view().linesOffSuggestion).toBe(false);
      act(() => s.actions().dismissEvalOffSuggestion());
      expect(s.view().evalOffSuggestion).toBe(false);
    });

    it('does not appear once the bar is off', async () => {
      const s = await setup({ settings: BAR_ON, prepare: qualifying });
      await userTurn(s);
      s.setSettings(DEFAULT_SETTINGS);
      play(s, 'h5f7');
      await waitFor(() => expect(s.view().recap).not.toBeNull());
      expect(s.view().evalOffSuggestion).toBe(false);
    });

    it('a resumed game keeps its count', async () => {
      const s = await setup({ prepare: qualifying });
      await userTurn(s);
      play(s, 'h5f7');
      await waitFor(async () => expect(await s.db.getGame('g3')).toMatchObject({ userMoves: 13, evalBarMoves: 12 }));
    });
  });
});

describe('useGame: view.evaluation', () => {
  it('is null when the engine gave nothing', async () => {
    const c = evalCoach();
    c.table.set(START, { fen: START, depth: 14, lines: [] });
    const s = await setup({ coach: c });
    await start(s);
    expect(s.view().evaluation).toBeNull();
    expect(s.view().evaluationPending).toBe(false);
  });

  it("follows the coach's cached search, kept and dimmed while the next one is running", async () => {
    const c = evalCoach({ judged: (fenAfter) => scored(fenAfter, -250) }); // Black to move, 2.5 pawns up for Black
    c.table.set(START, scored(START, 30));
    const s = await setup({ coach: c });
    await start(s);
    expect(s.view().evaluation).toEqual({ cp: 30, mate: null });
    expect(s.view().evaluationPending).toBe(false);
    play(s, 'e2e4');
    // Judged: the position after the move is in the cache, from the user's side.
    await waitFor(() => expect(s.view().evaluation).toEqual({ cp: 250, mate: null }));
    // The opponent replied: that position's search has not finished, so the last value stays, dimmed.
    await waitFor(() => expect(s.view().game!.history()).toHaveLength(2));
    await userTurn(s);
    expect(s.view().evaluation).toEqual({ cp: 250, mate: null });
    expect(s.view().evaluationPending).toBe(true);
  });

  it('updates when the running search finishes, even with no coach message (light, solo)', async () => {
    const c = evalCoach();
    c.hold(START);
    const s = await setup({ coach: c });
    await start(s);
    expect(s.view().evaluation).toBeNull();
    await act(async () => { c.finish(START, scored(START, -700)); });
    expect(s.view().evaluation).toEqual({ cp: -700, mate: null });
    expect(s.view().evaluationPending).toBe(false);
  });

  it('a coach message for the position refreshes it', async () => {
    const c = evalCoach();
    const listeners: ((m: CoachMessage) => void)[] = [];
    c.coach.onUpdate.mockImplementation((cb: (m: CoachMessage) => void) => { listeners.push(cb); });
    c.hold(START);
    const s = await setup({ coach: c });
    await start(s);
    c.table.set(START, scored(START, 0, 2));
    act(() => { for (const l of listeners) l({ id: 'x', kind: 'pre_move', source: 'template', arrows: [], explanation: { whatHappened: '' } }); });
    expect(s.view().evaluation).toEqual({ cp: 0, mate: 2 });
  });

  it("history view shows the viewed position's value when it is still cached, else none", async () => {
    const c = evalCoach();
    c.table.set(START, scored(START, 80));
    const s = await setup({ coach: c });
    await start(s);
    play(s, 'e2e4');
    await waitFor(() => expect(s.view().game!.history()).toHaveLength(2));
    await userTurn(s);
    const afterE4 = s.view().game!.history()[0].fenAfter;
    act(() => s.actions().viewPly(-1));
    expect(s.view().evaluation).toEqual({ cp: 80, mate: null });
    expect(s.view().evaluationPending).toBe(false);
    act(() => s.actions().viewPly(0));
    expect(s.view().game!.fen()).not.toBe(afterE4);
    expect(s.view().evaluation).toBeNull();
    expect(s.view().evaluationPending).toBe(false);
    act(() => s.actions().viewPly(null));
    expect(s.view().evaluation).toEqual({ cp: 80, mate: null }); // the last live value, still pending
    expect(s.view().evaluationPending).toBe(true);
  });
});
