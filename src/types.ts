export type Color = 'w' | 'b';
export type Area = 'opening' | 'middlegame' | 'endgame';
export type CoachLevel = 'full' | 'guided' | 'light' | 'solo';
export type Theme =
  | 'hanging_piece' | 'ignored_threat' | 'allowed_fork' | 'missed_fork' | 'missed_pin'
  | 'missed_mate' | 'allowed_mate' | 'early_queen' | 'undeveloped' | 'king_safety'
  | 'bad_trade' | 'endgame_technique' | 'other';
export type GameResult = {
  winner: Color | null;
  reason: 'checkmate' | 'stalemate' | 'repetition' | 'fifty_move' | 'insufficient' | 'resign' | 'timeout';
};
export interface PlayedMove { san: string; uci: string; fenBefore: string; fenAfter: string; color: Color }

export interface EngineLine { uci: string[]; cp: number | null; mate: number | null } // side-to-move POV
export interface Analysis { fen: string; depth: number; lines: EngineLine[] }           // lines[0] = best

export interface ProfileSummary { topThemes: { theme: Theme; count: number }[]; gamesPlayed: number }

export interface ThemeStat {
  count: number;
  lastSeen: number;
  examples: { gameId: string; ply: number; fen: string }[];
  /** flagged moves in teaching games; kept apart from count/examples so they never move play-mode progress */
  teachCount?: number;
  teachExamples?: { gameId: string; ply: number; fen: string }[];
}
export type GameMode = 'play' | 'teach';
export type TeachTopic = 'opening' | 'safety' | 'captures' | 'checks' | 'development' | 'endgame' | 'other';
export type TeachMode = 'show' | 'guide';
/** shown: shown turns since entering show. need: shown turns required before the next trial. recent: guide turns, true = success, newest last. */
export interface TopicState { mode: TeachMode; shown: number; need: number; recent: boolean[] }
export interface TeachState { gamesFinished: number; topics: Partial<Record<TeachTopic, TopicState>> }
/**
 * good: a strong move found on the user's own. flagged: the coach stopped the game for it (level-dependent).
 * bad: a mistake or blunder whatever the level (missing in records saved before it existed: use `flagged`).
 * assisted: it matched a choice or arrow the coach was showing, so it says nothing about independent play.
 */
export interface MoveRecord { good: boolean; flagged: boolean; bad?: boolean; assisted?: boolean; at: number }
export interface ProfileData {
  themes: Record<Theme, ThemeStat>;
  moves: Record<Area, MoveRecord[]>;
  levels: Record<Area, CoachLevel>;
  levelChangedAt?: Partial<Record<Area, number>>;
  teaching?: TeachState;
  /** Lesson progress by opening id: the chapter ids finished, and when the whole lesson was finished. */
  lessons?: Record<string, { done: string[]; finishedAt?: number }>;
  /** Profile schema version; absent means 1. */
  version?: number;
}
