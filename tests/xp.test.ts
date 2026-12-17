import { describe, expect, it } from 'vitest'
import { levelOf, xpState, xpUnits } from '../src/training/xp'

// The level before the XP change: kept here to prove that the new numbers give the same levels.
const oldLevel = (seconds: number, n: number) => Math.min(20, 1 + Math.floor(seconds / 18_000 + n / 150))

describe('xp', () => {
  it('gives the same level as the old formula over many random values', () => {
    let seed = 7
    const rnd = (k: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k }
    for (let i = 0; i < 200_000; i++) {
      const s = rnd(500_000), n = rnd(4_000)
      expect(xpState(s, n).level).toBe(oldLevel(s, n))
    }
  })
  it('keeps the same level at the edges of each step', () => {
    for (const [s, n] of [[0, 0], [17_999, 0], [18_000, 0], [0, 149], [0, 150], [9_000, 75], [3_600, 120], [0, 2_999], [0, 3_000], [400_000, 5_000]]) expect(xpState(s, n).level).toBe(oldLevel(s, n))
  })
  it('counts 10 XP per attempt and 5 XP per studied minute', () => {
    expect(xpState(0, 1).xp).toBe(10)
    expect(xpState(600, 0).xp).toBe(50)
    expect(xpUnits(60, 2)).toBe(300)
  })
  it('fills the bar within a level and is full and calm at level 20', () => {
    const half = xpState(0, 75)
    expect(half.level).toBe(1)
    expect(half.fill).toBeCloseTo(0.5)
    expect(half.inside).toBe(750)
    const top = xpState(10_000_000, 0)
    expect(top.level).toBe(20)
    expect(top.top).toBe(true)
    expect(top.fill).toBe(1)
    expect(levelOf(xpUnits(0, 3_000))).toBe(20)
  })
})
