/**
 * `idea` is shown after the move is played: for the user's moves, why it is good; for the
 * opponent's, only what their move does. `plan` (opponent moves only) is shown before the user's
 * reply: a goal to aim for that names no move and no destination square.
 */
export interface RepertoireNode { san: string; name?: string; idea: string; plan?: string; children: RepertoireNode[]; main?: boolean }

/** Which games an opening is for: as White, as Black against 1.e4, as Black against 1.d4. */
export type Slot = 'white' | 'black_e4' | 'black_d4';

export interface IntroCard { title: string; text: string; fen?: string; arrows?: { from: string; to: string }[]; rings?: string[] }

/** path: SAN moves from the start position through this opening's tree. prompts: keyed by the index in `path` of a user move. */
export interface Chapter { id: string; title: string; path: string[]; prompts?: Record<string, string>; summary: string }

export interface Opening {
  id: string; name: string; slot: Slot; rootPlan: string;
  /** Roots: the user's first move(s) as White; the opponent's first move as Black. */
  tree: RepertoireNode[];
  intro: IntroCard[]; chapters: Chapter[];
}

/** The opening id chosen for each slot. */
export type Selection = Record<Slot, string>;
