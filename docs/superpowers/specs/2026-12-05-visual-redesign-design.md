# Visual redesign — design

Date: 2026-12-05. Status: awaiting the user's approval.

## Intent and why

The app works but looks plain: grey page, white cards, text tabs, system font. The user wants "a
modern look and feel like a professional app" and named Duolingo as the example. What they take
from it, confirmed in conversation: a friendly, bold look; big rounded buttons that feel pressable;
bright colour; icons in a bottom bar; progress you can see; small celebrations for getting things
right.

The user picked from three mock-ups: **A · Daylight** as the default look and **B · Night** as dark
mode. The mock-ups are the visual reference for this work:

- `docs/superpowers/specs/assets/redesign-a-daylight.png` and `.html`
- `docs/superpowers/specs/assets/redesign-b-night.png` and `.html`

They show the teaching screen only; this document extends the same language to every screen.

## Goals

- Every screen restyled in the chosen look, in a light and a dark theme.
- Navigation moves to a bottom bar with icons.
- Visible progress for lessons, and small celebrations for correct moves and finished chapters.
- A theme setting: Light, Dark, or Match my phone.
- Still fast, offline-capable and comfortable at 360px wide.

## Non-goals

- Any change to wording, coaching behaviour, game logic, lesson content or features.
- New piece artwork (the standard pieces stay).
- Sounds or haptics.
- Any new feature other than the evaluation bar described below.
- A mascot, streaks, points, leagues or other game mechanics.
- Tablet or desktop layouts beyond "does not break".

## Anti-goals

- Copying Duolingo's identity: no owl or mascot, not its green, not its artwork or its exact
  component look. The feel is the reference, not the brand.
- A redesign that changes what any control does, hides information the old screen showed, or
  breaks an existing behavioural test.
- Text that is harder to read: every text/background pair meets WCAG AA contrast (4.5:1 for body
  text, 3:1 for large text and for the edges of controls) in both themes.
- Motion that cannot be turned off, or that delays input.
- Warning states that stop looking like warnings.

## Constraints

- No UI component library. Plain CSS with custom properties, as today, plus small React components.
- The font is bundled (self-hosted) and precached so the app looks the same offline. One family.
- All existing tests keep passing. Tests that select by visible text or role should not need to
  change; tests that depend on a class name or DOM structure may be updated only where the
  structure legitimately changes (for example the navigation moving), and each such change is
  listed in the task report.
- The semantic meaning of colours on the board is fixed: green = suggestion, red = threat or
  refutation, blue = last move, red king square = check.
- Old saved settings keep loading; the new theme field is optional.

## Approaches

- **A. Design tokens plus a few shared components (chosen).** Colours, radii, shadows, spacing and
  type sizes are named CSS custom properties with a light and a dark set; each screen is restyled
  to use them; a handful of shared components carry the recurring shapes.
- **B. A component library.** Faster to start, but imposes its own look and download weight.
- **C. Rewrite the screens.** Most freedom, but risks the tested behaviour for no gain.

The user left technical choices to the builder; A is the builder's call.

## The design language

Decided by the user through the mock-ups unless marked *(builder's call)*.

### Colour

Token values start from the mock-ups (see the `.html` files' theme objects) and are adjusted only
where needed to meet the contrast rule.

| Token | Light (Daylight) | Dark (Night) |
|---|---|---|
| page background | `#f4f7fb` | `#101626` |
| card | `#ffffff` | `#1b2338` |
| text | `#1f2a44` | `#eef2ff` |
| muted text | `#6b7896` | `#9aa6c7` |
| line / card border | `#e3e9f3` | `#2a3554` |
| primary | `#2f6bff` | `#8b6cff` |
| primary edge (the "pressable" underside) | `#1f4fd0` | `#6547d8` |
| accent | `#ffc233` | `#3ee6b0` |
| good | `#18b26b` | `#3ee6b0` |
| chip background / text | `#e8efff` / `#2f6bff` | `#2a2f5a` / `#b9a8ff` |
| board light / dark squares | `#eef3e2` / `#6fae8f` | `#dfe6f7` / `#6f86c9` |

Warning colours *(builder's call, within "still look like warnings")*: a blunder uses a red family
and a mistake an amber family, each with a background, border and text token per theme.

### Shape and type

- One rounded, friendly typeface (the mock-ups use Nunito; it is open-licensed). Weights 400, 600,
  700, 800 only.
- Cards: 20px radius, 2px border, no drop shadow.
- Buttons: 16px radius, bold label, a solid 4–5px "edge" beneath in the edge colour. On press the
  button moves down by the edge height and the edge disappears. Primary (filled), secondary
  (card-coloured with border), and danger variants.
- Chips: fully rounded, bold, small.
- Minimum touch target 44×44px.

### Shared components *(builder's call on names and structure)*

Bottom navigation bar; button; chip; card; progress bar; coach bubble (avatar + speech bubble);
option tile (move tile + reason + optional tag + optional round Watch button); app header.

## Screens

Every screen keeps its content and controls; what changes is listed.

- **App shell.** A header with the knight mark and "Chess Coach". Navigation moves to a fixed
  bottom bar with four icon+label items: Play, Openings, Patterns, Settings. The current tab has
  the chip-coloured pill behind its icon. The label "My patterns" becomes "Patterns" in the bar
  only; the page heading stays. Content has bottom padding so nothing hides behind the bar, and the
  bar respects the phone's bottom safe area.
- **Starting a game.** Two large tiles, "Play" and "Play to learn", each with an icon and its
  one-line description, replacing the radio buttons; then the colour choice (White, Black, Random)
  as three buttons. Same options and defaults as today.
- **Game and teaching screens.** As in the mock-ups: the opening or mode shown as chips under the
  header; rounded board; the coach's text in a bubble next to a knight avatar; "Good options" as
  option tiles with the opening note as a tag; the Watch control as a round button on the tile.
  "Your last move", questions, nudge, hints, the clock, history arrows and Resign keep their
  behaviour and are restyled. The status line ("Your move.") stays.
- **Mistake card.** Same content and buttons. A blunder is red-toned and a mistake amber-toned,
  with a clear heading; "Take it back" is the primary button when it is the recommendation, "Play
  on" when that is.
- **Recap.** A card with the result as a large heading and the three recap lines as rows.
- **Openings.** Each opening is a card row with its name, "In your games" as a chip, and a
  **progress bar** with "2 of 4 chapters" beneath, replacing "Lesson 2/4". Buttons restyled;
  the inline confirmations become a small in-card panel.
- **Lesson.** A progress bar across the top that fills by chapter steps; intro cards as full
  cards with the board; the coach bubble for prompts and "They play" lines; feedback in a tinted
  panel (amber for "Not that one", green for the tick). Chapter end and lesson end as a
  celebration card.
- **Patterns.** Each pattern as a card with its count as a chip; examples as a tidy list.
- **Settings.** Grouped into cards (Coach, Game, Appearance, Data). New **Appearance** group with
  the theme choice.
- **Update bar and error screen.** Restyled; the update bar sits above the bottom navigation.
- **Promotion picker and Watch player.** Restyled; same controls.

## Settled details *(builder's calls, made after a reviewer's questions)*

- **Opening chip.** The opening-name chip is shown only in practice games, where the screen already
  knows the opening. Its one-line label ("Teaching game · {name} · doesn't count toward your level")
  becomes the chip with the name plus the line "Teaching game · doesn't count toward your level"
  beneath. Other teaching games show that line without a chip. Play games get no mode chip. The
  chip and line sit at the top of the game screen, not in the app header, so no state moves up.
  No new data flows from the coach.
- **Headings stay.** The mock-up's single bubble is a simplification. The section labels ("Computer
  played", "The position", "Good options", "Your last move", "Now", and Play mode's "Coach · level"
  header) remain as small labels, and the collapsible sections keep working. The bubble wraps the
  coach's text for the current position; nothing the old screens showed is dropped.
- **Start tiles.** The "Play to learn" tile always shows its existing note. The "Play" tile gets one
  new line, the only new sentence in this work: "A normal game. It counts toward your level."
- **Allowed text changes, and their tests.** Exactly four visible-text changes are part of this
  design, and tests asserting the old text are updated and listed: the bar label "Patterns" (was
  "My patterns"); "{n} of {m} chapters" (was "Lesson {n}/{m}"); the practice label split above;
  the "Play" tile's new line and the teaching note being always visible.
- **Lesson progress bar.** It measures the whole lesson: user moves completed in finished chapters
  plus those completed in the current chapter, out of all user moves in all chapters. Intro cards
  do not count. A resumed lesson starts pre-filled.
- **Bundle budget.** Measured gzipped, on the app's own script chunk (not the vendor chunk).

## Evaluation bar (added at the user's request)

A new optional feature built with the redesign, because it lives on the game screen.

- **Setting.** `Settings.evalBar?: boolean`, off by default, labelled "Evaluation bar", next to
  attack lines in Settings.
- **Where and what (revised 2026-12-05 after the user saw the first version, which read as a
  progress bar).** A two-tone bar in the Chess.com / Lichess convention: always fully filled, part
  white and part black, the split moving toward whoever is ahead (even = half and half). It is a
  slim vertical strip along the left edge of the board, the same height as the board, with the
  user's colour at the bottom; the board narrows by the strip's width (about 12px including the
  gap) only while the bar is on. The white and black parts are fixed colours with a thin outline so
  both stay visible in the light and dark themes. The split animates (off under reduced motion).
  A small, muted, plain-language label sits under the board and names the colours, never "you" or
  "they" and never a bare number: "Even", "White is a little ahead", "White is ahead", "White is
  winning" and the same for Black; with a forced mate, "White can force checkmate in 3".
  *(Thresholds, builder's call: under 0.8 pawns even, to 3 a little ahead, to 9 ahead, beyond
  winning — calibrated so that being one piece down reads "ahead", not "winning".)*
- **Source.** The evaluation the coach's engine already computes for each position; no extra
  engine search and no added waiting. While a position is still being analysed the bar keeps its
  last value, dimmed. If the engine gives nothing, the bar shows no value rather than a guess.
- **Where it shows.** Play games, Play to learn and practice games, including when stepping back
  through the move history (the value for the viewed position when it is known). Not in lessons.
- **Counts as help in Play mode (the user's decision).** Exactly like attack lines: a Play-mode
  move made from a position where the bar was displayed is recorded as helped, even if the bar
  was switched off again before moving; the game saves how many moves were made with it; and at
  game end the coach suggests turning it off under the same rule that already suggests turning
  attack lines off (three recent finished games played mostly with it on and without big
  threat-type mistakes). Teaching games are unaffected.
- **Truth.** The bar and label state only what the engine reported. Mate labels appear only for an
  engine-reported forced mate.
- **Tests.** Label thresholds and mate wording; the bar is absent when the setting is off and in
  lessons; a Play move with the bar on is recorded as helped and one with it off is not; teaching
  games are untouched; the turn-it-off suggestion; old settings and games load.

## Theme setting

`Settings.theme?: 'light' | 'dark' | 'system'` (absent = `system`). `system` follows the phone's
setting and reacts when it changes. The choice applies before first paint to avoid a flash of the
wrong theme *(builder's call on mechanism)*. The PWA's theme colour (the phone's status bar)
follows the active theme where the platform allows; the manifest's colours match the light theme.

## Motion and celebrations *(builder's call on exact timings)*

- Button press: the edge collapse, about 80 ms.
- Correct move in a lesson and a good move in a game: the tick scales in ("pops"), about 250 ms.
- Chapter finished and lesson finished: a short burst of coloured pieces (CSS only, about 1 s),
  larger for a finished lesson.
- Progress bars animate to their new value.
- All of the above are disabled under `prefers-reduced-motion: reduce`, leaving the end state.
- No animation blocks input or delays the existing 600 ms lesson pacing.

## Board

Square colours per theme as in the table. Rounded corners with the squares clipped. Last-move,
check, ring and selection highlights are re-tinted so they stay visible on both square colours in
both themes. Arrow colours keep their meanings; the exact hues may shift to suit each theme.
Coordinates stay.

## Quality bar and how it is checked

- Contrast: a test computes the contrast ratio of every text/background token pair used, in both
  themes, against the AA thresholds.
- No horizontal scroll at 360px on every screen (existing e2e checks extended to the restyled
  screens in both themes).
- Screenshots of every screen in both themes are produced by a script and reviewed by eye before
  the work is called done; the same script serves as a visual record.
- Bundle: the font adds no more than about 120 KB of precached files; the main script does not
  grow by more than about 15 KB.
- All existing unit and e2e tests pass, with any structural test updates listed.

## Structure *(builder's call)*

- `src/ui/theme/`: tokens (CSS), theme application and the `system` listener, the bundled font.
- `src/ui/components/`: the shared components.
- `src/ui/styles.css` is split by screen or component where that keeps files focused.
- Board colours and arrow hues are read from the active theme rather than hard-coded.

## Left to the builder

Exact spacing scale, icon drawings (simple line icons in the mock-ups' style), warning hues, the
celebration's look, file layout, and the order of work. Suggested order: tokens, font, theme
setting and app shell first (the whole app changes colour and navigation at once), then screens
one by one, then motion, then the screenshot review.
