import { tr } from '../i18n'
import type { Color } from 'chess.js'
import { forWhite, toCp, winPct, type Analysis, type Score } from './uci'

export type Grade = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
/** Thresholds are drops in expected result (percentage points). A drop of 10 means the winning chances fell by ten points. */
export interface Thresholds { excellent: number; good: number; inaccuracy: number; mistake: number }
export const DEFAULT_THRESHOLDS: Thresholds = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20 }
export const GRADES: Grade[] = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder']
export const GRADE_INFO: Record<Grade, { label: string; mark: string; nag?: number }> = {
  best: { label: tr`Best`, mark: '★' }, excellent: { label: tr`Excellent`, mark: '✓' }, good: { label: tr`Good`, mark: '·' },
  inaccuracy: { label: tr`Inaccuracy`, mark: '?!', nag: 6 }, mistake: { label: tr`Mistake`, mark: '?', nag: 2 }, blunder: { label: tr`Blunder`, mark: '??', nag: 4 },
}
export const isError = (g: Grade) => g === 'inaccuracy' || g === 'mistake' || g === 'blunder'

/** `before`: best score for the mover. `after`: score for the mover once the move is played. */
export function grade(before: Score, after: Score, playedBest: boolean, t: Thresholds = DEFAULT_THRESHOLDS): { grade: Grade; drop: number; cpLoss: number } {
  const drop = Math.max(0, winPct(before) - winPct(after))
  const cpLoss = Math.max(0, Math.min(1000, toCp(before)) - Math.min(1000, toCp(after)))
  const g: Grade = playedBest ? 'best' : drop < t.excellent ? 'excellent' : drop < t.good ? 'good' : drop < t.inaccuracy ? 'inaccuracy' : drop < t.mistake ? 'mistake' : 'blunder'
  return { grade: g, drop: playedBest ? 0 : drop, cpLoss: playedBest ? 0 : cpLoss }
}
export const moverScore = (s: Score): Score => (s.mate !== undefined ? { mate: -s.mate } : { cp: -(s.cp ?? 0) }) // score after the move, seen by the mover
/** `mate: 0` after a move means the mover has just given mate. */
export function afterMove(a: Analysis): Score {
  const l = a.lines[0]
  if (!l) return { cp: 0 }
  return l.mate === 0 ? { mate: 1 } : moverScore(l)
}
export const whiteScore = (a: Analysis, turn: Color): Score => {
  const l = a.lines[0]
  if (!l) return { cp: 0 }
  return l.mate === 0 ? { mate: turn === 'w' ? -1 : 1 } : forWhite(l, turn)
}
