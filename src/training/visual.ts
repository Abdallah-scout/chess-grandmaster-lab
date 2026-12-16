import { tr } from '../i18n'
import { Chess, type Square } from 'chess.js'
import { PIECE, SIDE } from '../coach/features'

export interface Follow { start: string; end: string; line: string[]; kind: 'where' | 'what' | 'check'; question: string; options: string[]; answer: string; square: Square }
/** Takes a stretch of a real game and asks about the position after `plies` moves. The answer always depends on the moves. */
export function makeFollow(sans: string[], plies: number, rand: () => number = Math.random): Follow | null {
  const from = 8 + Math.floor(rand() * Math.max(1, Math.min(50, sans.length - plies - 10)))
  if (sans.length < from + plies) return null
  const c = new Chess()
  for (const s of sans.slice(0, from)) c.move(s)
  const start = c.fen(), ms = sans.slice(from, from + plies).map((s) => c.move(s)), end = c.fen(), before = new Chess(start)
  const base = { start, end, line: ms.map((m) => m.lan) }
  const at = (g: Chess, s: Square) => { const p = g.get(s); return p ? `${SIDE(p.color)} ${PIECE[p.type]}` : tr`Empty` }
  const changed = [...new Set(ms.flatMap((m) => [m.from, m.to]))].filter((s) => at(before, s) !== at(c, s))
  if (!changed.length) return null
  const r = rand()
  if (r < 0.45) {
    // a piece that moved and can be named without ambiguity
    const moved = changed.map((s) => ({ s, p: c.get(s) })).filter((x) => x.p && c.findPiece({ type: x.p.type, color: x.p.color }).length === 1)
    const x = moved[Math.floor(rand() * moved.length)]
    if (x?.p) return { ...base, kind: 'where', question: tr`Where is the ${SIDE(x.p.color)} ${PIECE[x.p.type]} now?`, options: [], answer: x.s, square: x.s }
  }
  const s = changed[Math.floor(rand() * changed.length)], answer = at(c, s)
  const opts = new Set([answer, at(before, s), tr`Empty`])
  for (const o of [tr`White knight`, tr`Black pawn`, tr`White bishop`, tr`Black knight`, tr`White pawn`]) { if (opts.size >= 4) break; opts.add(o) }
  return { ...base, kind: 'what', question: tr`What stands on ${s} now?`, options: [...opts].sort(), answer, square: s }
}
