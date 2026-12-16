import { Chess, type Move, type Square } from 'chess.js'
import { sfx } from './engine'
import type { SoundEvent, SoundOpts } from './types'

const boardOf = (fen: string) => fen.split(' ')[0]
/** The move that leads from one position to the next, or null when the board jumped (stepping back, a new position). */
export function moveBetween(prev: string, fen: string, last: { from: string; to: string }): Move | null {
  try {
    const type = new Chess(fen).get(last.to as Square)?.type, c = new Chess(prev), m = c.move({ from: last.from, to: last.to, promotion: type })
    return boardOf(c.fen()) === boardOf(fen) ? m : null
  } catch { return null }
}
/** What a move sounds like. A jump is a plain knock. */
export function soundsOf(m: Move | null, to: string, flip: boolean): [SoundEvent, SoundOpts][] {
  const o = { square: to, flip }
  if (!m) return [['move', o]]
  const out: [SoundEvent, SoundOpts][] = []
  if (m.captured) out.push(['capture', { ...o, piece: m.captured }])
  else if (m.isKingsideCastle() || m.isQueensideCastle()) out.push(['castle', o])
  if (m.promotion) out.push(['promote', o])
  if (/[+#]$/.test(m.san)) out.push(['check', o])
  return out.length ? out : [['move', o]]
}
export function moveSound(prev: string, fen: string, last: { from: string; to: string }, flip: boolean): void {
  for (const [e, o] of soundsOf(moveBetween(prev, fen, last), last.to, flip)) sfx(e, o)
}
