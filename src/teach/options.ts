import { Chess } from 'chess.js';
import type { Analysis, Area, Color, EngineLine } from '../types';
import { bookReplies, lookup, teachLookup } from '../openings/repertoire';
import type { RepertoireNode } from '../openings/repertoire';
import { nameAt } from '../openings/names';
import type { NameTable } from '../openings/names';
import { openingNote } from './naming';
import { deriveReasons, reasonText } from '../coach/reasons';
import type { Reasons } from '../coach/reasons';
import { lineScore } from '../coach/classify';
import { uciLineToSan } from '../coach/facts';
import type { WatchPly } from '../coach/watch';

/** `note`: which opening the move reaches, or that it transposes (shown after the reason); absent when there is nothing new to say. */
export interface TeachOption { uci: string; san: string; reason: string; watch: WatchPly[] | null; note?: string }

/** Out of book, a line is an option when it is at most this much worse than the best line. */
export const OPTION_MARGIN_CP = 50;
export const MAX_OPTIONS = 3;
export const PREVIEW_PLIES = 6;
/** The best move's reason when no checked reason can be derived for it. */
export const NO_REASON = 'This is the strongest move here. Watch the line to see where it leads.';

const capitalise = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * The UI prints "{san} – {reason}", so a reason must not open with the move again: "Qxf7 is checkmate. …"
 * becomes "Checkmate. …", "Nc3 brings your knight out…" becomes "Brings your knight out…".
 */
export function afterDash(san: string, text: string | null): string | null {
  if (text === null) return null;
  if (!text.startsWith(`${san} `)) return text;
  const rest = text.slice(san.length + 1);
  if (rest.startsWith('is checkmate.')) return `Checkmate.${rest.slice('is checkmate.'.length)}`;
  return capitalise(rest.startsWith('is ') ? rest.slice(3) : rest);
}

/** Replays `line` from `fen` (user to move): first ply by 'user', alternating. Null when fewer than 2 plies replay. Capped at PREVIEW_PLIES. */
export function previewLine(fen: string, line: string[]): WatchPly[] | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const plies: WatchPly[] = [];
  for (const uci of line.slice(0, PREVIEW_PLIES)) {
    let san: string;
    try {
      san = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
    } catch {
      break; // an unplayable move ends the line; never guess
    }
    plies.push({ uci, san, fen: chess.fen(), by: plies.length % 2 === 0 ? 'user' : 'opponent' });
  }
  return plies.length >= 2 ? plies : null;
}

export interface TeachChoice {
  inBook: boolean;
  options: TeachOption[];
  /** Checked reasons of options[0]; null when there are no options. */
  bestReasons: Reasons | null;
}

type Input = {
  fen: string; userColor: Color; sanHistory: string[]; area: Area; analysis: Analysis | null;
  /** The game began from a custom position: its moves are never the repertoire's, whatever they are. */
  customStart?: boolean;
  /** The bundled name table; null (or absent) until it has loaded, and then no option gets a note. */
  names?: NameTable | null;
  /** The families the game was already in: the repertoire's and the table's names for the latest named position. */
  familiesBefore?: readonly string[];
};

const NONE: TeachChoice = { inBook: false, options: [], bestReasons: null };

/** Input plus whether the game's moves, played from the standard start, reach `fen` (so the position can be recognised). */
type Ctx = Input & { fromStart: boolean };

/** True when `sanHistory` played from the standard start reaches `fen` (move counters aside). */
function reachesFen(sanHistory: string[], fen: string): boolean {
  const chess = new Chess();
  try {
    for (const san of sanHistory) chess.move(san);
  } catch {
    return false;
  }
  return chess.fen().split(' ').slice(0, 4).join(' ') === fen.split(' ').slice(0, 4).join(' ');
}

function toMove(fen: string): Color | null {
  try {
    return new Chess(fen).turn();
  } catch {
    return null;
  }
}

/** The uci of `san` in `fen`, or null when chess.js rejects it. */
function sanToUci(chess: Chess, san: string): string | null {
  try {
    const m = chess.move(san);
    return m.from + m.to + (m.promotion ?? '');
  } catch {
    return null;
  }
}

/** The book move `node` followed by the repertoire's continuation (main child, else the first), as uci. */
function bookContinuation(fen: string, node: RepertoireNode): string[] {
  const chess = new Chess(fen);
  const out: string[] = [];
  let cur: RepertoireNode | undefined = node;
  while (cur && out.length < PREVIEW_PLIES) {
    const uci = sanToUci(chess, cur.san);
    if (!uci) break;
    out.push(uci);
    cur = cur.children.find((n) => n.main) ?? cur.children[0];
  }
  return out;
}

/**
 * The opening note for the option `san`. `node`: the book node it plays (book options), else null.
 * A book option continues the tree from where the game is, so only an engine option can get back into
 * the repertoire by a different move order.
 */
function noteFor(input: Ctx, san: string, uci: string, node: RepertoireNode | null): string | undefined {
  const { names, fromStart, fen, userColor, sanHistory, familiesBefore = [] } = input;
  if (!names || !fromStart) return undefined;
  const chess = new Chess(fen);
  chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const after = chess.fen();
  const gameMoves = [...sanHistory, san];
  const table = nameAt(names, after);
  let repertoireName: string | null = null;
  let backToRepertoire: { name: string | null } | null = null;
  if (node) {
    // Inside the tree the repertoire names the position: only a node with a name of its own says anything.
    if (!node.name) return undefined;
    repertoireName = node.name;
  } else {
    const tree = teachLookup(userColor, gameMoves, after);
    if (tree) {
      if (!tree.transposed) return undefined;
      // Only a name on the user's own moves is "your" opening; the opponent's lines are never called that.
      backToRepertoire = { name: tree.ownLineName || null };
    }
  }
  return openingNote({ familiesBefore, repertoireName, table, gameMoves, backToRepertoire }) ?? undefined;
}

function bookChoice(input: Ctx, nodes: RepertoireNode[], path: string[]): TeachChoice {
  const { fen, userColor, area, analysis } = input;
  const ordered = [...nodes.filter((n) => n.main), ...nodes.filter((n) => !n.main)];
  const options: TeachOption[] = [];
  let bestReasons: Reasons | null = null;
  for (const node of ordered) {
    if (options.length >= MAX_OPTIONS) break;
    const uci = sanToUci(new Chess(fen), node.san);
    if (!uci || options.some((o) => o.uci === uci)) continue;
    const line = analysis?.lines.find((l) => l.uci[0] === uci)?.uci;
    const reasons = deriveReasons(fen, uci, { book: lookup(userColor, [...path, node.san]), area, line });
    // The position text already names the opening: the reason is the line's own idea.
    const reason = node.idea;
    const watch = (line && previewLine(fen, line)) || previewLine(fen, bookContinuation(fen, node));
    if (options.length === 0) bestReasons = reasons;
    const note = noteFor(input, node.san, uci, node);
    options.push({ uci, san: node.san, reason, watch, ...(note ? { note } : {}) });
  }
  return { inBook: true, options, bestReasons: options.length > 0 ? bestReasons : null };
}

const isUserMate = (l: EngineLine) => l.mate !== null && l.mate > 0;

function engineChoice(input: Ctx, analysis: Analysis): TeachChoice {
  const { fen, area } = input;
  const best = analysis.lines[0];
  if (!best) return NONE;
  const bestScore = lineScore(best);
  const mateOnly = isUserMate(best);
  const options: TeachOption[] = [];
  let bestReasons: Reasons | null = null;
  for (const line of analysis.lines) {
    if (options.length >= MAX_OPTIONS) break;
    const uci = line.uci[0];
    if (!uci || options.some((o) => o.uci === uci)) continue;
    if (bestScore - lineScore(line) > OPTION_MARGIN_CP) continue;
    if (mateOnly && !isUserMate(line)) continue;
    const san = uciLineToSan(fen, [uci])[0];
    if (!san) continue;
    const reasons = deriveReasons(fen, uci, { book: null, area, line: line.uci });
    const text = afterDash(san, reasonText(san, reasons));
    const first = options.length === 0;
    if (text === null && !first) continue;
    if (first) bestReasons = reasons;
    const note = noteFor(input, san, uci, null);
    options.push({ uci, san, reason: text ?? NO_REASON, watch: previewLine(fen, line.uci), ...(note ? { note } : {}) });
  }
  return { inBook: false, options, bestReasons };
}

/**
 * `analysis` null = the engine gave nothing: book options still work; out of book returns no options.
 * A position counts as in book only when the game began from the standard start and at least one
 * repertoire move is legal in it. The book is found by move order, else by position (a transposition),
 * and then followed along the tree's own path.
 */
export function teachOptions(input: Input): TeachChoice {
  if (toMove(input.fen) !== input.userColor) return NONE;
  const ctx: Ctx = { ...input, fromStart: !input.customStart && reachesFen(input.sanHistory, input.fen) };
  const { userColor, sanHistory, fen } = input;
  // Position-based recognition needs the real game from the standard start; otherwise go by move order.
  const path = input.customStart ? null : ctx.fromStart ? (teachLookup(userColor, sanHistory, fen)?.path ?? sanHistory) : sanHistory;
  const nodes = path ? bookReplies(userColor, path) : [];
  if (path && nodes.length > 0) {
    const book = bookChoice(ctx, nodes, path);
    // No listed move is legal here (a custom start position): this is not the repertoire's position.
    if (book.options.length > 0) return book;
  }
  return input.analysis ? engineChoice(ctx, input.analysis) : NONE;
}
