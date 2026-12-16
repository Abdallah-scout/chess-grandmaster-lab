import { describe, expect, it } from 'vitest'
import type { Attempt } from '../src/db/db'
import { SKILLS } from '../src/db/db'
import { PROGRAMS, makePlan, programDay, type PlanInput } from '../src/training/plan'
import { expected, update } from '../src/training/rating'
import { priority, retention, skillStats, stat, strengthRange, streak, themeStats } from '../src/training/skills'
import { DAY, newCard, review } from '../src/training/srs'

const now = Date.parse('2026-12-16T12:00:00')
const at = (o: Partial<Attempt>, days = 1): Attempt => ({ id: 0, ts: now - days * DAY, kind: 'puzzle', skill: 'tactics', themes: ['fork'], score: 1, ms: 1000, ref: 'x', ...o })
const many = (n: number, o: Partial<Attempt>, days = 1) => Array.from({ length: n }, () => at(o, days))

describe('rating', () => {
  it('moves toward results and becomes more certain', () => {
    const p = { r: 1500, rd: 300 }, w = update(p, 1500, 1), l = update(p, 1500, 0)
    expect(w.r).toBeGreaterThan(1600); expect(l.r).toBeLessThan(1400); expect(w.rd).toBeLessThan(300)
    expect(expected({ r: 1800, rd: 60 }, 1400)).toBeGreaterThan(0.85)
    let q = { r: 1500, rd: 300 }; const r = (() => { let s = 5; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()
    for (let i = 0; i < 400; i++) q = update(q, q.r, r() < expected({ r: 2000, rd: 45 }, q.r) ? 1 : 0)
    expect(Math.abs(q.r - 2000)).toBeLessThan(150)
  })
})
describe('spaced repetition', () => {
  it('lengthens on success, resets on failure', () => {
    let c = newCard('puzzle', 'a', now); const iv: number[] = []
    for (let i = 0, t = now; i < 4; i++) { c = review(c, 4, t); iv.push(c.interval); t = c.due }
    expect(iv).toEqual([1, 4, 10, 25])
    const f = review(c, 1, c.due); expect(f.interval).toBe(0); expect(f.lapses).toBe(1); expect(f.due - f.last).toBeLessThan(DAY); expect(f.ease).toBeLessThan(c.ease)
  })
  it('does not race ahead when reviewed early', () => { const c = review(review(newCard('puzzle', 'a', now), 4, now), 4, now + DAY); expect(review(c, 5, now + DAY + 60000).due).toBe(c.due) })
})
describe('skills', () => {
  it('failing a theme raises its priority and mastering lowers it', () => {
    const bad = stat('fork', many(15, { score: 0, expected: 0.6 }), now), good = stat('fork', many(15, { score: 1, expected: 0.6 }), now)
    expect(priority(bad)).toBeGreaterThan(1.8); expect(priority(good)).toBeLessThan(0.8); expect(priority(undefined)).toBe(1.25)
  })
  it('judges results against their difficulty and lets old ones fade', () => {
    expect(stat('x', many(20, { score: 1, expected: 0.95 }), now).value).toBeLessThan(0.56)
    expect(stat('x', [...many(10, { score: 0 }, 200), ...many(10, { score: 1 })], now).value).toBeGreaterThan(0.75)
    expect(themeStats([at({ themes: ['fork', 'pin'] })], now).map((t) => t.key)).toEqual(['fork', 'pin'])
    expect(retention([at({ review: true }), at({ review: true, score: 0 }), at({})])).toEqual({ n: 2, rate: 0.5 })
  })
  it('counts streaks and gives wide ranges', () => {
    const prev = (d: string) => ({ '2026-12-16': '2026-12-15', '2026-12-15': '2026-12-14', '2026-12-14': '2026-12-13' })[d] ?? 'x'
    expect(streak(['2026-12-15', '2026-12-14'], '2026-12-16', prev)).toBe(2); expect(streak(['2026-12-13'], '2026-12-16', prev)).toBe(0)
    expect(strengthRange(null, { r: 1500, rd: 300 }, 3)).toBeNull(); const s = strengthRange(1600, { r: 1500, rd: 300 }, 0)!; expect(s.high - s.low).toBeGreaterThanOrEqual(250)
  })
})
describe('plan', () => {
  const inp = (o: Partial<PlanInput> = {}, as: Attempt[] = []): PlanInput => ({ minutes: 60, day: '2026-12-16', skills: skillStats(as, now), themes: themeStats(as, now), due: 0, unreviewedGames: 0, recent: [], ...o })
  it('fills exactly the time available', () => {
    for (const m of [30, 60, 120, 45, 20]) for (const due of [0, 12]) expect(makePlan(inp({ minutes: m, due })).reduce((n, b) => n + b.minutes, 0)).toBe(m)
  })
  it('gives more time to weak areas', () => {
    const as = [...many(25, { skill: 'endgame', kind: 'endgame', score: 0.1, themes: ['rook'] }), ...many(25, { score: 1, expected: 0.5 }), ...(Object.keys(SKILLS) as (keyof typeof SKILLS)[]).filter((k) => k !== 'endgame' && k !== 'tactics').flatMap((k) => many(25, { skill: k, score: 0.6 }))]
    const b = makePlan(inp({}, as)); const eg = b.find((x) => x.activity === 'endgame')!
    expect(eg.minutes).toBe(Math.max(...b.map((x) => x.minutes))); expect(eg.why).toContain('weak point'); expect(b.find((x) => x.activity === 'tactics')?.minutes ?? 0).toBeLessThan(eg.minutes)
  })
  it('names the weak theme, adds reviews, schedules rest', () => {
    const b = makePlan(inp({ due: 10 }, many(12, { themes: ['defensiveMove'], score: 0, expected: 0.6 })))
    expect(b[0].activity).toBe('review'); expect(b.find((x) => x.activity === 'tactics')!.objective).toContain('defensivemove')
    expect(makePlan(inp({ rest: true })).at(-1)!.activity).toBe('rest')
  })
  it('programs move through phases and include rest days', () => {
    const p = PROGRAMS[1]
    expect(programDay(p, '2026-12-01', '2026-12-01').phase.name).toBe('Tactical base'); expect(programDay(p, '2026-12-01', '2026-12-07').rest).toBe(true)
    expect(programDay(p, '2026-12-01', '2027-01-02').phase.name).toBe('Endgames and structure'); expect(programDay(p, '2026-12-01', '2027-06-01').finished).toBe(true)
  })
})
