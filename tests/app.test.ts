import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { describeMove, lineMotifs } from '../src/coach/describe'
import { db, dayOf, type Attempt, type SavedGame, type StudyTime } from '../src/db/db'
import { gradeLine } from '../src/training/calc'
import { makeFollow } from '../src/training/visual'
import { recommend } from '../src/training/repertoire'
import { daily, pick, pickTheme, seeded, toPuzzle, THEMES, type RawPuzzle } from '../src/training/puzzles'
import { buildPlan, progressOf, record, todayPlan, weeks } from '../src/training/today'
import { stat } from '../src/training/skills'
import { saveReview } from '../src/training/saveReview'
import type { GameReview } from '../src/training/review'
import { isDue } from '../src/reminder'
import { readFileSync } from 'node:fs'

const puzzles = (JSON.parse(readFileSync('public/data/puzzles.json', 'utf8')) as RawPuzzle[]).map(toPuzzle)
describe('puzzle selection', () => {
  it('every stored puzzle is legal and every theme has puzzles', () => {
    for (const p of puzzles) { const c = new Chess(p.fen); for (const u of p.moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }) }
    for (const t of Object.keys(THEMES)) expect(puzzles.filter((p) => p.themes.includes(t)).length, t).toBeGreaterThan(5)
  }, 60_000)
  it('stays near the target and avoids seen puzzles', () => {
    for (let i = 0; i < 50; i++) expect(Math.abs(pick(puzzles, { target: 1500 })!.rating - 1500)).toBeLessThanOrEqual(120)
    const some = puzzles.slice(0, 5); expect(pick(some, { target: 900, seen: new Set(some.slice(1).map((p) => p.id)) })!.id).toBe(some[0].id)
  })
  it('the daily set is the same all day and differs the next day', () => { const f = (d: string) => daily(puzzles, d, 1500).map((p) => p.id).join(); expect(f('2026-12-16')).toBe(f('2026-12-16')); expect(f('2026-12-16')).not.toBe(f('2026-12-17')) })
  it('weak themes come up more often than strong ones', () => {
    const mk = (score: number) => Array.from({ length: 20 }, (_, id) => ({ id, ts: Date.now(), score, expected: 0.5 }) as Attempt), r = seeded('x'), n = { fork: 0, pin: 0 } as Record<string, number>
    const st = [stat('fork', mk(0)), stat('pin', mk(1))]; for (let i = 0; i < 400; i++) n[pickTheme(st, r, ['fork', 'pin'])]++
    expect(n.fork).toBeGreaterThan(n.pin * 5)
  })
})
describe('calculation grading', () => {
  const fen = '6k1/5ppp/8/8/8/8/5PPP/R2R2K1 w - - 0 1'
  it('accepts another mate and reports missed defences', () => {
    expect(gradeLine(fen, ['d1d8'], ['a1a8'], ['a1a8']).accuracy).toBe(1)
    const s = ['g1f1', 'g8f8', 'f1e1'], g = gradeLine(fen, s, ['g1f1', 'h7h6'], ['g1f1']); expect(g).toMatchObject({ candidate: 1, depth: 1, defence: 0 }); expect(g.missed).toContain('Kf8')
  })
})
it('visualization answers match the final position', () => {
  const r = seeded('v'), sans = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 Nbd2 Bb7 Bc2 Re8'.split(' ')
  for (let i = 0; i < 60; i++) { const f = makeFollow(sans, 1 + (i % 5), r); if (!f) continue; const p = new Chess(f.end).get(f.square); if (f.kind === 'where') expect(p).toBeTruthy(); else { expect(f.options).toContain(f.answer); expect(f.answer === 'Empty').toBe(!p) } }
})
it('the coach does not call an even trade a win, or claim a blocked rook attacks', () => {
  expect(lineMotifs('r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3', ['e5d4', 'f3d4', 'c6d4', 'd1d4'])).not.toContain('hangingPiece')
  expect(describeMove(new Chess('r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 9').move('Re1')).join(' ')).not.toContain('looks at the pawn')
})
it('repertoire follows the two preferences', () => { const a = recommend({ styleSharp: 9, styleTheory: 9 }), b = recommend({ styleSharp: 1, styleTheory: 1 }); expect(a[0].picks[0].o.sharp).toBeGreaterThan(b[0].picks[0].o.sharp); expect(a).toHaveLength(3) })
it('the reminder fires once, late enough, and only without training', () => { const d = new Date(2026, 11, 16, 18, 30); expect(isDue('18:00', d, null, 0)).toBe(true); expect(isDue('19:00', d, null, 0)).toBe(false); expect(isDue('18:00', d, '2026-12-16', 0)).toBe(false); expect(isDue('18:00', d, null, 900)).toBe(false); expect(isDue('', d, null, 0)).toBe(false) })
describe('plans and totals', () => {
  it('keeps one plan per day, follows the program and rests on day seven', async () => {
    const a = await todayPlan(60); expect((await todayPlan(120)).blocks).toEqual(a.blocks); expect(a.blocks.reduce((n, b) => n + b.minutes, 0)).toBe(60)
    await db.program.put({ id: 'active', program: 'd30', startDay: '2026-12-01', minutes: 30, target: '' }); expect((await buildPlan(60, '2026-12-07')).blocks.at(-1)!.activity).toBe('rest'); expect((await buildPlan(60, '2026-12-08')).minutes).toBe(30); expect((await buildPlan(60, '2026-12-29')).blocks[0].title).toBe('Repeat the assessment')
  })
  it('finishes a block at 80% of its time', () => { const b = { activity: 'tactics', minutes: 10, done: false } as never, t = (seconds: number) => [{ activity: 'tactics', seconds }] as StudyTime[]; expect(progressOf(b, t(470)).done).toBe(false); expect(progressOf(b, t(480)).done).toBe(true) })
  it('counts weeks from Monday and results from your side', () => {
    const w = weeks([{ day: '2026-12-14', seconds: 600 }, { day: '2026-12-13', seconds: 300 }] as StudyTime[], [], [], 2, '2026-12-16'); expect(w.map((x) => [x.start, x.minutes])).toEqual([['2026-12-07', 5], ['2026-12-14', 10]])
    expect(record([{ result: '0-1', userColor: 'b' }, { result: '0-1', userColor: 'w' }, { result: '1/2-1/2', userColor: 'w' }, { result: '1-0', userColor: null }] as SavedGame[])).toEqual({ win: 1, draw: 1, loss: 1 })
  })
  it('reviewing a game twice does not double its mistakes', async () => {
    const id = (await db.games.add({ ts: Date.now(), userColor: 'w', pgn: '', white: 'a', black: 'b', result: '0-1', date: dayOf(), source: 'import', plies: 24 } as SavedGame)) as number, g = (await db.games.get(id))!
    const m = { ply: 1, color: 'w', grade: 'blunder', drop: 40, fen: 'x', uci: 'e2e4', best: 'd2d4', pv: [], themes: [], category: 'tactical' }, r = { thresholds: { good: 5 }, moves: [m], w: { moves: 12, avgDrop: 3, timeErrors: 0 } } as unknown as GameReview
    expect(await saveReview(g, r)).toBe(1); await saveReview(g, r); expect(await db.mistakes.count()).toBe(1); expect(await db.cards.where('kind').equals('mistake').count()).toBe(1); expect(await db.attempts.where('ref').equals(`game:${id}`).count()).toBe(1)
  })
})
