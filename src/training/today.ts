import { tr } from '../i18n'
import { addDays, db, dayOf, type DayPlan, type SavedGame, type StudyTime, type Attempt } from '../db/db'
import { makePlan, programById, programDay, type ActivityId, type PlanBlock } from './plan'
import { themeLabel } from './puzzles'
import { skillStats, themeStats } from './skills'

/** Study-time names that count for a plan block. */
export const COUNTS: Record<ActivityId, string[]> = { tactics: ['tactics'], review: ['review'], calculation: ['calculation'], opening: ['opening'], endgame: ['endgame'], strategy: ['strategy'], visualization: ['visualization'], analyse: ['analyse', 'analysis'], play: ['play'], coach: ['coach'], rest: [] }

/** Minutes studied today count towards each block; a block is finished at 80% of its time or when ticked by hand. */
export function progressOf(b: PlanBlock, today: StudyTime[]): { minutes: number; done: boolean } {
  const minutes = today.filter((t) => COUNTS[b.activity].includes(t.activity)).reduce((n, t) => n + t.seconds, 0) / 60
  return { minutes, done: b.done || (b.minutes > 0 && minutes >= b.minutes * 0.8) }
}

export async function buildPlan(minutes: number, day = dayOf()): Promise<DayPlan> {
  const as = await db.attempts.toArray(), games = await db.games.toArray(), prog = await db.program.get('active')
  const p = prog && programById(prog.program), d = p && programDay(p, prog.startDay, day), active = d && !d.finished && d.n >= 0 ? d : undefined
  const yesterday = new Set((await db.time.where('day').equals(addDays(day, -1)).toArray()).map((t) => t.activity))
  const recent = (Object.keys(COUNTS) as ActivityId[]).filter((k) => COUNTS[k].some((a) => yesterday.has(a)))
  const m = active ? prog!.minutes : minutes
  const blocks = makePlan({
    minutes: active?.revision ? Math.round(m * 0.8) : m, day, skills: skillStats(as), themes: themeStats(as).filter((t) => !t.key.includes(':')), due: await db.cards.where('due').belowOrEqual(Date.now()).count(),
    unreviewedGames: games.filter((g) => g.userColor && !g.review).length, recent, focus: active?.phase.focus, rest: active?.rest, motifLabel: themeLabel,
  })
  if (active?.revision && !active.rest) blocks.forEach((b) => { b.objective = tr`Revision week. ${b.objective}` })
  if (active?.assessment) blocks.unshift({ id: `${day}-assessment`, activity: 'rest', minutes: 0, title: tr`Repeat the assessment`, objective: tr`Compare yourself with four weeks ago.`, why: tr`Every fourth week the program checks whether the focus is right.`, to: '/assessment', measure: tr`The same four areas as at the start`, next: tr`The result moves the priorities of the coming weeks.`, done: false })
  return { day, minutes: m, blocks }
}
/** Today's plan is made once and then kept, so it does not change under your hands. */
export async function todayPlan(minutes: number): Promise<DayPlan> {
  const day = dayOf(), old = await db.plans.get(day)
  if (old) return old
  const p = await buildPlan(minutes, day)
  await db.plans.put(p)
  return p
}

// ---- numbers for the dashboard and the progress page ----
export const result = (g: Pick<SavedGame, 'result' | 'userColor'>) => (!g.userColor || g.result === '*' ? null : g.result === '1/2-1/2' ? 'draw' : (g.result === '1-0') === (g.userColor === 'w') ? 'win' : 'loss')
export function record(games: SavedGame[]) { const r = { win: 0, draw: 0, loss: 0 }; for (const g of games) { const x = result(g); if (x) r[x]++ } return r }
export const accuracy = (as: Attempt[]) => ({ n: as.length, rate: as.length ? as.reduce((n, a) => n + a.score, 0) / as.length : 0 })
export interface Week { start: string; minutes: number; puzzles: number; rate: number | null; games: number }
/** Weeks start on Monday. The last entry is the current week. */
export function weeks(time: StudyTime[], as: Attempt[], games: SavedGame[], n: number, today = dayOf()): Week[] {
  const [y, m, d] = today.split('-').map(Number), monday = addDays(today, -((new Date(y, m - 1, d).getDay() + 6) % 7))
  return Array.from({ length: n }, (_, i) => {
    const start = addDays(monday, -7 * (n - 1 - i)), end = addDays(start, 7), within = (day: string) => day >= start && day < end
    const ps = as.filter((a) => a.kind === 'puzzle' && within(dayOf(a.ts)))
    return { start, minutes: Math.round(time.filter((t) => within(t.day)).reduce((s, t) => s + t.seconds, 0) / 60), puzzles: ps.length, rate: ps.length ? accuracy(ps).rate : null, games: games.filter((g) => within(dayOf(g.ts))).length }
  })
}
export function days(time: StudyTime[], n: number, today = dayOf()) {
  return Array.from({ length: n }, (_, i) => { const day = addDays(today, i - n + 1); return { day, minutes: Math.round(time.filter((t) => t.day === day).reduce((s, t) => s + t.seconds, 0) / 60) } })
}
