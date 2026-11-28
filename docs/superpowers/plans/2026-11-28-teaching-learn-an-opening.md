# Teaching Mode: Learn an Opening — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A menu of six openings, each with a Lichess-style lesson and a practice game that stays in the opening, a selectable repertoire, and opening names / transposition notes on teaching suggestions.

**Architecture:** The single `repertoire.json` becomes one data file per opening (tree + intro + chapters) behind a registry. A module-level *active selection* (one opening per slot) feeds the existing `lookup` / `bookReplies` / `rootPlan`, so existing callers keep their signatures; each game saves and re-activates its own selection. Teaching games add position-based recognition and a bundled name table. Lessons are a pure state machine over chapter paths through the same tree.

**Tech Stack:** TypeScript strict, React 19, Vitest, Playwright, chess.js, zod v4. No new runtime dependencies. One dev-time data source: the Lichess `chess-openings` TSV files (CC0), fetched by a script and committed as JSON.

**Spec:** `docs/superpowers/specs/2026-11-28-teaching-learn-an-opening-design.md` — read it first. Piece 1's spec (`2026-11-28-teaching-play-to-learn-design.md`) still binds teaching games.

## Global Constraints

- Truth rule: every statement comes from the opening data, chess.js, the engine, or the bundled name table. No name is ever guessed. Everything works offline.
- No jargon: every user-facing string, including all opening data text and any displayed opening name, passes `findJargon` (`src/coach/jargon.ts`).
- `plan` and prompt text name a goal, not a move or destination square (existing rule), except a lesson's reveal after a second wrong try.
- With the default selection (`italian`, `e5`, `qgd`) Play mode behaves exactly as today and every existing test passes unchanged. Do not edit an existing test's expectations unless a task says so.
- Play mode and the opponent's book in ordinary games stay move-order based. Position-based recognition is for teaching games only.
- Lessons record nothing in the assessment or Patterns. Practice games are teaching games and follow piece 1's isolation rules.
- Old settings, profiles, games and backups keep loading: every new stored field is optional.
- No taught user move may lose 150 centipawns or more against the engine's best at depth 14 (the app's mistake threshold and analysis depth). Exceptions are fixed, not waived.
- Commands: `npx vitest run <file>`, `npm test`, `npm run build` (warning-free), `npm run e2e`. Never run `playwright install`.
- Commit after each task; end every commit message with the two trailer lines of the latest commit on this branch (`git log -1`). Never name an AI model elsewhere in the repo.

## Review Focus

1. The repertoire is switched while a game is in progress, or a saved game is resumed after a switch → that game keeps coaching and book moves from the selection it started with.
2. The name table has not loaded yet (first load, slow phone) or failed to load → suggestions simply carry no opening notes; nothing crashes or waits.
3. In a lesson the user taps or drags during the opponent's auto-move, makes a promotion, or plays an illegal move → ignored without changing tries or state.
4. Settings or a backup contain an unknown opening id, or one in the wrong slot → that slot falls back to its default; nothing throws.
5. A practice game as Black is reloaded mid-opening → still labelled with its opening, the opponent still steers, and the user's colour is unchanged.

Each is pinned by a named test in the owning task.

## File Structure

| File | Responsibility |
|---|---|
| `scripts/check-openings-engine.mjs` (create) | one-off engine check of every user move in every opening tree |
| `docs/openings-engine-check.md` (create) | recorded result of that check |
| `src/openings/types.ts` (create) | `Slot`, `Opening`, `IntroCard`, `Chapter`, `Selection` |
| `src/openings/data/{italian,london,e5,caro-kann,qgd,slav}.json` (create) | one opening each |
| `src/openings/registry.ts` (create) | `OPENINGS`, `openingById`, `openingsBySlot`, `DEFAULT_SELECTION`, `normalizeSelection` |
| `src/openings/repertoire.ts` (modify) | active selection; `lookup` / `bookReplies` / `rootPlan` unchanged in signature; position index |
| `src/openings/repertoire.json` (delete) | replaced by the data files |
| `scripts/build-opening-names.mjs`, `src/openings/names.json`, `src/openings/names.ts` (create) | name table generator, data, loader and lookup |
| `src/teach/naming.ts` (create) | `family`, `displayName`, `openingNote` |
| `src/teach/lesson.ts` (create) | lesson steps and state machine |
| `src/teach/options.ts`, `src/teach/position.ts`, `src/coach/coach.ts` (modify) | position-based book, option notes, named positions |
| `src/opponent/selectMove.ts` (modify) | steering along chapter paths |
| `src/storage/db.ts`, `src/types.ts` (modify) | `Settings.repertoire`, `SavedGame.selection` / `practice`, `ProfileData.lessons` |
| `src/ui/useGame.ts` (modify) | activate the game's selection; practice games |
| `src/ui/OpeningsScreen.tsx`, `src/ui/LessonScreen.tsx` (create); `App.tsx`, `GameScreen.tsx`, `TeachPanel.tsx`, `styles.css` (modify) | screens |
| `e2e/openings.spec.ts` (create), `README.md` (modify) | end-to-end test, data attribution |

---

### Task 1: Engine check of opening content

**Files:** Create `scripts/check-openings-engine.mjs`, `docs/openings-engine-check.md`

**Interfaces — Produces:** `node scripts/check-openings-engine.mjs [file ...]` — for each given opening file (default: every JSON under `src/openings/data/`, and `src/openings/repertoire.json` while it exists), walks the tree; for every node that is a move by the opening's own side, analyses the position before it at depth 14 / multipv 3 with the bundled Stockfish (`node_modules/stockfish/bin/stockfish-19-lite-single.js`; if it cannot run under Node, drive the built app's worker through Playwright instead and say so in the report), and prints one line per move: path, best move, centipawn loss. Exit code 1 if any loss ≥ 150 (a mate-for-the-user best line counts as a failure only when the taught move is not also winning by ≥ 800).

- [ ] **Step 1:** Write the script. It must accept both the current `repertoire.json` shape (`white`, `black`, `whitePlan`) and the Task 2 `Opening` shape (`slot`, `tree`).
- [ ] **Step 2:** Run it on `src/openings/repertoire.json`. Record the full output table and the date in `docs/openings-engine-check.md`.
- [ ] **Step 3:** If any current move fails: do not change data in this task. List each failure in the report under a heading `Failures to fix in Task 2` with the engine's suggested replacement, and report status DONE_WITH_CONCERNS.
- [ ] **Step 4: Commit** — `chore: engine check for opening content`

---

### Task 2: Opening files, registry and the active selection

**Files:**
- Create: `src/openings/types.ts`, `src/openings/registry.ts`, `src/openings/data/italian.json`, `e5.json`, `qgd.json`
- Modify: `src/openings/repertoire.ts`, `src/storage/db.ts`, `src/types.ts`, `src/ui/useGame.ts`, `src/ui/App.tsx`, `scripts/check-repertoire.ts` (point it at the registry or delete it if its checks move into tests)
- Delete: `src/openings/repertoire.json`
- Test: `tests/openings/registry.test.ts` (new), `tests/openings/repertoire.test.ts`, `tests/storage/db.test.ts`, `tests/ui/useGameTeach.test.tsx` or a new `tests/ui/useGameSelection.test.tsx`

**Interfaces — Produces:**

```ts
// src/openings/types.ts
export type Slot = 'white' | 'black_e4' | 'black_d4';
export interface IntroCard { title: string; text: string; fen?: string; arrows?: { from: string; to: string }[]; rings?: string[] }
/** path: SAN moves from the start position through this opening's tree. prompts: keyed by the index in `path` of a user move. */
export interface Chapter { id: string; title: string; path: string[]; prompts?: Record<string, string>; summary: string }
export interface Opening {
  id: string; name: string; slot: Slot; rootPlan: string;
  tree: RepertoireNode[];            // roots: the user's first move(s) as White; the opponent's first move as Black
  intro: IntroCard[]; chapters: Chapter[];
}
export type Selection = Record<Slot, string>;

// src/openings/registry.ts
export const OPENINGS: Opening[];
export const DEFAULT_SELECTION: Selection;        // { white: 'italian', black_e4: 'e5', black_d4: 'qgd' }
export function openingById(id: string): Opening | undefined;
export function openingsBySlot(slot: Slot): Opening[];
/** Unknown ids, ids in the wrong slot, and missing slots fall back to the default for that slot. Never throws. */
export function normalizeSelection(s: Partial<Selection> | undefined): Selection;

// src/openings/repertoire.ts — existing exports keep their signatures and read the active selection
export function activateSelection(s: Selection): void;   // default active = DEFAULT_SELECTION
export function activeSelection(): Selection;
// lookup, bookReplies, rootPlan, RepertoireNode, BookHit: unchanged signatures

// stored
// Settings.repertoire?: Selection          SavedGame.selection?: Selection
```

Rules:
- `italian.json`, `e5.json`, `qgd.json` carry the current `repertoire.json` content verbatim: White tree and `whitePlan` → `italian` (`rootPlan`); the black `e4` root → `e5`; the black `d4` root → `qgd`. `rootPlan` for a Black opening is its root node's `plan`. `intro: []`, `chapters: []` for now (Task 6/7 fill them). If Task 1 listed failures, apply the fixes here and update the affected tests (authorised), listing each change in the report.
- Roots for the active selection: White = the `white` opening's tree; Black = the `black_e4` tree followed by the `black_d4` tree. `rootPlan('b')` stays "the first Black root's plan", as today.
- `useGame`: a new game saves `selection: normalizeSelection(settings.repertoire)` and activates it; a resumed game activates `normalizeSelection(saved.selection)` (absent = defaults, i.e. what old games were played with). Activation happens before the first coach or opponent call, at the same point `coach.setMode` is called.
- `App.tsx` activates `normalizeSelection(settings.repertoire)` on load (for the setup screen and levels).

- [ ] **Step 1: Write failing tests**
  - `registry.test.ts`: `the default selection reproduces the old repertoire` — with defaults active, `lookup`/`bookReplies` results for these histories deep-equal snapshots taken from the current implementation before the change: `[]` (both colours), `['e4','e5','Nf3','Nc6','Bc4']`, `['e4','c5']`, `['d4','d5','c4']`, `['d4','d5','Bf4']`; `rootPlan('w')` and `rootPlan('b')` equal today's strings. `normalizeSelection` cases: undefined → defaults; `{ white: 'nope' }` → default white; `{ white: 'e5' }` (wrong slot) → default white (Review Focus 4). Data validity over every opening: each tree move is legal from its parent; ids unique; slot roots correct (`white` roots are White moves; `black_e4` root is `e4`; `black_d4` root is `d4`); every text field passes `findJargon`.
  - `repertoire.test.ts`: existing tests untouched; add `activateSelection switches lookups` using a test-only second opening registered through a small test helper or, if none exists yet, by asserting that activating `DEFAULT_SELECTION` twice is idempotent and `activeSelection()` returns it (the real switch test comes in Task 5).
  - `db.test.ts`: `settings without a repertoire load`; `round-trips Settings.repertoire and SavedGame.selection`; `a backup with an unknown opening id imports` (it is normalised on use, not rejected).
  - game loop: `a new game saves the selection it started with`; `a resumed game activates its own selection, not the current setting` (Review Focus 1: saved game has `selection` A, settings say B → `activeSelection()` equals A after resume).
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run build`, `npm run e2e` — all green, no existing expectation edited (other than authorised Task 1 fixes).
- [ ] **Step 5: Commit** — `refactor: one file per opening behind a selectable repertoire`

---

### Task 3: Opening name table

**Files:** Create `scripts/build-opening-names.mjs`, `src/openings/names.json`, `src/openings/names.ts`, `src/teach/naming.ts`; Modify `README.md`; Test `tests/openings/names.test.ts`, `tests/teach/naming.test.ts`

**Interfaces — Produces:**

```ts
// src/openings/names.ts
/** Pieces, side to move, castling rights and en-passant square of a FEN (its first four fields). */
export function positionKey(fen: string): string;
export interface NamedPosition { name: string; moves: string[] }       // moves: the table's canonical SAN order
export type NameTable = Record<string, NamedPosition>;
export function loadNames(): Promise<NameTable>;                        // dynamic import of names.json, cached
export function nameAt(table: NameTable | null, fen: string): NamedPosition | null;

// src/teach/naming.ts
export function family(name: string): string;                           // text before the first ':' , trimmed
/** The name to show: the full name if it passes findJargon, else its family if that passes, else null. */
export function displayName(name: string): string | null;
export function openingNote(input: {
  familyBefore: string | null;          // family of the last name seen in the game before this move
  repertoireName: string | null;        // the repertoire node's own `name`, if the move is a named node
  table: NamedPosition | null;          // name table entry for the position after the move
  gameMoves: string[];                  // SAN history including this move
  backToRepertoire: string | null;      // the repertoire line name when the move transposes into the tree
}): string | null;
```

Rules:
- The script downloads `a.tsv` … `e.tsv` from `https://raw.githubusercontent.com/lichess-org/chess-openings/master/`, replays each `pgn` with chess.js, keeps lines of at most 16 half-moves, and writes `{ [positionKey]: { name, moves } }`; when two lines reach the same position the shorter `pgn` wins, then the first seen. Output is committed; the script is not part of the build. `README.md` gains a line crediting the Lichess chess-openings data (CC0).
- `openingNote`, first match wins. `shown = displayName(repertoireName ?? table?.name)`; if `shown` is null → null.
  1. `backToRepertoire` set → `This gets back to your {backToRepertoire} by a different move order.`
  2. `family(shown) !== familyBefore` and the table entry exists and `table.moves` differs from `gameMoves` → `This reaches the {shown} by a different move order.`
  3. `family(shown) !== familyBefore` → `This is the {shown}.`
  4. `repertoireName` set (a named variation inside the same family) → `This is the {shown}.`
  5. otherwise null.

- [ ] **Step 1: Write failing tests**
  - `names.test.ts`: `positionKey ignores move counters` (two FENs differing only in clocks → same key); after 1.e4 e5 2.Nf3 Nc6 3.Bc4, `nameAt` returns a name whose `family` is `Italian Game`; after 1.d4 d5 2.c4 e6 the family is `Queen's Gambit Declined`; `1.Nf3 d5 2.d4` and `1.d4 d5 2.Nf3` give the same entry (position-keyed); `nameAt(null, fen)` is null (Review Focus 2); the start position has no entry; no entry has more than 16 moves; `names.json` is under 400 KB.
  - `naming.test.ts`: one test per `openingNote` rule with the exact sentences above; `stays quiet inside the same family` (familyBefore `Italian Game`, table `Italian Game: Giuoco Piano`, no repertoireName → null); `displayName` falls back to the family when the full name fails `findJargon` (build the case from a real `BANNED_TERMS` entry) and to null when the family fails too; every `displayName` over the whole table passes `findJargon`.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement**, run the script, commit its output.
- [ ] **Step 4: Run** `npm test`, `npm run build` (the table must land in its own lazy chunk, not the main bundle — check the build output).
- [ ] **Step 5: Commit** — `feat: bundled opening names and naming rules`

---

### Task 4: Position-based recognition and opening notes in teaching turns

**Files:** Modify `src/openings/repertoire.ts`, `src/teach/options.ts`, `src/teach/position.ts`, `src/coach/coach.ts`, `src/ui/App.tsx`, `src/ui/TeachPanel.tsx`; Test `tests/openings/repertoire.test.ts`, `tests/teach/options.test.ts`, `tests/teach/position.test.ts`, `tests/coach/coachTeach.test.ts`, `tests/ui/TeachPanel.test.tsx`

**Interfaces:**
- Consumes: Task 2 active selection; Task 3 `NameTable`, `nameAt`, `positionKey`, `family`, `displayName`, `openingNote`.
- Produces:

```ts
// src/openings/repertoire.ts
/** Book hit by move order, else by position (first tree path in tree order, main line first). `path` is the tree's own SAN path to the node. */
export function teachLookup(userColor: Color, sanHistory: string[], fen: string): { hit: BookHit; path: string[]; transposed: boolean } | null;

// TeachOption gains:  note?: string        (rendered after the reason)
// teachOptions input gains:  names: NameTable | null;  familyBefore: string | null
// positionText input gains:  openingName: string | null
// CoachDeps gains:  names: () => NameTable | null
```

Behaviour (teaching games only; Play paths untouched):
- `teachTurn`, the teaching branch of `onUserMove`, and `teachOptions` use `teachLookup` instead of `lookup`, and `bookReplies(userColor, path)` with the tree path, so a transposed game is coached as in-repertoire from then on. Custom-start games stay out of book as today.
- `familyBefore`: walk the game's positions so far; the family of the last one that has a repertoire line name or a table entry.
- Each option gets `note = openingNote(...)` for the position after it; `backToRepertoire` is the hit's `lineName` when the position after the option is in the tree by position but `[...sanHistory, san]` is not a tree path.
- `positionText`: when the position is outside the repertoire and `openingName` is set, the sentence `This position is the {openingName}.` takes the place of the "You're in the …" sentence. `openingName` is `displayName` of the table entry for the current position, or of the last named position if the current one has none.
- `App.tsx` calls `loadNames()` once in the background and exposes the result through `names: () => table | null`; nothing waits for it.
- `TeachPanel` renders `{san} – {reason} {note}`.

- [ ] **Step 1: Write failing tests**
  - `repertoire.test.ts`: `teachLookup finds a transposed position` — as Black, history `['Nf3','d5','d4','Nf6','c4','e6']` with its FEN → `transposed: true`, `hit.lineName` `Queen's Gambit Declined`, `path` is a real tree path (first verify with the data that this position is in the `qgd` tree by another order; if it is not, choose a move order that is and state it in the test); a direct order gives `transposed: false`; an unknown position gives null.
  - `options.test.ts`: `an option that enters a named opening says so` — after 1.e4 e5 2.Nf3 Nc6 as White with the table loaded, the `Bc4` option's `note` is `This is the Italian Game.`; `no note inside the same family`; `no table, no notes` (`names: null` → every `note` undefined; Review Focus 2); `an engine option outside the repertoire gets a table name`; `an option that returns to the repertoire says so` with the exact rule-1 sentence.
  - `position.test.ts`: `names the opening outside the repertoire` → contains `This position is the`; in guide mode the text still passes `moveLeaks`.
  - `coachTeach.test.ts`: `after a transposition the turn is coached in-repertoire` — `teach.inBook` true, topic `opening`, options are the tree's moves; `play mode still looks up by move order` — the same history in play mode gives no book hit.
  - `TeachPanel.test.tsx`: the note is rendered after the reason; absent when undefined.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run build`.
- [ ] **Step 5: Commit** — `feat: opening names and transpositions in teaching suggestions`

---

### Task 5: Three new openings and "Use in my games" plumbing

**Files:** Create `src/openings/data/london.json`, `caro-kann.json`, `slav.json`; Modify `src/openings/registry.ts`, `docs/openings-engine-check.md`; Test `tests/openings/registry.test.ts`, `tests/openings/repertoire.test.ts`

**Interfaces — Produces:** openings with ids `london` (slot `white`, name `London System`), `caro-kann` (slot `black_e4`, name `Caro-Kann Defense`), `slav` (slot `black_d4`, name `Slav Defense`); `intro: []`, `chapters: []` for now.

Content rules (each tree 20–25 moves, same style and reading level as the existing files — read `italian.json` first):
- `london`: 1.d4 with the setup Bf4, e3, Nf3, c3, Bd3, Nbd2, castling; main line against 1...d5 2...Nf6; short answers to 1...Nf6 with ...g6, to ...c5, and to an early ...Bf5.
- `caro-kann`: root `e4`; 1...c6 2.d4 d5; lines for the Advance (3.e5 Bf5), the Exchange (3.exd5 cxd5) and 3.Nc3 dxe4 4.Nxe4 Bf5; short answers to 2.Nf3 and 2.Nc3.
- `slav`: root `d4`; 1...d5 2.c4 c6; main line 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5; lines for 4.e3 Bf5, the Exchange (3.cxd5 cxd5), and a short answer to the London (2.Bf4) and to 2.Nf3 without c4.
- Every user move has an `idea`; every opponent move that is followed by a user move has a `plan` (a goal, no move, no destination square); named nodes use the name the Task 3 table gives that position (family or full), or the exception is listed in the test.
- Run `node scripts/check-openings-engine.mjs` on the three files; fix any failing move by replacing it with a sound one; append the passing output to `docs/openings-engine-check.md`.

- [ ] **Step 1: Write failing tests** — extend the Task 2 data-validity tests to the three ids (they run over `OPENINGS`, so adding the files is what makes new assertions pass; add explicit ones): `openingsBySlot` returns two openings per slot, default first; `activating the London switches White lookups` — `bookReplies('w', [])` is `d4` only and `lookup('w', ['d4','d5','Bf4'])` has `lineName` `London System`; Black lookups against 1.e4 are unchanged by that switch; `every named node agrees with the name table` (family comparison, with an explicit exceptions list that must be empty or justified in a comment); `every opponent move before a user move has a plan, and no plan names a move` (`moveLeaks(plan)` is `[]`).
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Write the three files; run the engine check.**
- [ ] **Step 4: Run** `npm test`.
- [ ] **Step 5: Commit** — `feat: London, Caro-Kann and Slav openings`

---

### Task 6: Lesson state machine, progress storage, and the Italian lesson

**Files:** Create `src/teach/lesson.ts`; Modify `src/openings/data/italian.json`, `src/types.ts`, `src/storage/db.ts`; Test `tests/teach/lesson.test.ts`, `tests/openings/registry.test.ts`, `tests/storage/db.test.ts`

**Interfaces — Produces:**

```ts
// src/types.ts — ProfileData gains:
lessons?: Record<string, { done: string[]; finishedAt?: number }>;      // opening id → finished chapter ids

// src/teach/lesson.ts
export interface LessonStep {
  by: 'user' | 'opponent'; san: string; uci: string; fenBefore: string; fenAfter: string;
  prompt: string | null;      // user steps: the chapter's prompt override, else the previous opponent node's `plan`, else the opening's rootPlan
  idea: string;               // the node's `idea`
  name: string | null;        // the node's own `name`
}
export function chapterSteps(opening: Opening, chapterIndex: number): LessonStep[];
export function userColorOf(opening: Opening): Color;                    // 'w' for slot white, else 'b'
export type LessonPhase = 'intro' | 'move' | 'explain' | 'chapter_end' | 'done';
export interface LessonState {
  openingId: string; phase: LessonPhase; introIndex: number; chapterIndex: number;
  stepIndex: number;          // index into chapterSteps of the user step being asked or just explained
  tries: number;              // wrong tries on the current step
  feedback: { kind: 'wrong' | 'alternative' | 'shown'; text: string } | null;
  fen: string;                // the position to draw
}
export const WRONG = 'Not that one.';
export function startLesson(opening: Opening, done: string[]): LessonState;     // first unfinished chapter; intro first when `done` is empty; chapter 0 again when all are done
export function lessonMove(opening: Opening, s: LessonState, uci: string): LessonState;
export function lessonNext(opening: Opening, s: LessonState): LessonState;      // intro card → next card/first chapter; explain → next user step (opponent steps are played through) or chapter_end; chapter_end → next chapter or done
/** Chapter ids to mark finished given the state (the chapter just ended). */
export function finishedChapter(opening: Opening, s: LessonState): string | null;
```

Rules:
- `lessonMove` only acts in phase `move`; any other phase, an illegal uci, or a uci that needs a promotion piece and lacks one returns the same state (Review Focus 3).
- Right move → phase `explain`, `fen` after the move, `feedback: null`.
- Wrong move, first try → `tries: 1`, feedback `{ kind: 'wrong', text: WRONG + ' ' + prompt }`, `fen` unchanged.
- Wrong move that is another child of the same parent in the opening's tree → feedback kind `alternative`: `That is also playable — it is {name or 'another line of this opening'} — but this chapter follows a different line.` It counts as a try.
- Second wrong try → feedback `{ kind: 'shown', text: 'The move is {san}.' }`; the UI shows an arrow; the user must still play it.
- When a chapter starts and the first step is the opponent's (Black openings), it is already played in `fen`.
- zod: `profileSchema.lessons` optional record of `{ done: string[], finishedAt?: number }`.

Italian lesson content (in `italian.json`; four chapters, each path must exist in the tree and end on a user move):
1. `first-moves` — "The first moves": 1.e4 e5 2.Nf3 Nc6 3.Bc4.
2. `giuoco-piano` — "Against …Bc5": the tree's Giuoco Piano line to its end.
3. `two-knights` — "Against …Nf6": the Two Knights line to its end.
4. `hungarian` — "Against …Be7": the Hungarian line (extend the tree by one user move first if it currently ends on Black's move; engine-check any added move).
- `intro`: three cards — what the opening is for (fast development, aim at f7), the setup to reach (with `fen`, `arrows`, `rings`), what to watch for. Plain language; each ≤ 40 words.
- Each chapter `summary` ≤ 2 sentences.

- [ ] **Step 1: Write failing tests**
  - `lesson.test.ts` on the Italian: `starts with the intro, then chapter 1`; `a right move explains and Next asks the next user move` (opponent step played through: after Next the `fen` has Black's reply on the board); `first wrong move gives a hint and keeps the position` (text starts with `Not that one.`); `second wrong move shows the move`; `another tree move is called playable` (in chapter `giuoco-piano` at a step where the tree has a sibling user move — pick one from the data — feedback kind `alternative`); `moves are ignored outside the move phase`, `an illegal move changes nothing` (deep-equal state; Review Focus 3); `the chapter ends with chapter_end and reports its id`; `resumes at the first unfinished chapter` (`done: ['first-moves']` → chapterIndex 1, no intro); `restarts when all are done`; `the last chapter leads to done`.
  - `registry.test.ts`, for every opening with chapters: every path exists in its tree; ends on a user move; every user step has a non-empty `idea` and a non-null `prompt`; prompts pass `moveLeaks` = `[]`; intro `fen`s are valid and arrows/rings are squares; all text passes `findJargon`.
  - `db.test.ts`: `round-trips lesson progress`; `profiles without lessons load`.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement** the module and write the Italian content.
- [ ] **Step 4: Run** `npm test`.
- [ ] **Step 5: Commit** — `feat: lesson state machine and the Italian Game lesson`

---

### Task 7: Lessons for the other five openings

**Files:** Modify `src/openings/data/e5.json`, `qgd.json`, `london.json`, `caro-kann.json`, `slav.json`, `docs/openings-engine-check.md`; Test `tests/openings/registry.test.ts`

**Interfaces — Consumes:** Task 6 chapter/intro format and its data tests (which run over every opening).

Content: for each opening, three intro cards and three to five chapters of four to eight user moves, in the Italian lesson's style: chapter 1 the core idea and first moves, chapter 2 the main line, then one chapter per common reply in the tree. Every chapter path must reach the opening's named line (for `e5`: the position after 1.e4 e5 2.Nf3 Nc6; for the others the node carrying the opening's name). Extend a tree where a chapter needs moves it lacks, engine-checking every added user move and appending the result to `docs/openings-engine-check.md`.

- [ ] **Step 1: Write failing tests** — `every opening has 3 intro cards and 3 to 5 chapters`; `every chapter has 4 to 8 user moves` (the Italian `first-moves` chapter is the one allowed exception, listed explicitly); `every chapter passes through its opening's named line`; `chapter ids are unique within an opening`. The Task 6 per-chapter data tests now cover all six.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Write the content; run the engine check on changed files.**
- [ ] **Step 4: Run** `npm test`.
- [ ] **Step 5: Commit** — `feat: lessons for the remaining five openings`

---

### Task 8: Practice games

**Files:** Modify `src/opponent/selectMove.ts`, `src/openings/repertoire.ts`, `src/storage/db.ts`, `src/ui/useGame.ts`, `src/ui/GameScreen.tsx`; Test `tests/opponent/selectMove.test.ts`, `tests/ui/useGamePractice.test.tsx` (new), `tests/ui/GameScreen.test.tsx`

**Interfaces:**
- Consumes: Task 2 selection, Task 6 `chapterSteps`, `userColorOf`.
- Produces:

```ts
// src/openings/repertoire.ts
/** Opponent moves (SAN) taught by any chapter of `opening` from this position, matched by position; main-line moves flagged. */
export function chapterReplies(opening: Opening, fen: string): { san: string; main: boolean }[];

// OpponentConfig gains:  steer?: Opening     — while chapterReplies is non-empty the opponent always plays one (main weighted double); otherwise the existing logic
// SavedGame gains:  practice?: string        (opening id)
// GameView gains:   practice: string | null
// GameActions:      start(choice, mode?, practice?: string): void     — with `practice`, mode is 'teach', the colour is userColorOf(opening) whatever `choice` says, and the game's selection is the current one with that opening's slot replaced by it
```

Behaviour:
- A practice game is a teaching game in every other respect (piece 1 isolation, fade, recap).
- Label: `Teaching game · {opening name} · doesn't count toward your level`.
- Resume restores `practice`, the selection and the steering.

- [ ] **Step 1: Write failing tests**
  - `selectMove.test.ts`: `a steered opponent always plays a taught reply` — Italian, position after 1.e4, 200 seeded picks → always `e5` (never `c5`, although the tree has it); after 3.Bc4 the picks include each chapter's reply and nothing else; `off the chapter paths the opponent plays normally` (result equals the unsteered call with the same rng); `without steer, behaviour is unchanged` (existing tests untouched).
  - `useGamePractice.test.tsx`: `a practice game fixes the colour and saves its opening` (start('w', 'teach', 'caro-kann') → user is Black, saved game has `practice: 'caro-kann'`, `mode: 'teach'`, `selection.black_e4 === 'caro-kann'` while settings still say `e5`); `as Black the opponent opens with the slot's move` (1.e4 for `caro-kann`, 1.d4 for `slav`); `a reloaded practice game still steers and keeps its colour` (Review Focus 5); `a practice game does not touch the assessment` (reuse piece 1's isolation assertions); `settings.repertoire is unchanged by a practice game`.
  - `GameScreen.test.tsx`: the label with the opening's name.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run build`.
- [ ] **Step 5: Commit** — `feat: practice games that stay in the chosen opening`

---

### Task 9: Openings page and lesson screen

**Files:** Create `src/ui/OpeningsScreen.tsx`, `src/ui/LessonScreen.tsx`; Modify `src/ui/App.tsx`, `src/ui/GameScreen.tsx`, `src/ui/styles.css`; Test `tests/ui/OpeningsScreen.test.tsx`, `tests/ui/LessonScreen.test.tsx`, `tests/ui/App.test.tsx` (create if absent)

**Interfaces — Consumes:** registry, `startLesson` / `lessonMove` / `lessonNext` / `finishedChapter`, `ProfileData.lessons`, `Settings.repertoire`, `actions.start(choice, mode, practice)`.

Exact copy and behaviour:
- Tab order: `Play`, `Openings`, `My patterns`, `Settings`.
- Openings page: heading `Openings`; three groups headed `As White`, `As Black against 1.e4`, `As Black against 1.d4`; each opening row shows its name, `✓ In your games` when it is the slot's choice, `Lesson {done}/{total}`, and buttons `Lesson`, `Practice game`, and (when not the choice) `Use in my games`.
- `Use in my games` asks once, inline: `Use the {name} in your games from now on? Games in progress are not changed.` with `Yes` / `Cancel`; `Yes` saves `Settings.repertoire` and activates it only if no game is in progress (a game in progress keeps its own; the next game picks up the setting).
- `Practice game`: if a game is in progress, asks inline `This ends the game you have in progress. Start a practice game?` with `Start` / `Cancel`; then switches to the Play tab and starts it. With no game in progress it starts at once.
- Lesson screen (replaces the Openings page while open; `← Openings` returns): title `{opening name} · Lesson {n} of {total}: {chapter title}`; board oriented to the user's colour, pieces movable only in phase `move`; intro cards show `title`, `text`, the card's board with its arrows and rings, and `Next`; before a move the prompt under `Coach`; after a right move `✓ {san}.` then the idea, then `This is the {name}.` when the step has a name; feedback text as given by the state; on `shown` a green arrow for the move; `Next` in phase `explain`; at `chapter_end` the summary and `Next chapter`; at `done`: `You've finished the {name} lesson.`, a primary `Play it` (starts a practice game as above) and, when not the slot's choice, `Use in my games`.
- Opponent moves played through by `lessonNext` are shown one at a time with a 600 ms pause each, with `They play {san}: {idea}` under `Coach`; input is ignored during the pause.
- Finishing a chapter saves `profile.lessons[id].done` (and `finishedAt` when all are done) through the existing `onProfile` path. Leaving mid-chapter keeps finished chapters only.
- History arrows step back and forward through the positions of the current chapter (read-only), reusing `HistoryBar`.
- Fits 360px wide with no horizontal scroll.

- [ ] **Step 1: Write failing tests**
  - `OpeningsScreen.test.tsx`: `lists six openings in three groups with the current choices marked`; `Use in my games confirms, then saves the selection` (`onSettings` called with `repertoire.white === 'london'`); `Cancel changes nothing`; `lesson progress is shown` (`Lesson 2/4`); `Practice game asks before ending a game in progress` and `starts at once with none`.
  - `LessonScreen.test.tsx` (Italian, real state machine, fake timers for the pause): `walks the intro then asks for the first move`; `a right move shows the idea and Next`; `a wrong move shows Not that one. and keeps the board`; `a second wrong move shows the move and a green arrow`; `taps during the opponent's move are ignored` (Review Focus 3); `finishing a chapter saves progress` (`onProfile` called with `lessons.italian.done` containing `first-moves`); `the last chapter offers Play it`; `nothing is recorded in moves or themes` (profile's `moves` and `themes` deep-equal before/after).
  - `App.test.tsx`: `the Openings tab shows between Play and My patterns`; `a settings repertoire with an unknown id still renders the page` (Review Focus 4).
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.** Take a 360×740 screenshot of the Openings page and of a lesson step (scratchpad directory, not the repo) and check them.
- [ ] **Step 4: Run** `npm test`, `npm run build`, `npm run e2e`.
- [ ] **Step 5: Commit** — `feat: Openings page and lessons`

---

### Task 10: End-to-end and final check

**Files:** Create `e2e/openings.spec.ts`

- [ ] **Step 1: Write the e2e tests** (conventions of `e2e/teach.spec.ts`)
  - `runs a lesson chapter and plays it` — open `Openings`, open the Italian Game lesson, step through the intro, play one deliberately wrong move (`Not that one.` appears, board unchanged), then play chapter 1's moves correctly, see `Next chapter`; reload → the page shows `Lesson 1/4`.
  - `a practice game stays in the opening` — start the Italian Game practice game: the label contains `Italian Game`; play the first option each turn for three turns; after Black's first move the board shows a pawn on e5 (the opponent steered); at some turn an option's text contains `This is the Italian Game.`
  - `switching repertoire changes the next game` — `Use in my games` on the London System, `Yes`; start a `Play to learn` game as White: the first `Good options` list contains `d4` and not `e4`.
  - `fits a 360px screen` on the Openings page and a lesson step.
- [ ] **Step 2: Run** `npm run e2e` — new and existing tests pass.
- [ ] **Step 3: Full check** — `npm test`, `npm run build` (warning-free), `npm run e2e`.
- [ ] **Step 4: Commit** — `test: end-to-end openings, lessons and practice games`
