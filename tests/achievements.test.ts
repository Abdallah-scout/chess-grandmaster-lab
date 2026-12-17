import { describe, expect, it } from 'vitest'
import type { GameReview } from '../src/training/review'
import type { Attempt, DayPlan, SavedGame, StudyTime } from '../src/db/db'
import { ACHIEVEMENTS, longestRun, type Achievement, type Snap, isDone } from '../src/training/achievements'

const att = (p: Partial<Attempt> = {}): Attempt => ({ id: 0, ts: Date.now(), kind: 'puzzle', skill: 'tactics', themes: [], score: 1, ms: 0, ref: 'x', ...p })
const game = (p: Partial<SavedGame> = {}): SavedGame => ({ id: 1, ts: Date.now(), pgn: '', white: '', black: '', result: '1-0', date: '', source: 'arena', userColor: 'w', plies: 40, ...p })
const snap = (p: Partial<Snap> = {}): Snap => ({ as: [], games: [], time: [], plans: [], ratings: [], streak: 0, topics: 0, ...p })
const get = (id: string) => ACHIEVEMENTS.find((a) => a.id === id) as Achievement
const check = (id: string, s: Snap) => get(id).check(s)
const moves = (color: 'w' | 'b', n: number, grade = 'good', badge?: string) => ({ moves: Array.from({ length: n * 2 }, (_, i) => ({ color: i % 2 ? 'b' : 'w', grade, badge })) }) as unknown as GameReview

describe('achievements', () => {
  it('has unique ids, Puzzle Rush ids, and every entry has a name, text and group', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const r of ['rush-10', 'rush-20', 'rush-30', 'rush-combo-10']) expect(ids).toContain(r)
    for (const a of ACHIEVEMENTS) { expect(a.name).toBeTruthy(); expect(a.about).toBeTruthy() }
    expect(ids.length).toBeGreaterThanOrEqual(30)
  })
  it('first step needs one attempt', () => {
    expect(check('first-step', snap())).toBe(false)
    expect(check('first-step', snap({ as: [att()] }))).toBe(true)
  })
  it('style wins need an arena win against that style', () => {
    const won = game({ style: 'attacker' })
    expect(check('beat-attacker', snap({ games: [won] }))).toBe(true)
    expect(check('beat-attacker', snap({ games: [game({ style: 'attacker', result: '0-1' })] }))).toBe(false)
    expect(check('beat-attacker', snap({ games: [game({ style: 'attacker', source: 'import' })] }))).toBe(false)
    expect(check('beat-defender', snap({ games: [won] }))).toBe(false)
  })
  it('level wins use the opponent level', () => {
    expect(check('win-level-5', snap({ games: [game({ vsLevel: 4 })] }))).toBe(false)
    expect(check('win-level-5', snap({ games: [game({ vsLevel: 5 })] }))).toBe(true)
    expect(check('win-level-8', snap({ games: [game({ vsLevel: 7 })] }))).toBe(false)
  })
  it('black draws and wins count only with Black', () => {
    expect(check('black-draw', snap({ games: [game({ result: '1/2-1/2', userColor: 'b' })] }))).toBe(true)
    expect(check('black-draw', snap({ games: [game({ result: '1/2-1/2', userColor: 'w' })] }))).toBe(false)
    expect(check('black-win', snap({ games: [game({ userColor: 'b', result: '0-1' })] }))).toBe(true)
    expect(check('black-win', snap({ games: [game({ userColor: 'w', result: '0-1' })] }))).toBe(false)
  })
  it('clean game needs a review, 20 of your moves and no blunder of yours', () => {
    expect(check('clean-game', snap({ games: [game({ review: moves('w', 20) })] }))).toBe(true)
    expect(check('clean-game', snap({ games: [game({ review: moves('w', 19) })] }))).toBe(false)
    expect(check('clean-game', snap({ games: [game({ review: moves('w', 20, 'blunder') })] }))).toBe(false)
    expect(check('clean-game', snap({ games: [game({ review: undefined })] }))).toBe(false)
  })
  it('brilliant and great need the move in your own colour', () => {
    expect(check('first-brilliant', snap({ games: [game({ review: moves('w', 3, 'best', 'brilliant') })] }))).toBe(true)
    expect(check('first-great', snap({ games: [game({ review: moves('w', 3, 'best', 'great') })] }))).toBe(true)
  })
  it('puzzle runs count in a row and reset on a miss', () => {
    expect(longestRun([])).toBe(0)
    const mixed = [...Array.from({ length: 9 }, (_, i) => att({ ts: i })), att({ ts: 9, score: 0 }), ...Array.from({ length: 10 }, (_, i) => att({ ts: 10 + i }))]
    expect(longestRun(mixed)).toBe(10)
    expect(longestRun([...mixed].reverse())).toBe(10)
    expect(check('puzzles-run-10', snap({ as: mixed }))).toEqual({ n: 10, of: 10 })
  })
  it('puzzle counts and ratings are progress and thresholds', () => {
    expect(check('puzzles-100', snap({ as: Array.from({ length: 40 }, () => att()) }))).toEqual({ n: 40, of: 100 })
    expect(check('rating-1600', snap({ ratings: [{ id: 1, ts: 0, kind: 'puzzle', value: 1599, rd: 90 }] }))).toBe(false)
    expect(check('rating-1600', snap({ ratings: [{ id: 1, ts: 0, kind: 'puzzle', value: 1600, rd: 90 }] }))).toBe(true)
    expect(check('rating-1600', snap({ ratings: [{ id: 1, ts: 0, kind: 'puzzle', value: 1900, rd: 250 }] }))).toBe(false) // still settling
  })
  it('daily seven needs all three daily puzzles on seven days', () => {
    const day = (d: number, k: number) => Array.from({ length: k }, (_, i) => att({ ref: `p${i}`, meta: { daily: `2026-01-0${d}` } }))
    const six = Array.from({ length: 6 }, (_, d) => day(d + 1, 3)).flat(), seven = [...six, ...day(7, 3)]
    expect(check('daily-7', snap({ as: six }))).toEqual({ n: 6, of: 7 })
    expect(check('daily-7', snap({ as: [...six, ...day(7, 2)] }))).toEqual({ n: 6, of: 7 })
    expect(check('daily-7', snap({ as: seven }))).toEqual({ n: 7, of: 7 })
    expect(check('daily-7', snap({ as: [...six, ...day(7, 2), att({ ref: 'p2', score: 0, meta: { daily: '2026-01-07' } })] }))).toEqual({ n: 6, of: 7 }) // a missed one does not count
  })
  it('streaks and hours use the snapshot', () => {
    expect(check('streak-3', snap({ streak: 2 }))).toEqual({ n: 2, of: 3 })
    expect(check('streak-7', snap({ streak: 9 }))).toEqual({ n: 7, of: 7 })
    const time = [{ id: 1, ts: 0, day: '2026-01-01', activity: 'tactics', seconds: 36_000 }] as StudyTime[]
    expect(check('hours-10', snap({ time }))).toEqual({ n: 10, of: 10 })
    expect(check('hours-50', snap({ time }))).toEqual({ n: 10, of: 50 })
  })
  it('a full plan needs every non-rest block finished on one day', () => {
    const block = (activity: DayPlan['blocks'][number]['activity'], minutes: number) => ({ id: activity, activity, minutes, title: '', objective: '', why: '', to: '', measure: '', next: '', done: false })
    const plan: DayPlan = { day: '2026-01-01', minutes: 20, blocks: [block('tactics', 10), block('calculation', 10), block('rest', 0)] }
    const time = [{ id: 1, ts: 0, day: '2026-01-01', activity: 'tactics', seconds: 480 }, { id: 2, ts: 0, day: '2026-01-01', activity: 'calculation', seconds: 480 }] as StudyTime[]
    expect(check('plan-day', snap({ plans: [plan], time }))).toBe(true)
    expect(check('plan-day', snap({ plans: [plan], time: time.slice(0, 1) }))).toBe(false)
  })
  it('areas and opening lines count distinct skills and clean recalls', () => {
    expect(check('areas-all', snap({ as: [att({ skill: 'tactics' }), att({ skill: 'endgame' })] }))).toEqual({ n: 2, of: 9 })
    expect(check('first-line', snap({ as: [att({ kind: 'opening', score: 0.5 })] }))).toBe(false)
    expect(check('lines-10', snap({ as: Array.from({ length: 12 }, () => att({ kind: 'opening' })) }))).toEqual({ n: 10, of: 10 })
  })
  it('isDone reads both forms', () => {
    expect(isDone(true)).toBe(true)
    expect(isDone(false)).toBe(false)
    expect(isDone({ n: 3, of: 3 })).toBe(true)
    expect(isDone({ n: 2, of: 3 })).toBe(false)
  })
})
