# Third-party software and data

## Shipped with the app

| Part | Version | License | Note |
|---|---|---|---|
| Stockfish (`public/engine`) | 19, lite build `stockfish@19.0.2` | **GPL-3.0** | Official engine: <https://github.com/official-stockfish/Stockfish> (tag `sf_19`). WebAssembly port and its source: <https://github.com/nmrugg/stockfish.js>. License text: `public/engine/COPYING.txt`. Unmodified; runs as a separate program in a worker and is addressed only through UCI text. |
| chess.js | 1.4 | BSD-2-Clause | rules of chess |
| React, React DOM, React Router, zustand, Recharts | see `package.json` | MIT | interface and charts |
| Dexie | 4.4 | Apache-2.0 | database in the browser |
| Workbox runtime (through vite-plugin-pwa) | 7.4 | MIT | offline use |
| @anthropic-ai/sdk | 1.21 | Apache-2.0 | local server only, optional coach |
| Alegreya, Alegreya Sans | Fontsource 5.3 | OFL-1.1 | Juan Pablo del Peral, Huerta Tipográfica |
| Markazi Text, IBM Plex Sans Arabic | Fontsource 5 | OFL-1.1 | Arabic letters; Borna Izadpanah and others; IBM |
| Pieces "Chessnut" | from lichess-org/lila | Apache-2.0 | Alexis Luengas |
| Pieces "Fantasy", "Celtic", "Spatial" | from lichess-org/lila | MIT | Maurizio Monge |
| Puzzles (`puzzles.json`) | sample of 5,281 | CC0 | Lichess open database, <https://database.lichess.org> |
| Model games (`model-games.json`) | 60 games | game scores are facts, not protected works | from the Lichess masters explorer |
| Positional exercises (`strategy.json`) | generated here | own work | positions from the model games, answers from board rules and Stockfish |

Texts about openings, endgames and strategy were written for this project. The icons were drawn for it.

## Installed programs

Windows, Linux and Mac: Electron (MIT) with Chromium and its components (license texts in `LICENSES.chromium.html` next to the program). Android: Capacitor and its App, Filesystem and Share plugins (MIT), AndroidX (Apache-2.0).

## Development only

Vite, @vitejs/plugin-react, vite-plugin-pwa, Vitest, oxlint, fzstd (MIT); electron-builder (MIT); TypeScript, Playwright, fake-indexeddb (Apache-2.0); @axe-core/playwright and axe-core (MPL-2.0, only in the tests, not in the app).

## License of this project

The project's own code and texts are under GPL-3.0-or-later (`LICENSE`), the same license as Stockfish. Copies must keep `licenses.txt` (all license texts, made by `npm run data:licenses`), `engine/COPYING.txt` and the source links above.

The board is an own implementation. Chessground, the Lichess board, was not used because of its GPL license.

## Online services (optional)

Lichess opening explorer, tablebase and game export, and the Chess.com published-data API. Both are free public services with their own terms and limits.
