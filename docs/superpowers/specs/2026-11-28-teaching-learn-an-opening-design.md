# Teaching mode, piece 2: Learn an opening — design

Date: 2026-11-28. Status: awaiting the user's approval.
Builds on piece 1 (`2026-11-28-teaching-play-to-learn-design.md`), which is live.

## Intent and why

The user (about 255 bullet / 350 rapid, strongest in endgames) wants to learn openings the way a
Lichess study teaches them, and then use them at once in a real game. Their complaint about Lichess
lessons is that the moves are scripted and never meet a real opponent. So: a lesson on an opening's
fundamentals, followed directly by a Play-to-learn game in which the computer goes into that opening
and then plays its own moves.

Two additions from the conversation:

- The user chose a **wider menu** of openings, where picking one also changes the repertoire used
  by Play mode.
- A sidenote for Play to learn: when the coach suggests a move in the opening, it should say which
  opening the move belongs to, and say so when a move transposes into another opening or back into
  a known line. The purpose is teaching.

## Goals

1. An **Openings** page listing the menu by slot, with lesson progress and the current choice.
2. A **lesson** per opening: a short fundamentals introduction, then chapters in which the user
   plays their side's moves on the board with the coach explaining each one.
3. A **practice game**: a Play-to-learn game in which the opponent deliberately plays into the
   chosen opening, varying among the replies the lesson taught.
4. **Choosing a repertoire**: one opening per slot, used by Play mode, Play to learn and the
   opponent's book.
5. **Opening names in teaching suggestions**: each shown option says the opening it enters or
   belongs to, and flags transpositions.

## Non-goals

- "Work on this" from Patterns, and Chess.com import (pieces 3 and 4).
- Openings beyond the six below, or user-authored openings.
- Changing how Play mode recognises openings (it stays move-order based; see Constraints).
- Spaced repetition or scheduled review of lessons.

## Anti-goals

- A lesson or practice game affecting the Play-mode assessment.
- Lesson text and in-game coaching disagreeing about a move.
- Teaching any move the engine rates as a mistake, or any statement not backed by the opening data,
  chess.js, the engine, or the bundled name table.
- Jargon. Text stays at the level set in earlier rounds; every string passes `findJargon`.
- Losing saved games, profile or progress when the repertoire format changes.

## Constraints

- Existing truth rule; everything works offline; phone-first.
- Play mode's behaviour is unchanged except that its repertoire can now be a different opening.
  With the default selection (the three current openings) Play mode behaves exactly as today and
  its existing tests pass unchanged.
- Piece 1's fade rule stands: positions in the repertoire are always in *show*, including in
  practice games.
- Old data keeps loading; new stored fields are optional.

## Approaches

- **A. Lessons are paths through the same opening tree the coach uses (chosen).** One data file per
  opening holds the tree (moves, ideas, plans), an introduction, and chapters that name lines
  through the tree. Lesson, Play-to-learn options and real games read the same data. Content is
  authored and machine-checked.
- **B. Generate lessons from the tree with no authored content.** Cheapest, but a bare move drill
  with no fundamentals.
- **C. Claude writes lessons at runtime.** Richest text, but fails offline and breaks the truth rule.

The user left technical choices to the builder; A is the builder's call.

## The menu (accepted by the user)

| Slot | Choices |
|---|---|
| As White | Italian Game (current), London System |
| As Black against 1.e4 | 1...e5 (current), Caro-Kann |
| As Black against 1.d4 | Queen's Gambit Declined (current), Slav |

Six openings, six lessons. Default selection: the three current ones.

## What the user sees

### Openings page (new tab, after Play)

```
Openings
AS WHITE
 Italian Game            ✓ In your games     Lesson 4/4
   [Lesson] [Practice game]
 London System                               Lesson 0/4
   [Lesson] [Practice game] [Use in my games]
AS BLACK AGAINST 1.e4
 ...
```

- **Lesson** opens the lesson where the user left off (or restarts a finished one).
- **Practice game** starts a Play-to-learn game in that opening. It is available before the lesson
  is finished *(builder's call)*.
- **Use in my games** makes that opening the slot's choice for Play mode and Play to learn. It is a
  plain switch, allowed at any time, with one confirmation line saying what changes. It never
  touches a game in progress.

### Lesson (accepted by the user in outline)

```
Italian Game · Lesson 2 of 4: the main line
Coach: Black has brought the knight to c6. Now bring your
bishop to its best square, aiming at f7.
        [ board — you play the move ]
✓ Bc4. This is the Italian Game. The bishop aims at f7,
  the weakest square near Black's king.            [Next]
```

- **Introduction**: two to four cards on the fundamentals — what the opening is trying to do, the
  setup it aims for (shown on the board with arrows or ringed squares), and what to watch out for.
- **Chapters**: the core idea and first moves; the main line; then one chapter per common reply.
  Three to five chapters per opening, four to eight user moves each.
- The opponent's moves play themselves. Before each user move the coach gives the goal (the tree's
  `plan` text, or a chapter-specific prompt). The user plays the move on the board.
- **Right move**: a tick, the move's `idea`, and the opening's name when the move enters a named
  line. **Next** continues.
- **Wrong move**: "Not that one." and a hint; the piece goes back. After a second wrong try the
  move is shown with an arrow. If the wrong move is another move from the same opening's tree, the
  coach says so ("That is also playable — it is the … — but this chapter follows …").
  *(builder's call on the two-try rule)*
- A chapter ends with a two-line summary and **Next chapter**. The last chapter ends with
  **Play it**, which starts a practice game, and offers **Use in my games** if it is not already
  the slot's choice.
- Progress (chapters finished) is saved per opening. Lessons can be left and resumed. History
  arrows step back through the chapter's moves.
- Nothing in a lesson is recorded in the assessment or in Patterns.

### Practice game

- A teaching game (piece 1) with the user's colour fixed by the slot, labelled with the opening:
  "Teaching game · Italian Game · doesn't count toward your level".
- **Steering follows the lesson's chapters, not the whole tree** *(builder's call)*. The "taught
  replies" are the opponent moves on any chapter path of that opening. While the position is on a
  chapter path, the opponent always plays a taught reply, chosen at random (main line weighted
  double, as today). So an Italian Game practice game never becomes a Sicilian on move 1; the
  tree's short answers to sidelines stay for ordinary games. As Black, the opponent's first move
  is the slot's (1.e4 or 1.d4). Once off the chapter paths the opponent plays at its normal
  strength. Every opening's chapters must therefore reach its named line; a test checks it.
- The game uses the practised opening as its repertoire for the whole game, whether or not it is
  the user's current choice, and keeps it after a reload.
- Counted and recorded exactly like any other teaching game.

### Opening names in Play-to-learn suggestions (the sidenote)

For each shown option, in any teaching game, while a name is known:

- **Enters or continues a named opening**: when the position after the move has a name that
  differs from the current position's name, the option says so: "This is the Italian Game."
- **Stays within the same named opening**: nothing is added (no repetition every move).
- **Transposes into the user's repertoire**: when the position after the move is a position in the
  repertoire tree but the game's move order is not a path in the tree: "This gets back to your
  Queen's Gambit Declined by a different move order."
- **Transposes between named openings**: when the bundled table names the resulting position after
  a different canonical move order than the game's: "This reaches the … by a different move order."

**How names are compared** *(builder's call)*: an opening's family is the part of its name before
any colon ("Italian Game: Giuoco Piano" → "Italian Game"). A note appears when the family changes,
or when the move enters a variation that the repertoire data itself names. A position with no name
of its own inherits the last name seen in the game. Repertoire names win over table names for the
same position. A table name that fails the jargon check is cut back to its family; if that fails
too, no name is shown.

**How far position-based recognition reaches** *(builder's call)*: in teaching games (and only
there), the coach's book lookup, the options, the "opening" topic, the plan and the after-move idea
all go by the position, so after a transposition into the repertoire the following turns are
coached as in-repertoire turns. When one position sits on two tree paths, the first in tree order
(main line first) is used. Practice-game steering also goes by position. The opponent's book in
ordinary games, and everything in Play mode, stay move-order based as today.

After a transposition into the repertoire, the following turns are coached as in-repertoire turns
(book options, ideas, plan). The "position" text likewise names the opening from the table when the
position is outside the repertoire ("This position is the Scotch Game."). Names come from the
repertoire data first, then the bundled table. No name is ever guessed.

## Data

### Openings

One file per opening *(builder's call on layout)*, each with: `id`, `name`, `slot`
(`white` | `black_e4` | `black_d4`), the tree in today's `RepertoireNode` format (san, name, idea,
plan, main, children), the root plan, `intro` cards, and `chapters`. A chapter is a title, a path
of SAN moves through the tree, optional per-move prompt overrides, and a summary.

The current `repertoire.json` content is carried over unchanged into the three current openings, so
the default selection reproduces today's behaviour exactly. Each new opening's tree is about the
size of a current one (20–25 moves) and includes short answers to the common sidelines, as the
current ones do.

### Selection

`Settings.repertoire?: { white, black_e4, black_d4 }` (opening ids; absent = the defaults).
A game saves the selection it started with, and the coach, options and opponent use the game's
selection, so switching mid-game never changes a game in progress.

### Lesson progress

Stored in the profile: per opening, the chapters finished and when. Optional; old profiles load.

### Opening names

A bundled table from position to name, generated once by a script from the Lichess
`chess-openings` data set (CC0) and committed. Keyed by the position only (pieces, side to move,
castling rights, en passant), limited to the first 16 half-moves to bound size, loaded on demand.
Each entry keeps its canonical move order so a different route can be detected. Attribution in the
README.

## Content rules and checks

- Every tree move is legal from its parent; every chapter path exists in its tree; every user move
  in a chapter has an `idea`; every opponent move before a user move has a `plan` or a prompt.
- Names in the trees agree with the bundled table for the same position, or the difference is a
  deliberate, listed exception.
- A one-off engine check, run when content is written and recorded in the repo: no user move in any
  tree loses more than the app's mistake threshold against the engine's best at the analysis depth
  the app uses. Any exception is fixed, not waived. This applies to the three current openings
  too: the check runs on them first, and if a current move fails, "never teach a mistake" wins over
  "carried over unchanged" — the move is corrected, the affected tests are updated, and the change
  is reported to the user.
- All text passes `findJargon`. `plan` and prompt text name a goal, not a move or destination
  square, as today — except inside a lesson after a second wrong try, where the move is shown.

## Keeping it out of the assessment

Lessons record nothing. Practice games are teaching games and follow piece 1's isolation rules
unchanged. Switching repertoire does not reset coaching levels or Patterns.

## Structure *(builder's call)*

- `src/openings/`: the opening files, a registry (by id and slot), the selection-aware lookup that
  replaces the single global tree, a position index for transposition detection, and the name table
  loader.
- `src/teach/`: lesson stepping as a pure state machine (current chapter, step, tries, outcome),
  and the option naming/transposition notes.
- `src/ui/`: Openings page, lesson screen (reusing the board, history bar and arrow support), and
  the practice-game entry point into the existing teaching game.
- The opponent's book takes a "steer" flag for practice games.

## Testing

- Data checks above, as unit tests over every opening file.
- Default selection: every existing Play-mode and piece-1 test passes unchanged.
- Selection: switching a slot changes lookups for new games only; a saved game keeps its own.
- Lesson state machine: right move, wrong move, second wrong move, alternative tree move, chapter
  end, resume, restart.
- Practice game: opponent stays in the tree while it can; colour fixed; label; isolation as piece 1.
- Naming: enters a named opening, stays silent within one, transposition into the repertoire,
  transposition by table, unknown position says nothing.
- Storage: old settings/profile/games/backups load; new fields round-trip.
- e2e: open Openings, run a lesson chapter including one wrong move, Play it, see the opponent
  follow the opening, see an option carry an opening name.

## Left to the builder

Exact lesson and card wording, the chapter lists per opening, file layout, field names, the page's
layout and styling, and the order in which the parts are built. The suggested build order is:
selection-aware openings and the name table first (the sidenote ships with them), then the three
new openings, then lessons and practice games.
