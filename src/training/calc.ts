import { tr } from '../i18n'
import { Chess } from 'chess.js'
import { parseUci, playLine } from '../core/game'

export interface LineGrade { candidate: 0 | 1; depth: number; accuracy: number; defence: number; missed: string | null }
/** Compares a calculated line with the solution, ply by ply. Any checkmate at your last move counts as complete. */
export function gradeLine(fen: string, sol: string[], line: string[], cands: string[]): LineGrade {
  let depth = 0
  while (depth < sol.length && line[depth] === sol[depth]) depth++
  const c = new Chess(fen)
  let mateAt = -1
  for (let i = 0; i < line.length; i++) { c.move(parseUci(line[i])); if (c.isCheckmate() && i % 2 === 0 && i <= depth) { mateAt = i; break } }
  // a different mating move at the point where the solution also finishes is a full solution
  if (mateAt >= 0 && mateAt >= sol.length - 1) depth = sol.length
  const replies = sol.filter((_, i) => i % 2 === 1), seen = replies.filter((_, i) => depth > i * 2 + 1).length
  let missed: string | null = null
  if (depth < sol.length) {
    const ms = playLine(fen, sol), want = ms[depth].san, own = line[depth] ? playLine(fen, line)[depth]?.san : null
    missed = depth % 2 === 1
      ? own ? tr`You expected ${own}. The stronger defence is ${want}.` : tr`Your line stops before the opponent’s best reply, ${want}.`
      : own ? (depth === 0 ? tr`The line starts with ${want}, not ${own}.` : tr`After ${ms[depth - 1].san} the follow-up is ${want}, not ${own}.`) : tr`The line continues with ${want}.`
  }
  return { candidate: cands.includes(sol[0]) ? 1 : 0, depth, accuracy: depth / sol.length, defence: replies.length ? seen / replies.length : 1, missed }
}
