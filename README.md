# Chess Grandmaster Lab

**English** | [Français](README.fr.md) | [العربية](README.ar.md) | [تونسي](README.aeb.md)

**Learn chess for free, on your phone or computer.** This project is for everyone who wants to improve but cannot pay for a course. No account, no ads, no payments. After the first visit it also works without internet. In English, French, Arabic and Tunisian.

### [Open the app](https://abdallah-scout.github.io/chess-grandmaster-lab/)

<img src="docs/images/analysis-computer.png" alt="Analysis page with board, engine lines and evaluation" width="70%"> <img src="docs/images/analysis-phone.png" alt="The same page on a phone" width="20%">

It can make you stronger through regular, well-aimed work. It cannot promise a rating or a title. You should already know how the pieces move; if not, [Lichess has free lessons for that](https://lichess.org/learn).

## What's new

The app now feels like a game, and it still trains you like a book.

- **Sound and motion.** Wooden move sounds made by the app itself, pieces that land, effects for captures and checkmate. Choose off, subtle or full in Settings, and the app follows your device's reduced-motion setting.
- **Puzzle Rush.** 3 minutes, 5 minutes or 3 strikes, with rising difficulty, a combo meter, your best scores and a picture to share.
- **After each game.** Your accuracy, the quality of your moves and the key moment, played again on a small board.
- **Levels, a streak and 42 achievements.** They count training, not playing strength.

Everything stays on your device: no account, no tracking, and it still works offline. [See a game](docs/after/clip-game.mp4) and [a Puzzle Rush run](docs/after/clip-rush.mp4).

<img src="docs/images/after-game-computer.png" alt="The screen after a game: accuracy, move quality and key moment" width="70%"> <img src="docs/images/rush-phone.png" alt="Puzzle Rush on a phone" width="20%">

## Install it

Open the link above on your device, then:

| Device | What to do |
|---|---|
| Android | Chrome menu, then **Install app** or **Add to Home screen** |
| iPhone, iPad | open the link in **Safari**, tap **Share**, then **Add to Home Screen** |
| Windows | [Download](https://github.com/Abdallah-scout/chess-grandmaster-lab/releases/latest/download/ChessGrandmasterLab-Windows.exe) |
| Arch Linux | [Download](https://github.com/Abdallah-scout/chess-grandmaster-lab/releases/latest/download/ChessGrandmasterLab-Arch.pacman), `sudo pacman -U ./ChessGrandmasterLab-Arch.pacman` |
| Linux | [Ubuntu, Debian, Mint](https://github.com/Abdallah-scout/chess-grandmaster-lab/releases/latest/download/ChessGrandmasterLab-Debian-Ubuntu.deb), [Fedora](https://github.com/Abdallah-scout/chess-grandmaster-lab/releases/latest/download/ChessGrandmasterLab-Fedora.rpm), [any other Linux (AppImage)](https://github.com/Abdallah-scout/chess-grandmaster-lab/releases/latest/download/ChessGrandmasterLab-Linux.AppImage) |
| Mac | [Download](https://github.com/Abdallah-scout/chess-grandmaster-lab/releases/latest/download/ChessGrandmasterLab-Mac.dmg) |

The page **Get the app** inside the app has the same files and the steps. The Windows and Mac files have no paid signature, so the system asks before the first start. You can also install from Chrome or Edge: click the install icon in the address bar. On an iPhone, install it before you start training: Safari can delete the data of a page you have not opened for a week, but not that of an app on the home screen.

The first visit loads about 7 MB. Wait until the page has fully opened once before you go offline.

## Run it on your own computer

You only need this for the optional language coach, for the faster engine with several threads, or to change the code. It needs [Node.js](https://nodejs.org) 22 or newer. Download the project (green **Code** button, **Download ZIP**) and unpack it.

**Windows:** double-click `start.bat`. The first start installs and builds everything, then opens <http://localhost:4173>.

**Any system:**

```
npm install
npm run build
npm start
```

Always open the app under the same address. The browser keeps separate data for `localhost:4173`, for the web version and for any other address. To move, save a backup in Settings and restore it in the other place.

## What is inside

| Area | Content |
|---|---|
| Today | Daily plan that follows your weak points, editable; daily puzzles; statistics with study time, results and typical mistakes |
| Play | Computer opponents with 7 styles and 10 levels, adaptive level, clocks, hints, takebacks, two players on one board, time-pressure exercise |
| Analysis | Stockfish 19 with several lines, arrows, evaluation bar, 4 budgets plus your own depth, time, lines, threads and memory |
| Coach | Questions first (threat, candidates, decision, reply, evaluation), or an explanation in 4 depths |
| Academy | 5,281 rated puzzles in 34 themes, calculation lab, visualization, 15 openings with 60 model games, 18 positional topics, endgames checked with the tablebase |
| My games | PGN, FEN, Lichess and Chess.com import, your own review before the engine's, lessons from every serious mistake |
| You | Nine separate skills, long-term graphs, programs of 30 days to 12 months, lessons, assessment |

Missed puzzles, mistakes from your games, repertoire lines, endgames and positional exercises come back under **Reviews due** on a spaced schedule.

## Your data

Everything is stored in your browser (IndexedDB), on your device. Your games and results are not uploaded, and the author of this project cannot see them. **Clearing the browser's site data deletes it**, so use Settings, *Save backup* now and then. Settings also has restore, deleting selected data, an integrity check and a full reset.

These features send something, and only when you open them:

| Feature | Sent | To |
|---|---|---|
| Opening explorer | position on the board | explorer.lichess.ovh |
| Endgame tablebase | position on the board | tablebase.lichess.ovh |
| Game import | the account name you type | lichess.org or api.chess.com |
| Language coach (off by default) | position, engine lines, your question, and the rating and experience you entered | the provider you set up |

One switch in Settings turns off the first three. Requests go out one at a time, and after a "too many requests" answer the app waits a minute.

## Optional: language coach

Only in the version you run on your own computer. The built-in coach works without it. To ask free questions, connect a model:

1. Copy `.env.example` to `.env`.
2. Turn on one provider in that file:
   - **Ollama** or another OpenAI-compatible server. A local [Ollama](https://ollama.com) model is free and private.
   - **Anthropic**, which costs money per question. Set `COACH_PROVIDER=anthropic` and sign in once with `ant auth login` ([Anthropic's command-line tool](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart)). This needs a Claude Console account, which is separate from claude.ai. Or put an API key from the Console into `ANTHROPIC_API_KEY`. If you use Claude Code and it warns that its own login is ending, run `/login` there, otherwise it can switch to this sign-in and bill that account.
3. Restart the app and switch the language coach on in Settings.

The key stays in the local server and never reaches the browser. Never share or commit `.env`. The model receives verified engine lines; moves in its answer that cannot be verified are marked.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | development server on port 5173 |
| `npm run build` | type check and production build. Run it after every change, then `npm start` |
| `npm test` | unit and engine tests |
| `npm run test:e2e` | browser tests on the last build, with your installed Chrome. For Firefox: `npx playwright install firefox`, then set `BROWSER=firefox` and add `-- --project=desktop` |
| `npm run build:web`, `npm run test:web` | build and test the web version that GitHub Pages serves |
| `npm run i18n` | check the translations |
| `npm run lint` | static checks |
| `npm run data:*` | rebuild or verify the bundled training data (not needed for normal use) |

## If something does not work

- **"Port 4173 is in use":** the app is probably already running. Open the address, or start it with another port: `set PORT=4200 && npm start`.
- **The engine uses one thread only:** open the app through `npm start` or `npm run dev`. Other web servers do not send the headers that several threads need.
- **After an update you still see the old version:** close all tabs of the app and open it again.
- **Data is missing:** check the address (`localhost`, not `127.0.0.1`) and that you use the same browser profile.

## Build the programs

`desktop/` holds the Windows, Linux and Mac program (Electron), `mobile/` the Android app (Capacitor). GitHub builds, starts and publishes them for every version tag. [docs/STORES.md](docs/STORES.md) explains new versions, the Android signing key, Google Play and the App Store.

## Help and contribute

Found a mistake in a lesson, or something that does not work? Open an issue under **Issues**. Setup and rules for code changes: [CONTRIBUTING.md](CONTRIBUTING.md). How strong the opponents are, measured: [docs/EVALUATION.md](docs/EVALUATION.md). Corrections from strong players and native speakers are very welcome ([how to correct a translation](docs/TRANSLATING.md)): the lessons were checked with an engine and endgame tablebases, but no titled player has reviewed them yet.

To publish your own copy, fork the project and choose **GitHub Actions** under Settings, Pages. Every change on `main` is then tested and published.

## Author and license

A project by **Abdallah Djarraya** ([@Abdallah-scout](https://github.com/Abdallah-scout)), built with the help of Claude Code.

[GPL-3.0 or later](LICENSE). You may use, share and change the app for free. If you pass on a changed version, it must stay free under the same license, with its source code. The chess engine is [Stockfish](https://stockfishchess.org), the puzzles come from the [Lichess open database](https://database.lichess.org). All parts: [THIRD_PARTY.md](THIRD_PARTY.md). How it is built: [architecture and roadmap](docs/ARCHITECTURE.md).
