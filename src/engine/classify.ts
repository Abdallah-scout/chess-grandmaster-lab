import { tr } from '../i18n'
import { Chess, type Color } from 'chess.js'
import { forWhite, toCp, winPct, type Analysis, type Score } from './uci'

export type Grade = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
/** Thresholds are drops in expected result (percentage points). A drop of 10 means the winning chances fell by ten points. */
export interface Thresholds { excellent: number; good: number; inaccuracy: number; mistake: number }
export const DEFAULT_THRESHOLDS: Thresholds = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20 }
export const GRADES: Grade[] = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder']
export const GRADE_INFO: Record<BadgeKind, { label: string; mark: string; nag?: number }> = {
  brilliant: { label: tr`Brilliant`, mark: '!!', nag: 3 }, great: { label: tr`Great`, mark: '!', nag: 1 }, book: { label: tr`Book`, mark: '=' },
  best: { label: tr`Best`, mark: '★' }, excellent: { label: tr`Excellent`, mark: '✓' }, good: { label: tr`Good`, mark: '·' },
  inaccuracy: { label: tr`Inaccuracy`, mark: '?!', nag: 6 }, mistake: { label: tr`Mistake`, mark: '?', nag: 2 }, blunder: { label: tr`Blunder`, mark: '??', nag: 4 },
}
export const isError = (g: Grade) => g === 'inaccuracy' || g === 'mistake' || g === 'blunder'

/** What a move is shown as: the grades, plus great, brilliant and book. */
export type BadgeKind = Grade | 'great' | 'brilliant' | 'book'
export const BADGE_KINDS: BadgeKind[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'blunder']
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const
/** Pieces (not pawns) the mover wins (positive) or gives up (negative) along the first `plies` of a line. */
export function netMaterial(fen: string, pv: string[], plies = 6): number {
  const c = new Chess(fen), me = c.turn()
  let net = 0
  for (const u of pv.slice(0, plies)) {
    const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] as 'q' | undefined })
    if (!m) break
    const v = (m.captured && m.captured !== 'p' ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion] - 1 : 0)
    net += m.color === me ? v : -v
  }
  return net
}
/**
 * Badge of a reviewed move; the grade itself is still `grade()`. Book (a known opening move) comes first. Rules in docs/game-feel-audit.md.
 * great: the first choice, the second line loses at least 10 points of expected result, more than one legal move, and not simply taking back.
 * brilliant: the first choice, is at least a minor piece down after the third and the fifth half-move, in the engine's line or in the game itself, from a position under 90 and still at least 50 afterwards.
 */
export function badgeOf(fen: string, uci: string, before: Analysis, after: Analysis, g: Grade, book?: boolean, o: { recapture?: boolean; played?: string[] } = {}): BadgeKind {
  const best = before.lines[0], second = before.lines[1]
  if (book && !isError(g)) return 'book'
  if (!best || best.pv[0] !== uci) return g
  if (winPct(best) < 90 && winPct(afterMove(after)) >= 50 && [best.pv, o.played ?? []].some((l) => l.length > 1 && [3, 5].every((n) => netMaterial(fen, l, n) <= -3))) return 'brilliant'
  if (second && !o.recapture && new Chess(fen).moves().length > 1 && winPct(best) - winPct(second) >= 10) return 'great'
  return g
}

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
