import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Coach } from '../coach/coach';
import { createExplainer } from '../coach/claude';
import { createEngine, type Engine } from '../engine/engine';
import { normalizeSelection } from '../openings/registry';
import { activateSelection } from '../openings/repertoire';
import { loadNames, type NameTable } from '../openings/names';
import { RESET_NOTICE, levelFor, migrateProfile, summary } from '../profile/profile';
import { playGames } from '../profile/games';
import { openDb, type Db, type Settings } from '../storage/db';
import { modeFor } from '../teach/fade';
import type { ProfileData } from '../types';
import { GameScreen } from './GameScreen';
import { OpeningsScreen } from './OpeningsScreen';
import { PatternsScreen } from './PatternsScreen';
import { SettingsScreen } from './SettingsScreen';
import { applyTheme, watchSystemTheme } from './theme/theme';
import { BottomNav } from './components/BottomNav';
import { Icon, type IconName } from './components/Icon';
import type { Phase } from './useGame';

type Tab = 'play' | 'openings' | 'patterns' | 'settings';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'play', label: 'Play', icon: 'play' }, { id: 'openings', label: 'Openings', icon: 'book' },
  { id: 'patterns', label: 'Patterns', icon: 'chart' }, { id: 'settings', label: 'Settings', icon: 'gear' },
];

/** Phases in which a saved game is unfinished (loading: a saved game may be resuming). */
const IN_PROGRESS: Phase[] = ['loading', 'user', 'checking', 'opponent', 'mistake'];

/** Small seeded PRNG for reproducible opponent play (`?seed=`). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const rng = seedParam !== null && Number.isFinite(Number(seedParam)) ? mulberry32(Number(seedParam)) : Math.random;
const startFen = params.get('fen') ?? undefined; // test-only

interface Loaded { db: Db; engine: Engine; coach: Coach }

export function App() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettingsState] = useState<Settings | null>(null);
  const [profile, setProfileState] = useState<ProfileData | null>(null);
  const [tab, setTab] = useState<Tab>('play');
  const [claudeFailed, setClaudeFailed] = useState(false);
  const [resetNotice, setResetNotice] = useState(false);
  const [gamePhase, setGamePhase] = useState<Phase>('loading');
  /** A practice game for the Play tab to start; `n` counts requests so each starts once. */
  const [practiceStart, setPracticeStart] = useState<{ id: string; n: number } | null>(null);
  /** A lesson is open on the Openings tab: the tab then stays mounted (hidden) so the lesson survives a tab switch. */
  const [lessonOpen, setLessonOpen] = useState(false);

  const settingsRef = useRef<Settings | null>(null);
  const profileRef = useRef<ProfileData | null>(null);
  const gamesCount = useRef(0);
  const namesRef = useRef<NameTable | null>(null);

  useEffect(() => {
    let cancelled = false;
    // The opening names load in the background; teaching games name openings once they are here.
    loadNames().then((t) => { namesRef.current = t; }, () => { /* no names: teaching works without them */ });
    (async () => {
      const db = await openDb();
      const [s, stored, games] = await Promise.all([db.getSettings(), db.getProfile(), db.listGames()]);
      if (cancelled) return;
      // One-time level reset; saved at once so the notice shows only on this load.
      const { profile: p, reset } = migrateProfile(stored);
      if (reset) {
        db.saveProfile(p).catch(() => {});
        setResetNotice(true);
      }
      // The setup screen and levels read the chosen openings; a resumed game then activates its own.
      activateSelection(normalizeSelection(s.repertoire));
      settingsRef.current = s;
      profileRef.current = p;
      gamesCount.current = playGames(games).length;
      const engine = createEngine();
      const coach = new Coach({
        engine,
        explain: createExplainer({ settings: () => settingsRef.current!, onOffline: setClaudeFailed }),
        levelFor: (a) => levelFor(profileRef.current!, settingsRef.current!, a),
        profile: () => summary(profileRef.current!, Date.now(), gamesCount.current),
        themeCount: (t) => profileRef.current!.themes[t].count,
        teachModeFor: (t) => modeFor(profileRef.current!.teaching, t),
        names: () => namesRef.current,
      });
      setSettingsState(s);
      setProfileState(p);
      setLoaded({ db, engine, coach });
    })().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    return () => { cancelled = true; };
  }, []);

  // The theme follows the setting (and, for 'system', the phone) once settings load and whenever they change;
  // applied before the browser paints, so a change never shows a frame in the old theme.
  useLayoutEffect(() => { if (settings) applyTheme(settings.theme); }, [settings?.theme, !!settings]);
  useEffect(() => watchSystemTheme(() => settingsRef.current?.theme), []);

  // With no game on the board, the setup screen reads the chosen openings: activate the setting
  // whenever it changes. A game (in progress or just finished) keeps its own; New game comes back here.
  const repertoireKey = JSON.stringify(settings?.repertoire ?? null);
  useEffect(() => {
    if (settings && gamePhase === 'setup') activateSelection(normalizeSelection(settings.repertoire));
  }, [repertoireKey, gamePhase]);

  if (error) return <main className="app"><p className="card">Could not start: {error}</p></main>;
  if (!loaded || !settings || !profile) return <main className="app"><p className="status">Loading…</p></main>;
  const { db, engine, coach } = loaded;

  const onSettings = (s: Settings) => {
    settingsRef.current = s;
    setSettingsState(s);
    if (s.apiKey !== settings.apiKey) setClaudeFailed(false);
    db.saveSettings(s).catch(() => {});
  };
  const onProfile = (p: ProfileData) => {
    profileRef.current = p;
    setProfileState(p);
    db.saveProfile(p).catch(() => {});
  };
  // The games count (for Claude's profile summary) only changes when a game starts or ends.
  const onGameListChanged = () => {
    db.listGames().then((g) => { gamesCount.current = playGames(g).length; }, () => {});
  };

  const onPractice = (id: string) => {
    setPracticeStart((p) => ({ id, n: (p?.n ?? 0) + 1 }));
    setTab('play');
  };

  return (
    <main className="app">
      <header className="app-header">
        <span className="app-mark"><Icon name="knight" size={26} /></span>
        <span className="app-title">Chess Coach</span>
      </header>
      {/* The game stays mounted so its loop and clock survive tab switches. */}
      <div hidden={tab !== 'play'}>
        {resetNotice && (
          <p className="notice" role="note">
            <span>{RESET_NOTICE}</span>
            <button type="button" className="link" onClick={() => setResetNotice(false)}>Dismiss</button>
          </p>
        )}
        <GameScreen
          db={db} engine={engine} coach={coach} profile={profile} settings={settings}
          onProfile={onProfile} onSettings={onSettings} onGameListChanged={onGameListChanged} rng={rng} startFen={startFen}
          coachOffline={!settings.apiKey || claudeFailed}
          practiceStart={practiceStart} onPhase={setGamePhase}
        />
      </div>
      {(tab === 'openings' || lessonOpen) && (
        <div hidden={tab !== 'openings'}>
          <OpeningsScreen
            settings={settings} profile={profile} onSettings={onSettings} onProfile={onProfile}
            gameInProgress={IN_PROGRESS.includes(gamePhase)} onPractice={onPractice} onLessonOpen={setLessonOpen}
          />
        </div>
      )}
      {tab === 'patterns' && <PatternsScreen profile={profile} />}
      {tab === 'settings' && (
        <SettingsScreen
          db={db} settings={settings} profile={profile} onSettings={onSettings}
          onImported={() => window.location.reload()}
        />
      )}
      <BottomNav items={TABS} current={tab} onSelect={setTab} />
    </main>
  );
}
