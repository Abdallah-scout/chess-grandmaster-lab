# Architecture

## Audit at the start (16 December 2026)

Empty folder. Windows 11, Node 25.8, Ryzen 5 4600G (12 threads), 28 GB memory, Chrome installed, 16 GB of free disk. Consequences: no large downloads (the full puzzle database and a second browser were left out), and the engine runs in the browser instead of a native install.

## Overview

```
React pages ── src/pages, src/ui
   │
   ├─ Game tree (src/core/game.ts) ........ one source of truth for every board; rules by chess.js
   ├─ Engine (src/engine) ................. Stockfish 19 in a worker, UCI, queue, watchdog, restart
   ├─ Coach (src/coach) ................... board features + engine lines → text. No language model needed
   ├─ Training (src/training) ............. ratings, spaced repetition, skills, plans, reviews
   ├─ Database (src/db) ................... IndexedDB through Dexie, backup with checksum
   └─ Online (src/online.ts) .............. one queue, sequential, waits 60 s after HTTP 429
Local server ── server/ ................... static files, security headers, optional model proxy
```

## Decisions

| Decision | Reason | Price |
|---|---|---|
| Local web app instead of a cloud service | privacy, no cost, offline | no sync between devices; use the backup file |
| Stockfish "lite" network | 1 to 4 MB instead of about 100 MB, starts at once | weaker than the full network, still far stronger than any human |
| Three engine instances (analysis, opponent, batch) | a game, live analysis and a review never block each other | more memory |
| Web version on GitHub Pages (`--mode web`) | phones need an https address to install an app; costs nothing | single-threaded engine and no language coach there, because Pages has no server and no custom headers |
| Texts as tr`...` with English as the key, language loaded before the app | pages keep readable English in the code, a missing translation never breaks anything | changing the language reloads the page; texts saved in plans and lessons keep their language |
| Own board component | no GPL in the interface, keyboard and screen-reader support | own code to maintain |
| Mistakes measured in expected result, not pawns | a pawn matters less in a decided position | numbers differ from other sites |
| Rule-based coach | every sentence can be traced to a board feature or engine line | less fluent than a language model |
| Language model only through the local server | keys never reach the browser | needs the server |
| Skills judged against difficulty | easy wins do not inflate a skill | 50 means "as expected", which needs explaining |

## How the important numbers are made

- **Puzzle rating:** Glicko update against the puzzle's Lichess rating. Uncertainty grows during breaks. Puzzle Rush, streak and review modes do not change it.
- **Skill, 0 to 100:** average of result minus expected result around 50. Results lose half their weight in 30 days, and six virtual average results stop early jumps.
- **Estimated strength:** a range, from your entered rating and, after 15 puzzles, the puzzle rating (30%). Labelled as an estimate everywhere.
- **Plan:** each activity gets share × priority of its weakest skill × program focus. Yesterday's activities count 25% less unless they are weak. Reviews take at most 30% of the time.
- **Reviews:** SM-2. A forgotten position returns after ten minutes, then 1 day, 4 days, and growing intervals.
- **Move grades:** loss of win probability (Lichess formula). Limits 2, 5, 10, 20 points, adjustable. A player's move that is known theory is never called an error because of a shallow search, unless the loss is large.

## Feel: effects, sound, rewards, Puzzle Rush

- `src/ui/fx/`: one Effects setting (`fxLevel()`, `useFx()`), the device's reduced-motion request always means off. `springTo()` runs Web Animations on transform and opacity only and returns null when effects are off, so callers keep a static, complete version. Particles and haptics live here too; vibration is for Android only.
- `src/ui/audio/`: every sound goes through `sfx(event, opts)`; it does nothing while sound is off, and nothing starts before a user gesture. `Board` takes `quiet` for small boards (no sound, particles or vibration).
- `src/training/rewards.ts` and `achievements.ts`: XP, level, the streak and the achievement cards. Event-based achievements are granted with `grant(id)`; `useHold(on)` keeps level-up moments and cards off the board while a game or a Puzzle Rush run is on screen.
- `src/training/rush.ts`: pure Puzzle Rush rules (clock by deadline, three strikes, difficulty from 600 upward, bests per variant). `src/ui/Rush.tsx` is the screen; `src/ui/rushCard.ts` draws the 1080 by 1080 picture.
- `src/training/afterGame.ts` and `src/ui/AfterGame.tsx`: the panel after an engine game. The quick review runs in the background, is saved like a review, and can be aborted.

## Build note

`package.json` overrides `glob` inside `workbox-build` with version 15. The older version has moderate security advisories. It only runs during the build, and the offline file list is unchanged (151 files). Remove the override once workbox-build ships a newer glob.

## Security

The server listens on 127.0.0.1 only and rejects model requests from other origins. Strict content security policy; outgoing connections only to the four documented hosts. Imported PGN and backups are parsed and validated, never executed. Keys live in `.env`, which is excluded from git.

## Installed programs

`vite build --mode app` makes a build without service worker. `desktop/main.cjs` serves it from a private `app://` address with cross-origin isolation, so the engine uses several cores; the page has no access to Node, and links open in the normal browser. `mobile/` packs the same build for Android, where the engine runs on one core. Both start offline from the first time. `.github/workflows/release.yml` installs every program on its system, starts it and waits for engine lines.

## Known limits

- The programs do not update themselves. Windows and Mac files are not signed.
- The strength levels of the opponents are search settings. They were measured against each other and against Stockfish's rating mode ([EVALUATION.md](EVALUATION.md)), not against people.
- The puzzle data has no separate "overloading" tag, and decoys are tagged as attraction. The app groups them that way and says so in the theme names.
- Prophylaxis, positional sacrifices and restriction have no automatic right answer. There you grade your own plan against the coach's view.
- Half-open files (3) and several other topics have few positions, because every exercise had to pass an engine check.
- Reminders appear only while the app is open. A closed app would need a push server.
- The content was checked by engine, tablebase and tests, not by a titled player.

## Roadmap

1. More puzzles and positional exercises from a larger part of the Lichess database.
2. Smaller steps between opponent levels 3 and 6, which are about 400 points apart.
3. Repertoire as a tree with several answers per move, and import of PGN repertoires.
4. Optional encrypted sync through a folder or service you choose.
5. Full Stockfish network as an optional download.
6. Comparison of your games with your repertoire: where did you leave it, and how did it go?
