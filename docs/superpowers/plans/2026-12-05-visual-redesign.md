# Visual Redesign and Evaluation Bar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle every screen in the chosen "Daylight" look with a "Night" dark theme, move navigation to a bottom icon bar, add progress bars and small celebrations, and add an optional evaluation bar that counts as help in Play mode.

**Architecture:** Design tokens as CSS custom properties with a light and a dark set, switched by a `data-theme` attribute on the root element; a bundled font; a few shared presentational components; then each screen restyled against the tokens with its behaviour untouched. The evaluation bar reads the coach's existing analysis and mirrors the attack-lines "helped" bookkeeping.

**Tech Stack:** React 19, TypeScript strict, plain CSS, Vitest + Testing Library, Playwright. One new dev/runtime asset dependency: `@fontsource/nunito` (self-hosted font files). No UI library.

**Spec:** `docs/superpowers/specs/2026-12-05-visual-redesign-design.md` — read it first. Visual reference: `docs/superpowers/specs/assets/redesign-a-daylight.png` / `.html` and `redesign-b-night.png` / `.html` (the `.html` files hold the exact CSS the mock-ups used).

## Global Constraints

- No change to wording, coaching behaviour, game logic, lesson content or features, except the evaluation bar and exactly these four visible-text changes: bar label `Patterns` (was `My patterns`; the page heading stays); lesson progress `{n} of {m} chapters` (was `Lesson {n}/{m}`); a practice game shows the opening name as a chip with the line `Teaching game · doesn't count toward your level` beneath (was one label); the `Play` tile's new line `A normal game. It counts toward your level.` with the teaching note always visible on its tile.
- Tests that select by visible text or role must not need to change, apart from the four text changes above. Tests that depend on a class name or DOM structure may change only where the structure legitimately changes; every changed existing test is listed in the task report with the reason.
- Not Duolingo's identity: no mascot, not its green, not its artwork.
- Contrast: every text/background token pair meets WCAG AA (4.5:1 body text; 3:1 large text and control edges) in both themes.
- Board colour meanings are fixed: green = suggestion, red = threat or refutation, blue = last move, red king square = check.
- Section labels and collapsible sections on the coach panels stay; nothing a screen showed before is dropped.
- All motion is disabled under `prefers-reduced-motion: reduce` and never blocks input or changes the lesson's 600 ms pacing.
- Font bundled and precached (≤ about 120 KB of font files); the app's own script chunk grows by ≤ about 15 KB gzipped.
- Minimum touch target 44×44 px; no horizontal scroll at 360 px on any screen.
- Old saved settings and games keep loading; new stored fields are optional.
- Evaluation bar truth rule: bar and label state only what the engine reported; no value is guessed.
- Commands: `npx vitest run <file>`, `npm test`, `npm run build` (warning-free), `npm run e2e` (never `playwright install`).
- Commit after each task; end every commit message with the two trailer lines of the latest commit on this branch (`git log -1`). Never name an AI model elsewhere in the repo.

## Review Focus

1. Theme set to Dark (or the phone in dark mode) and the app reloaded → no flash of the light theme; the status-bar colour matches.
2. The phone's large-text setting or a long opening name / long coach sentence → text wraps inside cards, option tiles and the bottom bar; nothing is clipped or overlaps.
3. The bottom bar on a phone with a gesture area, with the update bar or a mistake card open → nothing important is hidden behind the bar; the last control on every screen can be scrolled into view.
4. Evaluation bar when the engine is slow, fails, or the position is mate/stalemate → shows the last value dimmed, or nothing, never a wrong side or a stale label presented as current.
5. Evaluation bar switched on mid-decision, then off before moving → that Play move is still recorded as helped; a teaching game records nothing either way.

Each is pinned by a named test or check in the owning task.

## File Structure

| File | Responsibility |
|---|---|
| `src/ui/theme/tokens.css` (create) | all design tokens, light and dark sets |
| `src/ui/theme/base.css` (create) | font faces, reset, typography, shared element styles (button, card, chip) |
| `src/ui/theme/theme.ts` (create) | `Theme`, `resolveTheme`, `applyTheme`, system listener |
| `src/ui/theme/boardColors.ts` (create) | board square, highlight and arrow colours per theme |
| `src/ui/components/{BottomNav,Icon,ProgressBar,CoachBubble,OptionTile,Celebration,EvalBar}.tsx` (create) | shared presentational components |
| `src/ui/styles.css` (modify, shrink) | screen-specific layout only, using tokens |
| `src/coach/evalLabel.ts` (create) | evaluation → bar fraction and plain label |
| `src/profile/evalBar.ts` (create) | "turn the evaluation bar off" suggestion |
| `src/coach/coach.ts`, `src/ui/useGame.ts`, `src/storage/db.ts` (modify) | expose the evaluation; helped bookkeeping; settings fields |
| `src/ui/*.tsx` (modify) | each screen restyled |
| `index.html`, `vite.config.ts` (modify) | pre-paint theme script, manifest colours |
| `scripts/screenshots.mjs` (create) | screenshots of every screen in both themes |
| `tests/ui/theme/*.test.ts`, `tests/ui/components/*.test.tsx`, `tests/coach/evalLabel.test.ts`, `tests/profile/evalBar.test.ts`, `e2e/redesign.spec.ts` (create) | tests |

---

### Task 1: Tokens, font, theme setting and base styles

**Files:** Create `src/ui/theme/tokens.css`, `base.css`, `theme.ts`, `boardColors.ts`; Modify `src/ui/styles.css`, `src/main.tsx`, `index.html`, `vite.config.ts`, `src/storage/db.ts`, `src/ui/SettingsScreen.tsx`, `src/ui/App.tsx`, `src/ui/GameScreen.tsx` (board colours only), `package.json`; Test `tests/ui/theme/theme.test.ts`, `tests/ui/theme/contrast.test.ts`, `tests/storage/db.test.ts`, `tests/ui/SettingsScreen.test.tsx`

**Interfaces — Produces:**

```ts
// src/storage/db.ts — Settings gains:  theme?: Theme;        (absent = 'system')
// src/ui/theme/theme.ts
export type Theme = 'light' | 'dark' | 'system';
export function resolveTheme(theme: Theme | undefined, systemDark: boolean): 'light' | 'dark';
/** Sets data-theme on <html>, the theme-color meta, and mirrors the choice to localStorage key 'chess-coach-theme' for the pre-paint script. */
export function applyTheme(theme: Theme | undefined): void;
/** Re-applies when the phone's setting changes while theme is 'system'. Returns an unsubscribe. */
export function watchSystemTheme(getTheme: () => Theme | undefined): () => void;
// src/ui/theme/boardColors.ts
export interface BoardColors { light: string; dark: string; lastMove: string; check: string; ring: string; selected: string; arrows: { green: string; red: string; blue: string } }
export function boardColors(mode: 'light' | 'dark'): BoardColors;
```

Token names (CSS custom properties on `:root`, overridden under `:root[data-theme="dark"]`): `--bg`, `--card`, `--text`, `--muted`, `--line`, `--primary`, `--primary-edge`, `--on-primary`, `--accent`, `--good`, `--chip-bg`, `--chip-text`, `--btn2`, `--btn2-edge`, `--danger`, `--danger-edge`, `--warn-bg`, `--warn-line`, `--warn-text`, `--bad-bg`, `--bad-line`, `--bad-text`, `--good-bg`, `--good-text`, `--radius-card: 20px`, `--radius-btn: 16px`, `--edge: 4px`, `--font: "Nunito", system-ui, sans-serif`. Light and dark values from the spec's colour table; the rest chosen to meet the contrast rule. Keep the old token names that existing CSS uses as aliases until Task 3–6 remove their uses (delete each alias when its last use goes).

Behaviour:
- Font: `@fontsource/nunito` weights 400, 600, 700, 800, latin subset only, imported from `base.css`; confirm the files are in the service worker precache and total ≤ 120 KB.
- `index.html`: a tiny inline script before first paint that reads `localStorage['chess-coach-theme']` and the system setting and sets `data-theme` and the `theme-color` meta (Review Focus 1). `vite.config.ts` manifest: `theme_color` `#2f6bff`, `background_color` `#f4f7fb`.
- `App.tsx` calls `applyTheme(settings.theme)` when settings load or change and installs `watchSystemTheme`.
- Settings: a new group headed `Appearance` with a three-way choice labelled `Theme`: `Light`, `Dark`, `Match my phone` (default selected when the field is absent).
- Base styles for `button`, `.primary`, `.card`, `.muted` and form controls take the new shape language (pressable edge, radii) so every screen changes at once; `GameScreen` reads square, highlight and arrow colours from `boardColors(mode)` instead of constants, and the board gets rounded, clipped corners.

- [ ] **Step 1: Write failing tests**
  - `theme.test.ts`: `resolveTheme` — `('light', true) → 'light'`, `('dark', false) → 'dark'`, `('system', true) → 'dark'`, `(undefined, false) → 'light'`; `applyTheme('dark')` sets `document.documentElement.dataset.theme === 'dark'`, the `theme-color` meta content to the dark `--bg` value, and `localStorage['chess-coach-theme'] === 'dark'`; `watchSystemTheme` re-applies on a `matchMedia` change only when the theme is `system` (mock `matchMedia`).
  - `contrast.test.ts`: parse `tokens.css` (both sets) and assert contrast ratios with a small WCAG helper in the test: `--text` on `--bg` and on `--card` ≥ 4.5; `--muted` on `--bg` and `--card` ≥ 4.5; `--on-primary` on `--primary` ≥ 4.5; `--chip-text` on `--chip-bg` ≥ 4.5; `--warn-text` on `--warn-bg`, `--bad-text` on `--bad-bg`, `--good-text` on `--good-bg` ≥ 4.5; `--primary` on `--bg` ≥ 3; `--line` is exempt (decorative). If a spec colour fails, adjust the token minimally and say so in the report.
  - `db.test.ts`: `settings without a theme load`; `round-trips Settings.theme`; `rejects theme: 'blue'` on import.
  - `SettingsScreen.test.tsx`: `the Appearance group offers Light, Dark and Match my phone, with Match my phone selected by default`; choosing `Dark` calls `onSettings` with `theme: 'dark'`.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run build` (report font file sizes and the app chunk's gzip size before/after), `npm run e2e`.
- [ ] **Step 5: Commit** — `feat: design tokens, bundled font and light/dark themes`

---

### Task 2: Shared components and the app shell

**Files:** Create `src/ui/components/Icon.tsx`, `BottomNav.tsx`, `ProgressBar.tsx`, `CoachBubble.tsx`, `OptionTile.tsx`; Modify `src/ui/App.tsx`, `src/ui/UpdateBanner.tsx`, `src/ui/ErrorBoundary.tsx`, `src/ui/styles.css`; Test `tests/ui/components/*.test.tsx`, `tests/ui/App.test.tsx`, `e2e/*.spec.ts` (only selectors affected by the navigation move)

**Interfaces — Produces:**

```tsx
// Icon.tsx — inline SVG line icons, 24px grid, stroke currentColor, aria-hidden
export type IconName = 'play' | 'book' | 'chart' | 'gear' | 'watch' | 'back' | 'forward' | 'check' | 'learn';
export function Icon(props: { name: IconName; size?: number }): JSX.Element;
// BottomNav.tsx
export function BottomNav<T extends string>(props: { items: { id: T; label: string; icon: IconName }[]; current: T; onSelect: (id: T) => void }): JSX.Element;
// ProgressBar.tsx — role="progressbar" with aria-valuenow/min/max; `label` is its accessible name
export function ProgressBar(props: { value: number; max: number; label: string }): JSX.Element;
// CoachBubble.tsx — knight avatar + speech bubble wrapping children
export function CoachBubble(props: { children: React.ReactNode }): JSX.Element;
// OptionTile.tsx
export function OptionTile(props: { san: string; reason: string; note?: string; onWatch?: () => void; watchLabel?: string }): JSX.Element;
```

Behaviour:
- App shell: a header with the knight mark and the text `Chess Coach`; the top tab row is replaced by `BottomNav` fixed to the bottom with items `Play`, `Openings`, `Patterns`, `Settings` (icons `play`, `book`, `chart`, `gear`). It is a `<nav aria-label="Sections">` of buttons with `aria-current="page"` on the current one, as today. Content gets bottom padding equal to the bar height plus `env(safe-area-inset-bottom)` (Review Focus 3). Labels wrap rather than clip at large text sizes (Review Focus 2).
- `UpdateBanner` sits above the bottom bar; `ErrorBoundary` screen restyled as a card. Their text is unchanged.
- `OptionTile` renders the move as a bold tile, then `{reason}`, then the note as a chip when present, and a round Watch button (accessible name `watchLabel`) when `onWatch` is given.

- [ ] **Step 1: Write failing tests** — `BottomNav`: renders four buttons with their labels, marks the current with `aria-current="page"`, calls `onSelect`; `ProgressBar`: `role="progressbar"`, `aria-valuenow` 2, `aria-valuemax` 4, accessible name from `label`, clamps value to `[0, max]`; `OptionTile`: move, reason and note shown; no Watch button without `onWatch`; clicking Watch calls it; `CoachBubble` renders children; `App.test.tsx`: update the tab-label expectations to `Play`, `Openings`, `Patterns`, `Settings` and the `My patterns` click to `Patterns` (authorised text change), and add `the Patterns page still has its own heading`.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.** Update e2e selectors only where the tab label changed.
- [ ] **Step 4: Run** `npm test`, `npm run build`, `npm run e2e`.
- [ ] **Step 5: Commit** — `feat: bottom navigation and shared components`

---

### Task 3: Game, teaching and mistake screens

**Files:** Modify `src/ui/GameScreen.tsx`, `CoachPanel.tsx`, `TeachPanel.tsx`, `MistakeCard.tsx`, `RecapCard.tsx`, `HistoryBar.tsx`, `WatchPlayer.tsx`, `PromotionPicker.tsx`, `src/ui/styles.css`; Test `tests/ui/GameScreen.test.tsx`, `TeachPanel.test.tsx`, `CoachPanel.test.tsx`, `MistakeCard.test.tsx`

**Interfaces — Consumes:** Task 1 tokens and `boardColors`; Task 2 `Icon`, `CoachBubble`, `OptionTile`.

Exact copy and behaviour:
- Start of a game: a radiogroup labelled `Game type` (kept) rendered as two large tiles — `Play` with the line `A normal game. It counts toward your level.` and `Play to learn` with its existing note always visible; then `White`, `Black`, `Random` buttons. Same default (`Play`) and same `start` calls.
- Practice games: a chip with the opening's name and beneath it `Teaching game · doesn't count toward your level`; other teaching games show that line alone; Play games show neither.
- Coach panels: the current-position text sits in a `CoachBubble`; all section labels, the collapsible sections, questions, nudge, hints, `Explain it` / `Yes, I got it`, the offline dot and `Ask the coach` keep their text, roles and behaviour. Teaching options render as `OptionTile`s inside the existing ordered list (`ol.options` stays, so the option's position number is still conveyed); the Watch button keeps its accessible name `Watch option {n}`.
- Mistake card: `role="alertdialog"` kept; blunder uses the `--bad-*` tokens and mistake the `--warn-*` tokens; the recommended action (`verdict.recommendation`) is the primary button, the other secondary. Text unchanged.
- Recap: result as a large heading; the recap lines as rows; suggestions and level notes restyled.
- History bar, Watch player, promotion picker, clock, status line and Resign restyled only.

- [ ] **Step 1: Write failing tests** — `GameScreen`: `the Play tile shows its description and Play to learn shows its note in both states` (replaces the old note-visibility test; authorised), `Play is selected by default and starting calls start(choice, 'play')` (unchanged behaviour), `a practice game shows the opening as a chip with the teaching line beneath` (replaces the old one-line label test; authorised), `a plain teaching game shows the teaching line and no chip`, `a play game shows neither`; `TeachPanel`: `options render as tiles inside the ordered list with reason, note chip and Watch option {n}`; `MistakeCard`: `the recommended action is the primary button` for both recommendations, `a blunder and a mistake carry different tone classes`; `CoachPanel`: existing tests pass unchanged (state that in the report).
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.** Update `e2e/teach.spec.ts` / `openings.spec.ts` only for the practice-label split.
- [ ] **Step 4: Run** `npm test`, `npm run build`, `npm run e2e`.
- [ ] **Step 5: Commit** — `feat: redesigned game, teaching and mistake screens`

---

### Task 4: Openings, lesson, Patterns and Settings screens

**Files:** Modify `src/ui/OpeningsScreen.tsx`, `OpeningActions.tsx`, `LessonScreen.tsx`, `PatternsScreen.tsx`, `SettingsScreen.tsx`, `src/teach/lesson.ts` (one pure helper), `src/ui/styles.css`; Test `tests/ui/OpeningsScreen.test.tsx`, `LessonScreen.test.tsx`, `PatternsScreen.test.tsx`, `SettingsScreen.test.tsx`, `tests/teach/lesson.test.ts`, `e2e/openings.spec.ts`

**Interfaces — Produces:**

```ts
// src/teach/lesson.ts
/** User moves completed so far and in total across all chapters: finished chapters (by id in `done`) count fully, plus those before the current step in the current chapter. */
export function lessonProgress(opening: Opening, state: LessonState, done: string[]): { completed: number; total: number };
```

Behaviour:
- Openings: each opening row is a card with its name, `✓ In your games` as a chip, a `ProgressBar` (label `{name} lesson progress`) and the text `{n} of {m} chapters` beneath; buttons and inline confirmations keep their text, restyled as an in-card panel.
- Lesson: a `ProgressBar` at the top (label `Lesson progress`) from `lessonProgress`; intro cards as cards; prompts and `They play …` lines in a `CoachBubble`; feedback in a tinted panel (`--warn-*` for wrong/alternative/shown, `--good-*` for the tick); chapter end and lesson end as a card. Text unchanged.
- Patterns: each pattern a card, the count as a chip with its existing text; examples as a list.
- Settings: grouped into cards headed `Coach`, `Game`, `Appearance`, `Data`; every existing control keeps its label and behaviour.

- [ ] **Step 1: Write failing tests** — `lesson.test.ts`: `lessonProgress` on the Italian: at the start `completed 0`, total = the sum of user steps over all chapters; after two right moves in chapter 1 → 2; with `done: ['first-moves']` at the start of chapter 2 → the user-step count of chapter 1; a finished lesson → `completed === total`; `OpeningsScreen`: `shows a progress bar and "2 of 4 chapters"` (replaces the `Lesson 2/4` expectation; authorised), bar `aria-valuenow` 2 / `aria-valuemax` 4; `LessonScreen`: `the lesson progress bar advances after a right move and is pre-filled on resume`; `PatternsScreen`: existing count texts unchanged; `SettingsScreen`: `the four group headings are present and every existing control is still found by its label`.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.** Update `e2e/openings.spec.ts` for `1 of 4 chapters`.
- [ ] **Step 4: Run** `npm test`, `npm run build`, `npm run e2e`.
- [ ] **Step 5: Commit** — `feat: redesigned Openings, lesson, Patterns and Settings screens`

---

### Task 5: Evaluation bar

**Files:** Create `src/coach/evalLabel.ts`, `src/profile/evalBar.ts`, `src/ui/components/EvalBar.tsx`; Modify `src/coach/coach.ts`, `src/ui/useGame.ts`, `src/ui/GameScreen.tsx`, `src/ui/SettingsScreen.tsx`, `src/ui/RecapCard.tsx`, `src/storage/db.ts`; Test `tests/coach/evalLabel.test.ts`, `tests/profile/evalBar.test.ts`, `tests/ui/components/EvalBar.test.tsx`, `tests/ui/useGameEval.test.tsx` (new), `tests/ui/GameScreen.test.tsx`, `tests/storage/db.test.ts`

**Interfaces — Produces:**

```ts
// src/coach/evalLabel.ts
export interface Evaluation { cp: number | null; mate: number | null }        // from the USER's side: positive = good for the user
/** The engine line's score (side-to-move POV) turned to the user's POV. Null when there is no line. */
export function evaluationFor(analysis: Analysis | null, fen: string, userColor: Color): Evaluation | null;
/** Share of the bar for the user, 0.05–0.95; 0.5 is even; mate for the user 0.95, against 0.05. */
export function evalFraction(e: Evaluation): number;
export function evalLabel(e: Evaluation): string;
// src/profile/evalBar.ts
export const SUGGEST_EVAL_OFF = "You've been judging positions well — try turning the evaluation bar off so your moves count toward your progress.";
export function suggestEvalOff(lastGames: SavedGame[]): boolean;
// stored:  Settings.evalBar?: boolean      SavedGame.evalBarMoves?: number
// Coach:   evaluation(fen: string): Analysis | null      — a finished search for that position if one is cached; never starts a search
// GameView: evalShownFor: string | null; evalOffSuggestion: boolean; evaluation: Evaluation | null (for the position on the board or being viewed)
// GameActions: evalShown(fen: string): void; dismissEvalOffSuggestion(): void
```

Rules:
- `evalLabel` (cp in centipawns, user's POV; `a = |cp|`): `a < 60` → `Even`; `< 200` → `You're a little ahead` / `They're a little ahead`; `< 600` → `You're ahead` / `They're ahead`; otherwise `You're winning` / `They're winning`; `mate > 0` → `You can force checkmate in {n}`; `mate < 0` → `They can force checkmate in {n}` (n = |mate|).
- `evalFraction`: `0.5 + 0.45 * tanh(cp / 400)` clamped to `[0.05, 0.95]`.
- `EvalBar` props `{ evaluation: Evaluation | null; pending: boolean }`: a bar whose filled part is `evalFraction`, the label beside it, `role="img"` with the label as accessible name; `pending` dims it and keeps the last value; `evaluation === null` renders the track with the text `No evaluation yet` and no fill (Review Focus 4). Width animates; not under reduced motion.
- `useGame`: `view.evaluation` is derived from `coach.evaluation(fen)` for the live position, refreshed whenever a coach message for that position arrives or a move is made, and for a viewed history position when its analysis is still cached (else null). `GameScreen` shows `EvalBar` above the board when `settings.evalBar` is on, in phases `user`, `checking`, `opponent`, `mistake` and while viewing history; never in the lesson screen.
- Helped bookkeeping mirrors attack lines exactly (read how `linesShownFor`, `attackLinesMoves`, `lastWithLines` and `suggestLinesOff` work in `useGame.ts` and `src/profile/attackLines.ts`): `GameScreen` calls `actions.evalShown(fen)` when the bar is displayed during the user's decision; a Play-mode move from that position is `assisted`, even if the setting was turned off before moving (Review Focus 5); `evalBarMoves` is counted, decremented on take-back like `attackLinesMoves`, and saved for Play games only; teaching games record nothing.
- `suggestEvalOff`: the same rule as `suggestLinesOff` with `evalBarMoves` in place of `attackLinesMoves` (3 most recent finished Play games, each with ≥ 10 user moves, ≥ 80% made with the bar, no flagged threat-theme mistakes). Shown at game end in the recap like the attack-lines suggestion, only while the setting is on, with a dismiss control.
- Settings: a checkbox labelled `Evaluation bar` with the helper line `Shows who is ahead. Moves made with it on count as helped.`, next to attack lines in the `Game` group.

- [ ] **Step 1: Write failing tests**
  - `evalLabel.test.ts`: boundaries 0, 59, 60, 199, 200, 599, 600 for both signs with the exact strings; mate 3 for and against; `evaluationFor` flips sign when it is the opponent's turn, returns null for null analysis or no lines, and treats a mate score's sign correctly for both colours; `evalFraction(0) === 0.5`, monotonic, within `[0.05, 0.95]`, mate → 0.95 / 0.05.
  - `evalBar.test.ts`: mirrors `tests/profile/attackLines.test.ts` case by case, plus `ignores teaching games`.
  - `EvalBar.test.tsx`: label as accessible name; fill width from the fraction; `No evaluation yet` when null; pending keeps the last label.
  - `useGameEval.test.tsx`: `a Play move with the bar shown is recorded as helped` (`assisted: true` on the move record; `evalBarMoves` 1 in the saved game); `a move with the bar off is not`; `shown then switched off before moving still counts` (Review Focus 5); `take-back decrements the count`; `a teaching game with the bar on records no assisted moves and saves no evalBarMoves`; `the suggestion appears at game end only while the setting is on`; `evaluation is null when the engine gave nothing` (Review Focus 4).
  - `GameScreen.test.tsx`: `no bar when the setting is off`; `bar present above the board when on`. `db.test.ts`: the two new fields are optional and round-trip.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run build`, `npm run e2e`.
- [ ] **Step 5: Commit** — `feat: optional evaluation bar that counts as help in Play mode`

---

### Task 6: Motion and celebrations

**Files:** Create `src/ui/components/Celebration.tsx`; Modify `src/ui/theme/base.css`, `src/ui/LessonScreen.tsx`, `src/ui/CoachPanel.tsx` / `TeachPanel.tsx` (tick only), `src/ui/styles.css`; Test `tests/ui/components/Celebration.test.tsx`, `tests/ui/LessonScreen.test.tsx`

**Interfaces — Produces:** `export function Celebration(props: { size: 'small' | 'large' }): JSX.Element` — CSS-only burst of coloured shapes, `aria-hidden`, about 1 s, removed from layout when done; renders nothing when `matchMedia('(prefers-reduced-motion: reduce)').matches`.

Behaviour: buttons press down by `--edge` in about 80 ms; the tick (`✓`) on a right lesson move and on a good/book move in a game scales in over about 250 ms; `Celebration size="small"` at chapter end and `"large"` at lesson end; progress bars and the evaluation bar transition their width. A single `@media (prefers-reduced-motion: reduce)` block in `base.css` removes all transitions and animations. No animation gates a state change: tests using fake timers for the 600 ms lesson pacing pass unchanged.

- [ ] **Step 1: Write failing tests** — `Celebration` renders `aria-hidden` shapes, renders nothing under reduced motion (mock `matchMedia`); `LessonScreen`: `a celebration shows at chapter end and a large one at lesson end`, `the existing pacing tests still pass with unchanged timings` (run them; state it in the report).
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run build`, `npm run e2e`.
- [ ] **Step 5: Commit** — `feat: button, tick and celebration motion`

---

### Task 7: Screenshot review, end-to-end checks and clean-up

**Files:** Create `scripts/screenshots.mjs`, `e2e/redesign.spec.ts`; Modify `src/ui/styles.css` / `tokens.css` (remove dead rules and old aliases), any screen needing a fix found in review

- [ ] **Step 1: `scripts/screenshots.mjs`** — builds nothing itself; against a running preview it captures, at 360×740 and device scale 2, in both themes (set via `localStorage['chess-coach-theme']` before load): new-game screen; a Play turn; a teaching turn with options; a guide-mode teaching turn; the mistake card (blunder, using the smoke test's hanging FEN) ; the recap; Openings; a lesson intro card; a lesson step after a wrong move; a lesson chapter end; Patterns (with and without data); Settings; a game with the evaluation bar on; the update bar (force it if feasible, else skip and say so). Output to a directory given as an argument (default: a `screenshots/` directory that is git-ignored).
- [ ] **Step 2: Review every screenshot by eye** in both themes against the mock-ups and the spec's screen list. Fix what is wrong: overflow, clipped or overlapping text, unreadable contrast on real content, controls hidden behind the bottom bar, inconsistent spacing or radii, any leftover old-style element. Repeat until clean. List each fix in the report.
- [ ] **Step 3: `e2e/redesign.spec.ts`** — `no horizontal scroll at 360px on every tab in both themes`; `dark theme survives a reload with no light flash` (set Dark in Settings, reload, assert `data-theme="dark"` is already set when `DOMContentLoaded` fires — Review Focus 1); `the last control on each screen can be scrolled above the bottom bar` (Review Focus 3: scroll to the bottom and assert the last button's bounding box ends above the bar's top); `long text wraps` (Review Focus 2: with root font-size forced to 20px, no element inside `.card` has `scrollWidth > clientWidth`); `the evaluation bar appears when switched on and shows a label`.
- [ ] **Step 4: Clean-up** — delete CSS rules and token aliases no longer referenced; confirm with a grep that no hex colour remains in `src/ui/**/*.tsx` or `styles.css` outside `tokens.css` and `boardColors.ts`.
- [ ] **Step 5: Full check** — `npm test`, `npm run build` (warning-free; report font size and the app chunk's gzip growth against the budgets), `npm run e2e`.
- [ ] **Step 6: Commit** — `test: screenshot review script and redesign end-to-end checks`
