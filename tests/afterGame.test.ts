import { describe, expect, it } from 'vitest'
import type { MoveReview, SideSummary } from '../src/training/review'
import { accuracyOf, badgeCounts, keyMoments, swing } from '../src/training/afterGame'

const mv = (p: Partial<MoveReview>): MoveReview => ({ ply: 1, color: 'w', san: 'e4', uci: 'e2e4', fen: '', grade: 'best', drop: 0, cpLoss: 0, score: { cp: 0 }, best: '', bestSan: '', pv: [], reply: [], themes: [], ...p })

describe('after-game panel helpers', () => {
  it('turns the average drop into an accuracy number', () => {
    const side = (avgDrop: number) => ({ avgDrop }) as SideSummary
    expect(accuracyOf(side(0))).toBe(100)
    expect(accuracyOf(side(5))).toBe(78)
    expect(accuracyOf(side(20))).toBe(37)
  })

  it('counts only the badge kinds that occur, for one side', () => {
    const moves = [mv({ badge: 'great' }), mv({ color: 'b', badge: 'blunder' }), mv({ badge: 'great' }), mv({ grade: 'good' })]
    expect(badgeCounts(moves, 'w')).toEqual([{ kind: 'great', n: 2 }, { kind: 'good', n: 1 }])
    expect(badgeCounts(moves, 'b')).toEqual([{ kind: 'blunder', n: 1 }])
  })

  it('picks the best move by badge first and then by the swing', () => {
    const moves = [
      mv({ ply: 1, badge: 'best', score: { cp: 20 } }),
      mv({ ply: 2, color: 'b', badge: 'great', score: { cp: -30 } }),
      mv({ ply: 3, badge: 'great', score: { cp: 400 } }),
      mv({ ply: 4, badge: 'brilliant', score: { cp: 410 } }),
      mv({ ply: 5, badge: 'brilliant', score: { cp: 700 } }),
    ]
    expect(keyMoments(moves, 'w', { cp: 0 }).best?.ply).toBe(5)
    expect(keyMoments(moves.slice(0, 3), 'w', { cp: 0 }).best?.ply).toBe(3)
    expect(swing(moves, 2, { cp: 0 })).toBe(430)
  })

  it('finds the worst error, and nothing when the side made none', () => {
    const moves = [mv({ ply: 1, grade: 'mistake', drop: 120 }), mv({ ply: 2, color: 'b', grade: 'blunder', drop: 400 }), mv({ ply: 3, grade: 'blunder', drop: 300 }), mv({ ply: 4, grade: 'inaccuracy', drop: 50 })]
    expect(keyMoments(moves, 'w', { cp: 0 }).worst?.ply).toBe(3)
    expect(keyMoments(moves, 'w', { cp: 0 }).best).toBeUndefined()
    expect(keyMoments([mv({ grade: 'good' })], 'w', { cp: 0 })).toEqual({ best: undefined, worst: undefined })
  })
})
