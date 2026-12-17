# Game feel: audit and baseline

Measured on 16 December 2026, commit a4dd43b, before any change. Pictures: `docs/before/` (19 pages plus the first visit, 1440×900 and 390×844, English and Arabic), made with `node scripts/screenshots.mjs docs/before <address>`.

## Baseline

| Size, gzipped | KB |
|---|---|
| Everything kept for offline use | 4107 |
| of which engine | 2341 |
| fonts | 814 |
| code (JS and CSS) | 596 |
| data (puzzles, games, strategy) | 266 |
| pictures and pieces | 87 |
| **Limit after this work (+600)** | **4707** |

Lighthouse, production build on a local server. A first visit to `/` lands on `/assessment`.

| Page | Device | Performance | Accessibility | Best practices | Largest paint | Blocking |
|---|---|---|---|---|---|---|
| `/` | phone | 99 | 100 | 100 | 0.9 s | 10 ms |
| `/` | computer | 100 | 100 | 100 | 0.2 s | 0 ms |
| `/play` | phone | 79 | 100 | 100 | 5.7 s | 20 ms |
| `/play` | computer | 98 | 100 | 100 | 1.2 s | 0 ms |
| `/tactics` | phone | 75 | 100 | 100 | 8.8 s | 20 ms |
| `/tactics` | computer | 93 | 100 | 100 | 1.7 s | 0 ms |

The local server does not compress files, so the phone numbers are worse than on GitHub Pages (the puzzle file is 672 KB here and 242 KB compressed). Compare them only with numbers made the same way.

Checks: typecheck passes; 80 unit tests pass, 1 is skipped; 35 browser tests pass. **`npm run lint` already fails** with 2 errors in `src/i18n.ts` (a function called `useCatalog` is mistaken for a React hook).

## The 15 biggest gaps, by effect on a first-time visitor

1. **The app is silent.** `sound: false` in `src/db/db.ts`; most people never learn there is sound.
2. **Every move sounds the same.** Five beeps for everything in `src/ui/sound.ts`; a capture, castling and a quiet pawn move cannot be told apart.
3. **The first visit is a form.** Eleven questions and no chess before the first click, in `src/pages/Assessment.tsx`.
4. **Captures have no weight.** The taken piece disappears in one frame, before the other piece arrives: `reconcile()` in `src/ui/Board.tsx` drops it at once.
5. **Winning feels like nothing.** A plain panel with one line of text, in `src/pages/Play.tsx`.
6. **Solving a puzzle is a green box.** No reaction on the board, where the eyes are: `src/ui/PuzzleBoard.tsx`.
7. **Pick-up and drop are flat.** A piece grows only once the drag starts, targets appear at once, and a wrong drop gives no answer: `src/ui/Board.tsx`.
8. **Check is a still red square.** `.sq.check` in `src/styles.css`.
9. **Move quality never reaches the board.** A review knows the grade of each move but shows it as text: `src/pages/GameReview.tsx`.
10. **Progress is a table of numbers.** Level, streak and rating have the same weight, and nothing happens when they go up: `src/pages/Dashboard.tsx`.
11. **There is nothing to collect.** No achievements at all.
12. **The timed puzzle run is bare.** It exists (3 minutes, 3 misses) but has no combo, build-up or ending: `src/pages/Tactics.tsx`.
13. **Pages switch with a hard cut**, through a line of grey text: `src/App.tsx`.
14. **Buttons and cards barely react.** A colour change on hover, nothing on press: `src/styles.css`.
15. **Low time is only a colour.** No pulse and no ticking: `.clock.low` and `src/pages/Play.tsx`.

## Where the brief and the code differ

- **Timed puzzles exist already.** Puzzle Rush should replace the "Timed" mode, and keep its saved best score.
- **There are no premoves**, so a `premove` sound would never play.
- **"Brilliant" and "great" do not exist** in `src/engine/classify.ts`; "book" is stored for each reviewed move but is not a grade. Both need rules and tests. Games reviewed earlier would show the new badges only after a new review.
- **An "animate moves" setting exists already** (`animation`), so the new "Effects" setting must work together with it.
- **Old backups would stop working.** `importAll()` in `src/db/backup.ts` rejects a file when any table is missing, so a new achievements table needs an exception for older files, and a test.
- **Vibration** needs a permission line in the Android app and does nothing on iPhones, because Safari does not offer it.
- **The training level is calculated**, one level for five hours or 150 exercises. XP can be the same number in finer steps (10 XP for an exercise, 5 XP for a minute, 1500 XP for a level), so nobody's level changes.
- **The speed of the effects** can be measured here in Chrome slowed down four times. That is not the same as a real mid-range phone.

## Plan

**Goal:** every move, capture, puzzle and win can be seen, heard and (on Android) felt, and nothing the app does well today gets worse.

**Done means:** the 15 gaps are closed; typecheck, lint, unit tests and browser tests pass after every phase; the offline size stays under 4707 KB gzipped; no serious axe issue on any page; with effects off nothing moves, and with sound off nothing plays; the four languages are complete.

No new library in the app: CSS, the Web Animations API and one canvas are enough. All sounds are made in code, so there is nothing to download and no new licence. The only new package is `@axe-core/playwright` (MPL-2.0), for tests only.

Each phase is built by a worker, checked by a checker, and reviewed before its commit. The sizes are estimates; the real ones are reported after each phase.

| Phase | Main files | Size | New tests |
|---|---|---|---|
| 1. Motion: Effects setting, page changes, buttons, cards, toasts, loading shapes | `styles.css`, `App.tsx`, `state.ts`, `db.ts`, `Settings.tsx`, new `ui/fx/` | +5 KB | effects off means no animation; reduced motion forces off |
| 2. Sound: four packs, volumes, stereo, combo melody, quiet music | new `ui/audio/` in place of `ui/sound.ts`, `Board.tsx`, `Play.tsx`, `drills.tsx`, `PuzzleBoard.tsx` | +10 KB | every event has a sound; sound off never starts audio |
| 3. Board: pick-up, drop, captures, check, mate, castling, promotion, arrows, badges, clock, Marble & Gold | `Board.tsx`, new canvas layer, `classify.ts`, `review.ts`, `GameReview.tsx`, `parts.tsx` | +15 KB | flipped, right-to-left, keyboard, blindfold and touch; rules for brilliant and great |
| 4. Rewards: XP, streak flame, 25 to 40 achievements, Puzzle Rush, end-of-game screen, welcome | `Dashboard.tsx`, `Tactics.tsx`, `Play.tsx`, `db.ts`, `backup.ts`, new pages | +35 KB with three translations | full Rush run; achievements survive a reload; old backups still open |
| 5. Proof: speed, offline, axe, pictures and clips, four READMEs | `e2e/`, `docs/` | 0 | offline start; axe on every page |

## Approved decisions

1. **Lint:** repair the 2 old errors first, so that the check after each phase means something.
2. **Sound on:** new visitors get sound at 60 %. Anyone who has ever changed a setting has "off" stored, and the app cannot tell whether they chose it, so they keep "off" and see one small note that sound is new.
3. **Effects and "Animate moves":** Effects decides about everything; with Effects on, "Animate moves" still decides whether pieces slide. The reduced-motion setting of the device always means Off.
4. **Great:** the engine's first choice, when the second choice loses at least 10 points of expected result. **Brilliant:** a great or best move that gives up at least a minor piece, in a position that was not already won (under 90) and is not lost afterwards (at least 50). **Book:** from the opening list already in the app. No existing limit changes. Games reviewed before need a new review.
5. **Puzzle Rush** takes the place of "Timed" and keeps its best score.
6. **Achievements** get a new table; backups made before it still import.
7. **XP** shows the present level in finer steps; nobody's level changes.
8. **Vibration** on Android only. No premove sound, because there are no premoves.
9. **Budget:** "first load" is read as everything stored for offline use.
10. **60 frames a second** is tested in Chrome slowed down four times, and reported as such.
11. **The first visit:** the welcome can be skipped, and the eleven questions come after it.

## Changes to the plan during the work

- **Page changes** use a short CSS fade and not the View Transitions API. The API takes a still picture of the page and ignores clicks while it runs, and it left the page one step behind the address in our router.
- **Great** is not given for simply taking back. **Brilliant** counts pieces only, not pawns, and a sacrifice may come from the engine's line or from the game itself. Checked on two famous games: 17...Be6 (Byrne against Fischer, 1956) and 10.Nxb5 (Morphy's opera game) come out as brilliant.
- **Sound samples:** none were needed. The engine can take a recorded sound for any event later (`setSample`).

## Results

| Phase | Size kept offline, gzipped | Tests |
|---|---|---|
| before | 4107 KB | 80 unit, 35 browser |
| 2. Motion and sound | 4114 KB (+7) | 93 unit, 41 browser |
| 3. Board effects | 4120 KB (+13 in total) | 104 unit, 49 browser; 4 times slowed Chrome: 16.7 ms a frame, 95% under 17.1 ms |
| 4a. XP, streak, achievements | 4130 KB (+23 in total) | 126 unit, 54 browser |
| 4b. Puzzle Rush, after-game screen, welcome | 4141 KB (+34 in total) | 137 unit, 63 browser |
| 5. Checks and polish | 4142 KB (+35 in total) | 137 unit, 69 browser |

### Speed (Phase 5)

Measured in Chrome on this computer with the processor slowed 4 times (`scripts/frames.mjs`, `scripts/bigdata.mjs`), not on a real phone.

| Effects | Captures, engine off | Captures, engine on | Confetti of a win |
|---|---|---|---|
| off | 17.6 ms, 95% under 18.6 ms | 4.8% of frames over 20 ms | 17.6 ms, 95% under 18.6 ms |
| subtle | 17.6 ms, 95% under 18.6 ms | 12.4% | 17.6 ms, 95% under 18.6 ms |
| full | 17.6 ms, 95% under 18.6 ms | 16.9% | 17.6 ms, 95% under 18.6 ms |

- With the engine off, captures and confetti run at 60 frames a second in all three modes. **With the engine running, the effects do cost frames** (12 to 17% over 20 ms, against 5% with effects off), so the 60 fps goal is not met there. These runs vary a lot: "off" measured 8.5%, 22.1% and 4.8% on three runs (the first with a counting error in the script). The old version was never measured with the engine on, so a regression is neither shown nor ruled out. Drawing the engine lines at most ten times a second lowered the share from 22-30% to 5-17%.
- With 1000 reviewed games and 20,000 exercises, the first version of the achievement check blocked the page for about 0.5 s after each answer. It now reads only the new exercises, and games in small pages, and an answer costs about the same as before this work. The home page with that history takes about 4.6 s at this slowdown (4.1 s before).

### Accessibility and offline

`e2e/a11y.spec.ts` runs axe on every page (English at 1366 px, Arabic at 390 px), the welcome, a Rush run and the after-game screen: no serious or critical finding. axe checks rules; it does not replace a test with a screen reader. `e2e/data.spec.ts` opens every page offline, starts a Rush run and plays a move against the engine.

### Pictures

`docs/before/` and `docs/after/`: the same pages, sizes and languages (`scripts/screenshots.mjs`), and two clips (`scripts/clips.mjs`).
