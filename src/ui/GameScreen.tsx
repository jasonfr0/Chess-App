import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Chessboard, type Arrow as BoardArrow } from 'react-chessboard';
import { Chess } from 'chess.js';
import type { Arrow, CoachMessage } from '../coach/coach';
import { attackMap } from '../coach/attacks';
import { SUGGEST_LINES_OFF } from '../profile/attackLines';
import { SUGGEST_EVAL_OFF } from '../profile/evalBar';
import type { Color, GameMode } from '../types';
import { openingById } from '../openings/registry';
import { CoachPanel } from './CoachPanel';
import { TeachPanel } from './TeachPanel';
import { HistoryBar, ViewingCard, viewingLabel, viewingStatus } from './HistoryBar';
import { WatchPlayer } from './WatchPlayer';
import { MistakeCard } from './MistakeCard';
import { PromotionPicker } from './PromotionPicker';
import { RecapCard } from './RecapCard';
import { Icon, type IconName } from './components/Icon';
import { EvalBar, EvalCaption } from './components/EvalBar';
import { levelAt, useGame, type GameDeps, type Phase } from './useGame';
import { TARGET, useTapToMove } from './useTapToMove';
import { boardColors, squareColorOptions, type BoardColors } from './theme/boardColors';
import { useResolvedTheme, type ThemeMode } from './theme/theme';

interface Props extends GameDeps {
  /** No key, or Claude's last attempt failed. */
  coachOffline: boolean;
  /** A practice game to start (Openings page): started once per new `n`, replacing any game on the board. */
  practiceStart?: { id: string; n: number } | null;
  /** Told the phase whenever it changes (App asks before ending a game in progress). */
  onPhase?: (phase: Phase) => void;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** The last move's two squares, tinted. */
export const lastMoveStyle = (c: BoardColors): CSSProperties => ({ backgroundColor: c.lastMove });
/** The board arrows for coach arrows, in this theme's hues. */
export const toBoardArrows = (arrows: Arrow[], c: BoardColors): BoardArrow[] =>
  arrows.map((a) => ({ startSquare: a.from, endSquare: a.to, color: c.arrows[a.color] }));

export type SquareMark = 'check' | 'ring';

/** Layers b over a: background images stack (b on top), everything else in b wins. */
function layer(a: CSSProperties | undefined, b: CSSProperties): CSSProperties {
  const images = [b.backgroundImage, a?.backgroundImage].filter(Boolean).join(', ');
  return { ...a, ...b, ...(images ? { backgroundImage: images } : {}) };
}

/**
 * Board aids derived from chess.js facts. Check: the checked king's square, always. Rings: only on the
 * live board (not in history view or the watch player). Attack lines: only during the user's live
 * decision, a red arrow from each opponent attacker to each of the user's pieces it hits (no tint). `marks` lists "square:kind" for tests (data-squares).
 */
export function boardDecorations(input: {
  fen: string; userColor: Color; isUserTurn: boolean; viewing: boolean; watching: boolean;
  attackLines: boolean; rings: string[]; mode?: ThemeMode;
}): { squareStyles: Record<string, CSSProperties>; arrows: BoardArrow[]; marks: string[] } {
  const { fen, userColor, isUserTurn, viewing, watching, attackLines, rings } = input;
  const c = boardColors(input.mode ?? 'light');
  const squareStyles: Record<string, CSSProperties> = {};
  const marks: string[] = [];
  const arrows: BoardArrow[] = [];
  const mark = (sq: string, kind: SquareMark, style: CSSProperties) => {
    squareStyles[sq] = layer(squareStyles[sq], style);
    marks.push(`${sq}:${kind}`);
  };
  let chess: Chess | null = null;
  try { chess = new Chess(fen); } catch { /* not a position: nothing to mark */ }
  if (!chess) return { squareStyles, arrows, marks };
  if (chess.isCheck()) for (const sq of chess.findPiece({ type: 'k', color: chess.turn() })) mark(sq, 'check', { backgroundColor: c.check });
  const live = !viewing && !watching;
  if (live) for (const sq of new Set(rings)) mark(sq, 'ring', { boxShadow: `inset 0 0 0 4px ${c.ring}` });
  if (live && attackLines && isUserTurn) {
    const attacks = attackMap(fen, userColor === 'w' ? 'b' : 'w');
    for (const l of attacks.lines) arrows.push({ startSquare: l.from, endSquare: l.to, color: c.arrows.red });
  }
  return { squareStyles, arrows, marks };
}

const STATUS: Record<Phase, string> = {
  loading: 'Loading…', setup: 'Choose your colour to start.', user: 'Your move.',
  checking: 'Coach is looking at your move…', opponent: 'Opponent is thinking…',
  mistake: 'Paused: the coach spotted a problem.', over: 'Game over.',
};

function formatClock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * The mistake card's arrows while it is open. Otherwise the blue arrow for their last move, plus the
 * green "stronger option" (or Play on reveal) arrow while "Your last move" is expanded and the board
 * still shows the position right after the user's move: once it is the user's turn again no arrow may
 * suggest a move. The one exception is Show me, whose move then counts as helped (`shownMe`).
 */
function coachArrows(
  mistake: CoachMessage | null, now: CoachMessage | null, lastMove: CoachMessage | null, showBetter: boolean, shownMe: boolean,
): Arrow[] {
  if (mistake) return mistake.arrows;
  const blue = now?.arrows.filter((a) => a.color === 'blue') ?? [];
  const named = (showBetter && lastMove?.topKind === null) || (shownMe && !!lastMove?.reveal);
  const green = named ? lastMove!.arrows.filter((a) => a.color === 'green') : [];
  return [...blue, ...green];
}

/** A teaching game's arrows: the mistake card's, else the turn message's (blue, plus green while the options are open). */
function teachArrows(mistake: CoachMessage | null, now: CoachMessage | null): Arrow[] {
  if (mistake) return mistake.arrows;
  return now?.kind === 'teach' ? now.arrows : [];
}

/** Under a teaching game's board heading; a practice game also shows its opening's name as a chip above it. */
export const TEACH_LABEL = "Teaching game · doesn't count toward your level";
export const PLAY_NOTE = 'A normal game. It counts toward your level.';
export const TEACH_NOTE = "The coach shows you good moves before you play. These games don't count toward your level.";
const GAME_TYPES: { mode: GameMode; label: string; note: string; icon: IconName }[] = [
  { mode: 'play', label: 'Play', note: PLAY_NOTE, icon: 'play' },
  { mode: 'teach', label: 'Play to learn', note: TEACH_NOTE, icon: 'learn' },
];

export function GameScreen({ coachOffline, practiceStart, onPhase, ...deps }: Props) {
  const [view, actions] = useGame(deps);
  const [gameType, setGameType] = useState<GameMode>('play');
  const noteId = useId();
  const mode = useResolvedTheme();
  const colors = boardColors(mode);
  const { game, phase, watching, viewPly } = view;
  const teaching = view.mode === 'teach';
  const practiceOpening = view.practice ? openingById(view.practice) : undefined;
  const fen = game?.fen();
  const history = game?.history() ?? [];
  const viewing = viewPly !== null && viewPly >= -1 && viewPly < history.length && history.length > 0;
  const watchPly = watching ? watching.plies[watching.index] : null;
  // The position on the board: the watch player's ply, a past ply, or the live game.
  const boardFen = watchPly?.fen ?? (viewing ? (viewPly < 0 ? history[0].fenBefore : history[viewPly].fenAfter) : fen);
  const live = !viewing && !watchPly;
  const canMove = live && phase === 'user' && !!game?.isUserTurn() && !view.promotion;

  const tap = useTapToMove(
    game?.userColor ?? null, canMove,
    (from) => game?.legalMovesFrom(from).map((m) => m.slice(2, 4)) ?? [],
    (from, to) => { tryMove(from, to); },
  );

  useEffect(() => { onPhase?.(phase); }, [phase]);
  // Once the resume check is done, each new practice request starts its game once.
  const practiceStarted = useRef(0);
  useEffect(() => {
    if (!practiceStart || phase === 'loading' || practiceStarted.current === practiceStart.n) return;
    practiceStarted.current = practiceStart.n;
    actions.start('w', 'teach', practiceStart.id);
  }, [practiceStart?.n, phase]);

  const level = useMemo(
    () => (game ? levelAt(game, deps.profile, deps.settings) : deps.profile.levels.opening),
    [fen, deps.profile, deps.settings],
  );

  const message = view.coachMsg;
  const showBetter = view.lastMoveOpen && !!game && !game.isUserTurn() && phase !== 'over';
  const shownMe = view.lastMoveOpen && !!fen && view.showMeFor === fen;
  // History view and the watch player show nothing from the live position; the watch player shows its ply's move.
  const shownArrows: Arrow[] = watchPly
    ? [{ from: watchPly.uci.slice(0, 2), to: watchPly.uci.slice(2, 4), color: watchPly.by === 'opponent' ? 'red' : 'blue' }]
    : viewing ? []
    : teaching ? teachArrows(view.mistake, message)
    : coachArrows(view.mistake, message, view.lastMove, showBetter, shownMe);

  // Rings: the revealed nudge's squares (its position only) and the latest revealed hint's.
  const nudgeRings = fen && view.nudgeFor === fen && message?.nudge ? message.nudgeHighlight ?? [] : [];
  const isUserTurn = phase === 'user' && !!game?.isUserTurn();
  const deco = boardDecorations({
    fen: boardFen ?? START_FEN, userColor: game?.userColor ?? 'w', isUserTurn,
    viewing, watching: !!watchPly,
    attackLines: deps.settings.attackLines, rings: [...nudgeRings, ...view.hintHighlight], mode,
  });
  // Attack lines on the board during this decision: a move from this position counts as made with them.
  const linesDisplayed = live && isUserTurn && deps.settings.attackLines && !!fen;
  useEffect(() => { if (linesDisplayed && fen) actions.linesShown(fen); }, [linesDisplayed, fen]);
  // The evaluation bar: during the game and in history view. The Watch player's lines have no value, so
  // there the row stays (the board does not move) but blank.
  const barPhase = phase === 'user' || phase === 'checking' || phase === 'opponent' || phase === 'mistake';
  const evalBarRow = !!deps.settings.evalBar && !!game && (viewing || barPhase);
  // Values shown during this decision (live or any history position): a move from the live position
  // counts as made with the bar, like attack lines.
  const evalDisplayed = evalBarRow && !watchPly && isUserTurn && !!fen;
  useEffect(() => { if (evalDisplayed && fen) actions.evalShown(fen); }, [evalDisplayed, fen]);
  const arrows = [...toBoardArrows(shownArrows, colors), ...deco.arrows];
  const arrowNames = [...shownArrows.map((a) => a.color), ...deco.arrows.map(() => 'red')];

  const squareStyles: Record<string, CSSProperties> = {};
  const last = watchPly ?? (viewing ? history[viewPly] : history.at(-1)); // none at the start
  const showMoves = !!game && history.length > 0;
  const canResign = !!game && phase !== 'over' && phase !== 'setup' && phase !== 'loading';
  if (last) {
    squareStyles[last.uci.slice(0, 2)] = lastMoveStyle(colors);
    squareStyles[last.uci.slice(2, 4)] = lastMoveStyle(colors);
  }
  Object.assign(squareStyles, tap.selectionStyles);
  // Selection targets stay on top of the attack tint; the check colour wins over the last-move colour.
  for (const [sq, style] of Object.entries(deco.squareStyles)) {
    squareStyles[sq] = squareStyles[sq] === TARGET ? layer(style, TARGET) : layer(squareStyles[sq], style);
  }

  const tryMove = (from: string, to: string): boolean => {
    tap.clear();
    return actions.userMove(from + to);
  };
  const onSquareClick = tap.onSquareClick;

  const userColor: Color = game?.userColor ?? 'w';
  const opponentColor: Color = userColor === 'w' ? 'b' : 'w';
  const clock = view.clock;
  const clockRow = (color: Color, label: string) => clock && (
    <div className={`clock${game?.turn() === color && phase !== 'over' ? ' running' : ''}${clock[color] < 30_000 ? ' low' : ''}`}>
      <span>{label}</span>
      <span className="time" aria-label={`${label} clock`}>{formatClock(clock[color])}</span>
    </div>
  );

  return (
    <div className="game">
      {teaching && game && (
        <div className="game-mode">
          {practiceOpening && <span className="chip">{practiceOpening.name}</span>}
          <p className="teach-label">{TEACH_LABEL}</p>
        </div>
      )}
      {/* The board with its clocks and history arrows; anything that belongs right above the board goes before it. */}
      <div className="board-area">
        {clockRow(opponentColor, 'Opponent')}
        {/* The board, with the evaluation bar as a slim strip on its left while the setting is on. */}
        <div className={`board-row${evalBarRow ? ' with-eval' : ''}`}>
          {evalBarRow && (
            <EvalBar evaluation={view.evaluation} pending={view.evaluationPending} userColor={userColor} blank={!!watchPly} viewing={viewing} />
          )}
          <div className="board" data-fen={boardFen ?? ''} data-arrows={arrowNames.join(',')}
            data-squares={deco.marks.join(' ')}
          >
            <Chessboard
              options={{
                id: 'game',
                position: boardFen ?? START_FEN,
                boardOrientation: userColor === 'w' ? 'white' : 'black',
                allowDragging: canMove,
                allowDrawingArrows: false,
                arrows,
                squareStyles,
                ...squareColorOptions(colors),
                animationDurationInMs: 200,
                onPieceDrop: ({ sourceSquare, targetSquare }) =>
                  targetSquare !== null && canMove ? tryMove(sourceSquare, targetSquare) : false,
                onSquareClick,
              }}
            />
          </div>
        </div>
        {/* The bar's label, right under it. */}
        {evalBarRow && <EvalCaption evaluation={view.evaluation} pending={view.evaluationPending} blank={!!watchPly} viewing={viewing} />}
        {clockRow(userColor, 'You')}
        {game && history.length > 0 && !watching && (
          <HistoryBar plies={history.length} viewPly={viewing ? viewPly : null} onStep={actions.stepView} />
        )}
      </div>

      <p className="status" role="status">
        {viewing ? viewingStatus(history, viewPly) : STATUS[phase]}
      </p>

      {view.promotion && (
        <PromotionPicker color={userColor} onChoose={actions.choosePromotion} onCancel={actions.cancelPromotion} />
      )}

      {phase === 'setup' && (
        <section className="card setup" aria-label="New game">
          <div className="game-type" role="radiogroup" aria-label="Game type">
            {GAME_TYPES.map(({ mode, label, note, icon }) => (
              <button
                key={mode} type="button" role="radio" aria-checked={gameType === mode}
                aria-label={label} aria-describedby={`${noteId}-${mode}`}
                className={`type-tile${gameType === mode ? ' selected' : ''}`} onClick={() => setGameType(mode)}
              >
                <span className="type-icon"><Icon name={icon} size={26} /></span>
                <span className="type-text">
                  <span className="type-name">{label}</span>
                  <span className="type-note" id={`${noteId}-${mode}`}>{note}</span>
                </span>
              </button>
            ))}
          </div>
          <h2>New game: play as</h2>
          <div className="actions">
            <button type="button" className="primary" onClick={() => actions.start('w', gameType)}>White</button>
            <button type="button" className="primary" onClick={() => actions.start('b', gameType)}>Black</button>
            <button type="button" onClick={() => actions.start('random', gameType)}>Random</button>
          </div>
        </section>
      )}

      {phase === 'over' && view.result && game && (
        <RecapCard
          result={view.result}
          userColor={game.userColor}
          recap={view.recap}
          levelNotes={view.levelNotes}
          clockSuggestion={view.clockSuggestion}
          onTurnOnClock={() => {
            deps.onSettings({ ...deps.settings, clockMinutes: 15 });
            actions.dismissClockSuggestion();
          }}
          onNewGame={actions.newGame}
          mode={view.mode}
        />
      )}

      {phase === 'over' && view.linesOffSuggestion && (
        <p className="card lines-suggestion" role="note">
          {SUGGEST_LINES_OFF}{' '}
          <button type="button" onClick={actions.dismissLinesOffSuggestion}>Dismiss</button>
        </p>
      )}

      {phase === 'over' && view.evalOffSuggestion && (
        <p className="card eval-suggestion" role="note">
          {SUGGEST_EVAL_OFF}{' '}
          <button type="button" onClick={actions.dismissEvalOffSuggestion}>Dismiss</button>
        </p>
      )}

      {viewing && (
        <ViewingCard label={viewingLabel(history, viewPly)} newMove={view.newMoveWhileViewing} onBack={() => actions.viewPly(null)} />
      )}

      {watching && (
        <WatchPlayer
          plies={watching.plies} index={watching.index} onStep={actions.stepWatch} onClose={actions.closeWatch}
          closeLabel={teaching && !view.mistake ? 'Back to the options' : undefined}
        />
      )}

      {view.mistake && !viewing && !watching && (
        <MistakeCard message={view.mistake} onTakeBack={actions.takeBack} onPlayOn={actions.playOn} onWatch={actions.watch} />
      )}

      {teaching && game && phase !== 'over' && phase !== 'setup' && !view.mistake && !viewing && !watching && (
        <TeachPanel
          message={message?.kind === 'teach' ? message : null}
          pending={isUserTurn && message?.kind !== 'teach'}
          lastMove={view.lastMove}
          offline={coachOffline}
          onShowOptions={actions.showOptions}
          onWatch={actions.watchOption}
          consequence={view.consequence}
        />
      )}

      {!teaching && game && phase !== 'over' && phase !== 'setup' && !view.mistake && !viewing && (
        <CoachPanel
          message={message}
          lastMove={view.lastMove}
          lastMoveOpen={view.lastMoveOpen}
          onToggleLastMove={actions.toggleLastMove}
          onAck={actions.ackLastMove}
          onExplain={actions.explainLastMove}
          consequence={view.consequence}
          level={level}
          questionsShown={!!fen && view.questionsShownFor === fen}
          onShowQuestions={actions.showQuestions}
          nudgeShown={!!fen && view.nudgeFor === fen}
          onNudge={actions.nudge}
          offline={coachOffline}
          hints={view.hints}
          onHint={actions.hint}
          onShowMe={actions.showMe}
          shownMe={view.reveal !== null}
          onAskCoach={canMove ? actions.askCoach : undefined}
        />
      )}

      {/* The move list and Resign in one light card, Resign at its end. */}
      {(showMoves || canResign) && (
        <div className="card moves-card">
          {showMoves && (
            <p className="moves" aria-label="Moves">
              {history.map((m, i) => (
                <span key={i}>
                  {i % 2 === 0 && <span className="num">{Math.floor(i / 2) + 1}.</span>}
                  <button
                    type="button" className="move" aria-current={viewing && viewPly === i ? 'step' : undefined}
                    disabled={!!watching} onClick={() => actions.viewPly(i)}
                  >
                    {m.san}
                  </button>{' '}
                </span>
              ))}
            </p>
          )}
          {canResign && (
            <button
              type="button" className="resign"
              onClick={() => { if (window.confirm('Resign this game?')) actions.resign(); }}
            >
              Resign
            </button>
          )}
        </div>
      )}
    </div>
  );
}
