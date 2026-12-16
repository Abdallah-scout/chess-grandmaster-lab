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

The local server does not compress files, so the phone numbers are worse than on GitHub Pages (the puzzle file is 672 KB here and 266 KB compressed). Compare them only with numbers made the same way.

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
