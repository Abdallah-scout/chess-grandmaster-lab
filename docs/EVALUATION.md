# How strong are the opponents?

Measured on 16 and 17 December 2026 with 791 games: the ten levels against each other, the seven styles at level 5, and
four opponents of known strength (Stockfish's own `UCI_Elo` setting). Every pairing has 22 or 23 games with colours
alternating, and openings come from the app's own book.

| Level | Rating | 95% range | Step from the level before |
|---|---|---|---|
| 1 | 810 | 533 to 954 | |
| 2 | 1003 | 836 to 1124 | +193 |
| 3 | 1346 | 1229 to 1440 | +343 |
| 4, the default | 1690 | 1596 to 1784 | +344 |
| 5 | 2102 | 2034 to 2205 | +413 |
| 6 | 2479 | 2364 to 2613 | +377 |
| 7 | 2759 | 2649 to 2911 | +280 |
| 8 | 2988 | 2865 to 3171 | +229 |
| 9 | 3108 | 2985 to 3300 | +119 |
| 10 | 3160 | 3032 to 3354 | +53 |

**These are not human ratings.** They are on the scale of Stockfish's `UCI_Elo`, which was set by games between engines.
A Lichess, Chess.com or FIDE rating of the same number means something else.

## What this shows

- Every level is stronger than the one before. The smallest step, 9 to 10, has a 95% range of 5 to 97 points.
- Levels 3 to 6 are 340 to 410 points apart. That is a big jump for the adaptive mode, which moves one whole level at a
  time: at 400 points the stronger side scores about 91%.
- Level 10 thinks up to twice as long as level 9 for about 50 points.

## Styles at level 5

| Style | Rating | 95% range |
|---|---|---|
| Attacker | 1965 | 1819 to 2141 |
| Balanced | 2102 | 2034 to 2205 |
| Strategist | 2131 | 1987 to 2297 |
| Endgame specialist | 2176 | 2033 to 2322 |
| Opening specialist | 2191 | 2063 to 2368 |
| Defender | 2223 | 2069 to 2407 |
| Tactician | 2313 | 2188 to 2494 |

With 23 games per style the ranges are wide and most of them overlap, so this is not a ranking. It does suggest that a
style can change the strength of a level. One possible reason is that some styles search deeper in some phases.

## How reliable is it?

The four known opponents check the method. If it were perfect, the second column would equal the first:

| Stockfish `UCI_Elo` | Found here | 95% range |
|---|---|---|
| 1320 | 1210 | 1071 to 1307 |
| 1600 | 1678 | 1597 to 1752 |
| 1900 | 1958 | 1873 to 2071 |
| 2200 | 2174 | 2080 to 2294 |

So expect errors of about 100 points beyond the printed ranges.

- **Levels 7 to 10 are extrapolated.** No known opponent is above 2200. Their ratings come from games against their
  neighbours, and games between versions of one engine tend to make differences look larger.
- **Levels 7 to 10 stop after a time limit**, so they are weaker on a slow phone. These games ran four at a time on a
  Ryzen 5 4600G that was also used for other work.
- The known opponents had 200 ms per move, less than the setting was made for.
- The run was planned for 40 games per pairing and stopped at 22 or 23 when the computer ran short of memory. The
  results were not looked at to choose that moment.

## Method

`scripts/measure-levels.test.ts` plays the games with the same code as the app. Each player has its own engine process,
because a shared memory would give the weak side the strong side's analysis. Repetition, the 50-move rule and 300
half-moves count as a draw. `scripts/rate-levels.mjs` fits one strength per player to all games together
(Bradley-Terry model, a draw is half a win), and repeats this on 300 random redraws of the games for the ranges. The
average of the four known opponents fixes the zero point.

```
npm run rate:levels        # recalculate from the stored games
npm run measure:levels     # play more games; continues where it stopped
```
