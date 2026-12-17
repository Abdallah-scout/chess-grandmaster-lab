import type { Color } from 'chess.js'
import { BADGE_KINDS, isError, type BadgeKind } from '../engine/classify'
import { toCp, type Score } from '../engine/uci'
import type { MoveReview, SideSummary } from './review'

/** The number on the after-game ring: 100 when no move lowered the expected result, about 78 at 5 points lost per move, about 60 at 10. */
export const accuracyOf = (s: SideSummary) => Math.round(100 * Math.exp(-s.avgDrop / 20))

/** Badge kinds that occur for one side, in the order of BADGE_KINDS. A move without a badge counts by its grade. */
export function badgeCounts(moves: MoveReview[], color: Color): { kind: BadgeKind; n: number }[] {
  const mine = moves.filter((m) => m.color === color)
  return BADGE_KINDS.map((kind) => ({ kind, n: mine.filter((m) => (m.badge ?? m.grade) === kind).length })).filter((x) => x.n > 0)
}

const RANK: Partial<Record<BadgeKind, number>> = { brilliant: 3, great: 2, best: 1 }
/** The size of the swing a move caused, in centipawns, from the score before it (White's view) to the score after it. */
export const swing = (moves: MoveReview[], i: number, start: Score) => Math.abs(toCp(moves[i].score) - toCp(i === 0 ? start : moves[i - 1].score))

/**
 * Key moments for one side. Best: the strongest good move (brilliant, then great, then best), the larger swing first.
 * Worst: the error with the largest drop. Either is undefined when the side has none.
 */
export function keyMoments(moves: MoveReview[], color: Color, start: Score): { best?: MoveReview; worst?: MoveReview } {
  let best: { m: MoveReview; rank: number; sw: number } | undefined, worst: MoveReview | undefined
  moves.forEach((m, i) => {
    if (m.color !== color) return
    const rank = RANK[m.badge ?? m.grade] ?? 0
    if (rank > 0) { const sw = swing(moves, i, start); if (!best || rank > best.rank || (rank === best.rank && sw > best.sw)) best = { m, rank, sw } }
    if (isError(m.grade) && (!worst || m.drop >= worst.drop)) worst = m
  })
  return { best: best?.m, worst }
}
