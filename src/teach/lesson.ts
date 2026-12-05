import { Chess } from 'chess.js';
import type { Color } from '../types';
import type { Opening, RepertoireNode } from '../openings/types';

/** One move of a chapter's path, with what the lesson shows around it. */
export interface LessonStep {
  by: 'user' | 'opponent'; san: string; uci: string; fenBefore: string; fenAfter: string;
  /** User steps: the chapter's prompt override, else the previous opponent node's `plan`, else the opening's rootPlan. */
  prompt: string | null;
  /** The node's `idea`. */
  idea: string;
  /** The node's own `name`. */
  name: string | null;
}

export type LessonPhase = 'intro' | 'move' | 'chapter_end' | 'done';

export interface LessonState {
  openingId: string; phase: LessonPhase; introIndex: number; chapterIndex: number;
  /** Index into chapterSteps of the user step being asked. */
  stepIndex: number;
  /**
   * Index into chapterSteps of the user step last played right in this chapter, whose idea stays on
   * screen; null at a chapter's start. The opponent steps after it, up to `stepIndex` (or the chapter's
   * end), are the replies just played.
   */
  last: number | null;
  /** Wrong tries on the current step. */
  tries: number;
  feedback: { kind: 'wrong' | 'alternative' | 'shown'; text: string } | null;
  /** The position to draw. */
  fen: string;
}

export const WRONG = 'Not that one.';

const START = new Chess().fen();

const PIECES: Record<string, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };

/** The piece that makes the move `san`: castling is a king move, a SAN without a piece letter a pawn move. */
function pieceOf(san: string): string {
  return san.startsWith('O-O') ? 'king' : PIECES[san[0]] ?? 'pawn';
}

export function userColorOf(opening: Opening): Color {
  return opening.slot === 'white' ? 'w' : 'b';
}

/** The tree nodes along `path`; throws when the path leaves the tree (the data tests rule that out). */
function nodesOn(opening: Opening, path: string[]): RepertoireNode[] {
  const out: RepertoireNode[] = [];
  let level = opening.tree;
  for (const san of path) {
    const node = level.find((n) => n.san === san);
    if (!node) throw new Error(`${opening.id}: ${path.join(' ')} leaves the tree at ${san}`);
    out.push(node);
    level = node.children;
  }
  return out;
}

export function chapterSteps(opening: Opening, chapterIndex: number): LessonStep[] {
  const chapter = opening.chapters[chapterIndex];
  const nodes = nodesOn(opening, chapter.path);
  const user = userColorOf(opening);
  const chess = new Chess();
  return nodes.map((node, i) => {
    const fenBefore = chess.fen();
    const by = chess.turn() === user ? 'user' : 'opponent';
    const move = chess.move(node.san);
    const prompt = by === 'user'
      ? chapter.prompts?.[String(i)] ?? (i > 0 ? nodes[i - 1].plan : undefined) ?? opening.rootPlan
      : null;
    return {
      by, san: move.san, uci: move.from + move.to + (move.promotion ?? ''), fenBefore, fenAfter: chess.fen(),
      prompt, idea: node.idea, name: node.name ?? null,
    };
  });
}

/** The first user step at or after `from`, or -1. */
function nextUserStep(steps: LessonStep[], from: number): number {
  for (let i = from; i < steps.length; i++) if (steps[i].by === 'user') return i;
  return -1;
}

/** Chapter `chapterIndex` at its first user move, with any opponent moves before it already played. */
function enterChapter(opening: Opening, base: LessonState, chapterIndex: number): LessonState {
  const steps = chapterSteps(opening, chapterIndex);
  const i = nextUserStep(steps, 0);
  const common = { ...base, chapterIndex, tries: 0, feedback: null, last: null };
  if (i < 0) return { ...common, phase: 'chapter_end', stepIndex: 0, fen: steps.at(-1)?.fenAfter ?? START };
  return { ...common, phase: 'move', stepIndex: i, fen: steps[i].fenBefore };
}

function introFen(opening: Opening, index: number): string {
  return opening.intro[index]?.fen ?? START;
}

/** First unfinished chapter; the intro first when `done` is empty; chapter 0 again when all are done. */
export function startLesson(opening: Opening, done: string[]): LessonState {
  const base: LessonState = {
    openingId: opening.id, phase: 'intro', introIndex: 0, chapterIndex: 0, stepIndex: 0, tries: 0, feedback: null, last: null,
    fen: introFen(opening, 0),
  };
  if (done.length === 0 && opening.intro.length > 0) return base;
  const next = opening.chapters.findIndex((c) => !done.includes(c.id));
  return enterChapter(opening, base, next < 0 ? 0 : next);
}

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn]?)$/;

/**
 * The user's move. A right one goes straight on: the opponent's replies are played through to the next
 * user step, or to chapter_end after the chapter's last user move, and `last` names the step just played.
 */
export function lessonMove(opening: Opening, s: LessonState, uci: string): LessonState {
  if (s.phase !== 'move') return s;
  const m = UCI.exec(uci);
  if (!m) return s;
  const [, from, to, promotion] = m;
  let legal;
  try { legal = new Chess(s.fen).moves({ verbose: true }); } catch { return s; }
  // A promotion needs its piece: a uci without one matches no move.
  const played = legal.find((x) => x.from === from && x.to === to && (x.promotion ?? '') === promotion);
  if (!played) return s;

  const steps = chapterSteps(opening, s.chapterIndex);
  const step = steps[s.stepIndex];
  if (played.from + played.to + (played.promotion ?? '') === step.uci) {
    const right = { ...s, last: s.stepIndex, tries: 0, feedback: null };
    const i = nextUserStep(steps, s.stepIndex + 1);
    if (i < 0) return { ...right, phase: 'chapter_end', fen: steps.at(-1)!.fenAfter };
    return { ...right, stepIndex: i, fen: steps[i].fenBefore };
  }

  const tries = s.tries + 1;
  if (tries >= 2) return { ...s, tries, feedback: { kind: 'shown', text: `The move is ${step.san}.` } };
  const path = opening.chapters[s.chapterIndex].path.slice(0, s.stepIndex);
  const siblings = s.stepIndex === 0 ? opening.tree : nodesOn(opening, path).at(-1)!.children;
  const other = siblings.find((n) => n.san === played.san);
  if (other) {
    const playable = other.name ? `That is also playable (${other.name})` : 'That is also playable';
    return { ...s, tries, feedback: { kind: 'alternative', text: `${playable}, but this chapter follows a different line.` } };
  }
  // The prompt stays on screen; the hint adds which piece moves, since another move can fit the prompt too.
  const hint = `${WRONG} The move this chapter is looking for is a ${pieceOf(step.san)} move.`;
  return { ...s, tries, feedback: { kind: 'wrong', text: hint } };
}

/** intro card → next card, or the first chapter; chapter_end → the next chapter, or done. */
export function lessonNext(opening: Opening, s: LessonState): LessonState {
  switch (s.phase) {
    case 'intro': {
      const introIndex = s.introIndex + 1;
      if (introIndex < opening.intro.length) return { ...s, introIndex, fen: introFen(opening, introIndex) };
      return enterChapter(opening, s, s.chapterIndex);
    }
    case 'chapter_end': {
      const next = s.chapterIndex + 1;
      if (next < opening.chapters.length) return enterChapter(opening, s, next);
      return { ...s, phase: 'done' };
    }
    default:
      return s;
  }
}

/**
 * User moves completed so far and in total across all chapters: finished chapters (by id in `done`)
 * count fully, plus those before the current step in the current chapter. The chapter just ended
 * (chapter_end) counts fully before it is saved; a finished lesson is complete. Intro cards count nothing.
 */
export function lessonProgress(opening: Opening, state: LessonState, done: string[]): { completed: number; total: number } {
  let completed = 0;
  let total = 0;
  opening.chapters.forEach((chapter, i) => {
    const steps = chapterSteps(opening, i);
    const users = steps.filter((st) => st.by === 'user').length;
    total += users;
    const current = i === state.chapterIndex && state.phase !== 'intro';
    if (state.phase === 'done' || done.includes(chapter.id) || (current && state.phase === 'chapter_end')) completed += users;
    else if (current && state.phase === 'move') completed += steps.slice(0, state.stepIndex).filter((st) => st.by === 'user').length;
  });
  return { completed, total };
}

/** The chapter id to mark finished given the state (the chapter just ended), else null. */
export function finishedChapter(opening: Opening, s: LessonState): string | null {
  return s.phase === 'chapter_end' ? opening.chapters[s.chapterIndex]?.id ?? null : null;
}
