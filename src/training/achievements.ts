import { tr } from '../i18n'
import { addDays, db, dayOf, SKILLS, type Attempt, type DayPlan, type RatingPoint, type SavedGame, type StudyTime } from '../db/db'
import type { EntityTable, Table } from 'dexie'
import { progressOf, result } from './today'
import { streak } from './skills'

export type Group = 'start' | 'games' | 'puzzles' | 'habit' | 'study'
export type Icon = 'pawn' | 'book' | 'eye' | 'shield' | 'flag' | 'star' | 'crown' | 'knight' | 'gem' | 'puzzle' | 'calendar' | 'flame' | 'clock' | 'hourglass' | 'scroll'
export const GROUPS: Record<Group, string> = { start: tr`First steps`, games: tr`Games`, puzzles: tr`Puzzles`, habit: tr`Habit`, study: tr`Study` }
/** Ten or more and you have it; `n` of `of` is shown on the gallery until then. */
export type Check = boolean | { n: number; of: number }
/** What the checks read. Built once per check, from the database. */
export interface Snap { as: Attempt[]; days?: Set<string>; games: SavedGame[]; time: StudyTime[]; plans: DayPlan[]; ratings: RatingPoint[]; streak: number; topics: number }
export interface Achievement { id: string; name: string; about: string; group: Group; icon: Icon; check: (s: Snap) => Check }

const prog = (n: number, of: number): Check => ({ n: Math.min(n, of), of })
const won = (g: SavedGame) => g.source === 'arena' && result(g) === 'win'
const mine = (g: SavedGame) => (g.review?.moves ?? []).filter((m) => m.color === g.userColor)
const puzzles = (s: Snap) => s.as.filter((a) => a.kind === 'puzzle')
/** Longest run of puzzles in a row, in time order, solved on the first try. */
export function longestRun(as: Attempt[]): number {
  let best = 0, run = 0
  for (const a of [...as].sort((x, y) => x.ts - y.ts)) { run = a.score >= 1 ? run + 1 : 0; best = Math.max(best, run) }
  return best
}
const STYLE_IDS = ['balanced', 'attacker', 'defender', 'positional', 'tactical', 'endgame', 'opening'] as const
const STYLE_NAMES: Record<(typeof STYLE_IDS)[number], string> = { balanced: tr`Balanced`, attacker: tr`Attacker`, defender: tr`Defender`, positional: tr`Strategist`, tactical: tr`Tactician`, endgame: tr`Endgame specialist`, opening: tr`Opening specialist` }
/** Above this spread a puzzle rating is "still settling": a few lucky answers do not count. */
const SETTLED = 110
const rating = (min: number) => (s: Snap) => s.ratings.some((r) => r.value >= min && r.rd <= SETTLED)

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-step', name: tr`First step`, about: tr`Solve or log your first exercise.`, group: 'start', icon: 'pawn', check: (s) => s.as.length >= 1 },
  { id: 'first-review', name: tr`First review`, about: tr`Review one of your games with the engine.`, group: 'start', icon: 'book', check: (s) => s.games.some((g) => !!g.review && !g.review.auto) },
  { id: 'self-review', name: tr`Own judgement`, about: tr`Mark your own game before the engine shows its review.`, group: 'start', icon: 'eye', check: (s) => s.games.some((g) => !!g.selfReview) },
  { id: 'areas-all', name: tr`Every area`, about: tr`Try all nine skill areas at least once.`, group: 'start', icon: 'shield', check: (s) => prog(Object.keys(SKILLS).filter((k) => s.as.some((a) => a.skill === k)).length, Object.keys(SKILLS).length) },
  { id: 'first-win', name: tr`First win`, about: tr`Win an arena game.`, group: 'games', icon: 'flag', check: (s) => s.games.some(won) },
  ...STYLE_IDS.map((id): Achievement => ({ id: `beat-${id}`, name: tr`Win against ${STYLE_NAMES[id]}`, about: tr`Beat this opponent style in an arena game.`, group: 'games', icon: 'knight', check: (s) => s.games.some((g) => won(g) && g.style === id) })),
  { id: 'win-level-5', name: tr`Level 5 beaten`, about: tr`Win an arena game against a level 5 opponent.`, group: 'games', icon: 'star', check: (s) => s.games.some((g) => won(g) && (g.vsLevel ?? 0) >= 5) },
  { id: 'win-level-8', name: tr`Level 8 beaten`, about: tr`Win an arena game against a level 8 opponent.`, group: 'games', icon: 'crown', check: (s) => s.games.some((g) => won(g) && (g.vsLevel ?? 0) >= 8) },
  { id: 'black-win', name: tr`Win with Black`, about: tr`Win an arena game playing Black.`, group: 'games', icon: 'shield', check: (s) => s.games.some((g) => g.userColor === 'b' && won(g)) },
  { id: 'black-draw', name: tr`Draw with Black`, about: tr`Draw an arena game playing Black.`, group: 'games', icon: 'gem', check: (s) => s.games.some((g) => g.userColor === 'b' && g.source === 'arena' && result(g) === 'draw') },
  { id: 'games-10', name: tr`Ten games`, about: tr`Play or import ten games of your own.`, group: 'games', icon: 'flag', check: (s) => prog(s.games.filter((g) => g.userColor).length, 10) },
  { id: 'first-great', name: tr`First great move`, about: tr`Find a great move in one of your games.`, group: 'games', icon: 'star', check: (s) => s.games.some((g) => mine(g).some((m) => m.badge === 'great')) },
  { id: 'first-brilliant', name: tr`First brilliant move`, about: tr`Find a brilliant move in one of your games.`, group: 'games', icon: 'gem', check: (s) => s.games.some((g) => mine(g).some((m) => m.badge === 'brilliant')) },
  { id: 'clean-game', name: tr`Clean game`, about: tr`A reviewed game of at least 20 of your moves without a blunder.`, group: 'games', icon: 'shield', check: (s) => s.games.some((g) => !!g.review && !g.review.auto && mine(g).length >= 20 && !mine(g).some((m) => m.grade === 'blunder')) },
  { id: 'puzzles-run-10', name: tr`Ten in a row`, about: tr`Solve ten puzzles in a row on the first try.`, group: 'puzzles', icon: 'puzzle', check: (s) => prog(longestRun(puzzles(s)), 10) },
  { id: 'puzzles-100', name: tr`Hundred puzzles`, about: tr`Work through a hundred puzzles.`, group: 'puzzles', icon: 'puzzle', check: (s) => prog(puzzles(s).length, 100) },
  { id: 'puzzles-500', name: tr`Five hundred puzzles`, about: tr`Work through five hundred puzzles.`, group: 'puzzles', icon: 'puzzle', check: (s) => prog(puzzles(s).length, 500) },
  { id: 'puzzles-1000', name: tr`Thousand puzzles`, about: tr`Work through a thousand puzzles.`, group: 'puzzles', icon: 'puzzle', check: (s) => prog(puzzles(s).length, 1000) },
  { id: 'rating-1600', name: tr`Puzzle rating 1600`, about: tr`Reach a puzzle rating of 1600.`, group: 'puzzles', icon: 'gem', check: rating(1600) },
  { id: 'rating-1800', name: tr`Puzzle rating 1800`, about: tr`Reach a puzzle rating of 1800.`, group: 'puzzles', icon: 'gem', check: rating(1800) },
  { id: 'rating-2000', name: tr`Puzzle rating 2000`, about: tr`Reach a puzzle rating of 2000.`, group: 'puzzles', icon: 'crown', check: rating(2000) },
  { id: 'daily-7', name: tr`Daily three, seven days`, about: tr`Solve all three daily puzzles on seven different days.`, group: 'puzzles', icon: 'calendar', check: (s) => {
    const per = new Map<string, Set<string>>()
    for (const a of s.as) if (a.meta?.daily && a.score >= 1) per.set(String(a.meta.daily), (per.get(String(a.meta.daily)) ?? new Set()).add(a.ref))
    return prog([...per.values()].filter((x) => x.size >= 3).length, 7)
  } },
  { id: 'streak-3', name: tr`Three days in a row`, about: tr`Study on three days in a row.`, group: 'habit', icon: 'flame', check: (s) => prog(s.streak, 3) },
  { id: 'streak-7', name: tr`A week in a row`, about: tr`Study on seven days in a row.`, group: 'habit', icon: 'flame', check: (s) => prog(s.streak, 7) },
  { id: 'streak-30', name: tr`A month in a row`, about: tr`Study on thirty days in a row.`, group: 'habit', icon: 'flame', check: (s) => prog(s.streak, 30) },
  { id: 'hours-10', name: tr`Ten hours`, about: tr`Study for ten hours in total.`, group: 'habit', icon: 'clock', check: (s) => prog(Math.floor(s.time.reduce((n, t) => n + t.seconds, 0) / 3600), 10) },
  { id: 'hours-50', name: tr`Fifty hours`, about: tr`Study for fifty hours in total.`, group: 'habit', icon: 'clock', check: (s) => prog(Math.floor(s.time.reduce((n, t) => n + t.seconds, 0) / 3600), 50) },
  { id: 'reviews-50', name: tr`Fifty reviews`, about: tr`Finish fifty scheduled reviews.`, group: 'habit', icon: 'hourglass', check: (s) => prog(s.as.filter((a) => a.review).length, 50) },
  { id: 'plan-day', name: tr`A full plan`, about: tr`Finish every block of one day's plan.`, group: 'habit', icon: 'scroll', check: (s) => s.plans.some((p) => {
    const blocks = p.blocks.filter((b) => b.activity !== 'rest'), t = s.time.filter((x) => x.day === p.day)
    return blocks.length > 0 && blocks.every((b) => progressOf(b, t).done)
  }) },
  { id: 'first-line', name: tr`First line from memory`, about: tr`Recall an opening line without a mistake.`, group: 'study', icon: 'book', check: (s) => s.as.some((a) => a.kind === 'opening' && a.score >= 1) },
  { id: 'lines-10', name: tr`Ten lines`, about: tr`Recall ten opening lines without a mistake.`, group: 'study', icon: 'scroll', check: (s) => prog(s.as.filter((a) => a.kind === 'opening' && a.score >= 1).length, 10) },
  { id: 'endgame-topic', name: tr`One endgame, fully solved`, about: tr`Solve every position of one endgame topic.`, group: 'study', icon: 'knight', check: (s) => s.topics >= 1 },
  // Granted by Puzzle Rush at the end of a run, with grant() in rewards.ts; the check never grants them.
  { id: 'rush-10', name: tr`Ten in a rush`, about: tr`Solve ten puzzles in one Puzzle Rush run.`, group: 'puzzles', icon: 'puzzle', check: () => false },
  { id: 'rush-20', name: tr`Twenty in a rush`, about: tr`Solve twenty puzzles in one Puzzle Rush run.`, group: 'puzzles', icon: 'gem', check: () => false },
  { id: 'rush-30', name: tr`Thirty in a rush`, about: tr`Solve thirty puzzles in one Puzzle Rush run.`, group: 'puzzles', icon: 'crown', check: () => false },
  { id: 'rush-combo-10', name: tr`Rush combo of ten`, about: tr`Solve ten puzzles in a row during Puzzle Rush.`, group: 'puzzles', icon: 'flame', check: () => false },
]

/** Solved endgame topics: every position of the topic has a solved attempt. Loads the endgame data only when there are endgame attempts. */
async function topicsDone(as: Attempt[]): Promise<number> {
  if (!as.some((a) => a.kind === 'endgame' && a.score >= 1)) return 0
  const { ENDGAMES } = await import('../data/endgames')
  const solved = new Set(as.filter((a) => a.score >= 1).map((a) => a.ref))
  return ENDGAMES.filter((t) => t.positions.length > 0 && t.positions.every((p) => solved.has(p.id))).length
}

export const SOURCES = ['attempts', 'games', 'time', 'plans', 'ratings'] as const
export type Source = (typeof SOURCES)[number]
/** Reads a table in pages, so that a very large history never blocks the page. Rows in `have` are not read again. */
async function pages<T extends { id: number }>(t: EntityTable<T, 'id'>, size: number, slim: (x: T) => T = (x) => x, have: T[] = []): Promise<T[]> {
  const out = have.slice()
  for (;;) {
    const p = await (t as unknown as Table<T, number>).where(':id').above(out.at(-1)?.id ?? -1).limit(size).toArray()
    for (const x of p) out.push(slim(x))
    if (p.length < size) return out
  }
}
/** Attempts are only ever added, except when a game is reviewed again or data is deleted: then all are read again. */
async function attempts(old?: Attempt[]): Promise<Attempt[]> {
  if (old?.length) { const now = await pages(db.attempts, 2000, undefined, old); if (now.length === await db.attempts.count()) return now }
  return pages(db.attempts, 2000)
}
/** A game without its text and lines: the checks need only the result and the kind of each move. */
const slim = (g: SavedGame): SavedGame => ({ ...g, pgn: '', review: g.review && { ...g.review, moves: g.review.moves.map((m) => ({ color: m.color, grade: m.grade, badge: m.badge }) as typeof m) } })
/** One snapshot of the database for all checks. With an earlier one, only the changed tables are read. */
export async function snapshot(changed: readonly Source[] = SOURCES, old?: Snap): Promise<Snap> {
  const need = (t: Source) => !old || changed.includes(t)
  const [as, games, time, plans, ratings] = await Promise.all([need('attempts') ? attempts(old?.as) : old!.as, need('games') ? pages(db.games, 40, slim) : old!.games, need('time') ? db.time.toArray() : old!.time, need('plans') ? db.plans.toArray() : old!.plans, need('ratings') ? db.ratings.where('kind').equals('puzzle').toArray() : old!.ratings])
  const grown = old?.days && as.length >= old.as.length && as[0] === old.as[0] && as[old.as.length - 1] === old.as.at(-1)
  const days = new Set(grown ? old.days : []); for (let i = grown ? old.as.length : 0; i < as.length; i++) days.add(dayOf(as[i].ts))
  const active = new Set([...time.filter((t) => t.seconds >= 30).map((t) => t.day), ...days])
  return { as, days, games, time, plans, ratings, streak: streak(active, dayOf(), (d) => addDays(d, -1)), topics: old && as === old.as ? old.topics : await topicsDone(as) }
}

export const isDone = (c: Check) => (typeof c === 'boolean' ? c : c.n >= c.of)
