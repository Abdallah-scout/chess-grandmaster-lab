import { describe, expect, it } from 'vitest'
import type { Puzzle } from '../src/training/puzzles'
import { CAP, START_RATING, accuracy, bestKey, expire, miss, migrateBest, newRun, nextPuzzle, readBest, remainingMs, saveBest, solve, targetRating, type KV } from '../src/training/rush'

const puzzle = (id: string, rating: number): Puzzle => ({ id, fen: '', moves: [], rating, themes: [], opening: '' })
const mem = (init: Record<string, string> = {}): KV & { data: Record<string, string> } => {
  const data = { ...init }
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v }, removeItem: (k) => { delete data[k] } }
}

describe('puzzle rush rules', () => {
  it('starts near 600 and rises with every solve, up to the cap', () => {
    expect(targetRating(0)).toBe(START_RATING)
    expect(targetRating(1)).toBeGreaterThan(targetRating(0))
    expect(targetRating(10)).toBe(START_RATING + 300)
    expect(targetRating(1000)).toBe(CAP)
  })

  it('ends the run at three misses, and the combo resets on a miss', () => {
    let r = newRun('strikes', 0)
    expect(remainingMs(r, 0)).toBeNull()
    r = solve(r, puzzle('a', 600), 1000); r = solve(r, puzzle('b', 650), 2000)
    expect(r.combo).toBe(2)
    r = miss(r, puzzle('c', 700), 3000)
    expect(r.combo).toBe(0); expect(r.bestCombo).toBe(2); expect(r.over).toBeNull()
    r = miss(r, puzzle('d', 700), 4000); expect(r.over).toBeNull()
    r = miss(r, puzzle('e', 700), 5000)
    expect(r.over).toBe('strikes'); expect(r.misses).toEqual(['c', 'd', 'e']); expect(r.endedAt).toBe(5000)
    expect(solve(r, puzzle('f', 800), 6000).solved).toBe(2) // nothing counts after the end
  })

  it('ends a timed run when the clock reaches zero, and ignores later events', () => {
    const r = newRun('3', 1000)
    expect(remainingMs(r, 1000)).toBe(180_000)
    expect(expire(r, 1000 + 179_999).over).toBeNull()
    const end = expire(r, 1000 + 180_000)
    expect(end.over).toBe('time'); expect(end.endedAt).toBe(181_000)
    expect(solve(r, puzzle('a', 600), 200_000).solved).toBe(0)
    expect(newRun('5', 0).endsAt).toBe(300_000)
  })

  it('tracks the hardest solved puzzle and the accuracy', () => {
    let r = newRun('5', 0)
    r = solve(r, puzzle('a', 900), 1); r = solve(r, puzzle('b', 700), 2); r = miss(r, puzzle('c', 1200), 3)
    expect(r.hardest).toBe(900); expect(accuracy(r)).toBe(67)
    expect(accuracy(newRun('5', 0))).toBe(0)
  })

  it('picks a puzzle near the target and avoids seen ones', () => {
    const all = Array.from({ length: 40 }, (_, i) => puzzle(`p${i}`, 500 + i * 20))
    const r = newRun('strikes', 0)
    const p = nextPuzzle(all, r, new Set(['p0', 'p1']), () => 0.5)!
    expect(p).toBeTruthy(); expect(['p0', 'p1']).not.toContain(p.id)
    expect(Math.abs(p.rating - 600)).toBeLessThanOrEqual(120)
    const harder = nextPuzzle(all, { ...r, solved: 20 }, new Set(), () => 0.5)!
    expect(harder.rating).toBeGreaterThan(p.rating)
  })
})

describe('puzzle rush bests', () => {
  it('keeps the best per variant and reports only real improvements', () => {
    const kv = mem()
    expect(readBest('5', kv)).toBe(0)
    expect(saveBest('5', 12, kv)).toBe(true)
    expect(saveBest('5', 8, kv)).toBe(false)
    expect(saveBest('5', 0, kv)).toBe(false)
    expect(readBest('5', kv)).toBe(12); expect(readBest('strikes', kv)).toBe(0)
    expect(kv.data[bestKey('5')]).toBe('12')
  })

  it('moves the old timed best into the three-minute best, once', () => {
    const kv = mem({ 'gml-best-timed': '9' })
    migrateBest(kv)
    expect(kv.data[bestKey('3')]).toBe('9'); expect(kv.data['gml-best-timed']).toBeUndefined()
    saveBest('3', 15, kv); migrateBest(kv)
    expect(readBest('3', kv)).toBe(15)
    const higher = mem({ 'gml-best-timed': '20', [bestKey('3')]: '11' })
    expect(readBest('3', higher)).toBe(20)
  })
})
