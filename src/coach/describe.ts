import { tr } from '../i18n'
import { Chess, type Color, type Move, type Square } from 'chess.js'
import { other, playLine } from '../core/game'
import { PIECE, VAL, exchangeGain, fileOf, files, hanging, outposts, passTurn, pawnStructure, pieces, pins, relRank } from './features'

export type Motif = 'mate' | 'fork' | 'pin' | 'discoveredAttack' | 'hangingPiece' | 'backRankMate' | 'promotion' | 'capture'

/** Valuable or loose enemy pieces that the piece on `s` attacks. */
export function targets(fen: string, s: Square): { square: Square; type: string }[] {
  const c = new Chess(fen), me = c.get(s)
  if (!me) return []
  return pieces(c)
    .filter((p) => p.color !== me.color && p.type !== 'p' && c.attackers(p.square, me.color).includes(s))
    .filter((p) => p.type === 'k' || VAL[p.type] > VAL[me.type] || !c.isAttacked(p.square, p.color))
}
const targetsOf = (fen: string, s: Square, c: Color) => (new Chess(fen).get(s)?.color === c ? targets(fen, s).map((t) => t.square) : [])

export function moveMotifs(m: Move): Motif[] {
  const out: Motif[] = []
  const after = new Chess(m.after), foe = other(m.color)
  if (after.isCheckmate()) {
    out.push('mate')
    const k = after.findPiece({ type: 'k', color: foe })[0] as Square
    if (relRank(k, foe) === 1 && relRank(m.to, foe) === 1 && (m.piece === 'r' || m.piece === 'q' || m.promotion)) out.push('backRankMate')
    return out
  }
  if (m.promotion) out.push('promotion')
  if (m.captured && exchangeGain(m.before, m.to).gain >= 0.9) out.push('hangingPiece')
  else if (m.captured) out.push('capture')
  if (exchangeGain(m.after, m.to).gain < 0.9 && targets(m.after, m.to).length >= 2) out.push('fork')
  const key = (p: { pinned: string; by: string }) => p.pinned + p.by
  const before = new Set(pins(m.before).map(key))
  if (pins(m.after).some((p) => p.color === foe && p.by === m.to && !before.has(key(p)))) out.push('pin')
  if (!m.isKingsideCastle() && !m.isQueensideCastle()) {
    const line = pieces(after).filter((p) => p.color === m.color && 'brq'.includes(p.type) && p.square !== m.to)
    if (line.some((p) => { const b = new Set<string>(targetsOf(m.before, p.square, m.color)); return targets(m.after, p.square).some((t) => !b.has(t.square) && after.get(t.square)!.type !== 'p') && passesThrough(p.square, m.from) })) out.push('discoveredAttack')
  }
  return out
}
/** Was `via` on a line that starts at `from`? */
function passesThrough(from: string, via: string) {
  const dx = Math.abs(fileOf(from) - fileOf(via)), dy = Math.abs(+from[1] - +via[1])
  return dx === 0 || dy === 0 || dx === dy
}

export const MOTIF_TEXT: Record<Motif, string> = {
  mate: tr`gives checkmate`, fork: tr`attacks two targets at once`, pin: tr`creates a pin`, discoveredAttack: tr`uncovers an attack`, hangingPiece: tr`wins material that was not sufficiently protected`,
  backRankMate: tr`uses the weak back rank`, promotion: tr`promotes a pawn`, capture: 'exchanges',
}
export const list = (a: string[]) => (a.length <= 1 ? a.join('') : tr`${a.slice(0, -1).join(', ')} and ${a.at(-1)}`)

/** Purpose of a move in words. Every statement comes from a board check, not from guesswork. */
export function describeMove(m: Move): string[] {
  const out: string[] = []
  const mot = moveMotifs(m), foe = other(m.color), after = new Chess(m.after)
  if (mot.includes('mate')) return [tr`${m.san} is checkmate.`]
  if (m.isKingsideCastle() || m.isQueensideCastle()) out.push(tr`It brings the king to safety and connects the rooks.`)
  if (mot.includes('hangingPiece')) out.push(tr`It captures the ${PIECE[m.captured!]} on ${m.to}, which was not sufficiently protected.`)
  else if (m.captured) out.push(tr`It ${VAL[m.piece] > VAL[m.captured] + 1 && after.isAttacked(m.to, foe) ? tr`gives up the ${PIECE[m.piece]} for the ${PIECE[m.captured]} on ${m.to}` : tr`exchanges on ${m.to}`}.`)
  if (m.promotion) out.push(tr`The pawn becomes a ${PIECE[m.promotion]}.`)
  if (mot.includes('fork')) out.push(tr`The ${PIECE[m.promotion ?? m.piece]} on ${m.to} attacks ${list(targets(m.after, m.to).map((t) => tr`the ${PIECE[t.type as 'p']} on ${t.square}`))} at the same time.`)
  if (m.san.includes('+')) out.push(tr`It comes with check, which limits the replies.`)
  if (mot.includes('pin')) {
    const p = pins(m.after).find((x) => x.by === m.to && x.color === foe)
    if (p) out.push(tr`It pins the piece on ${p.pinned} to the ${PIECE[after.get(p.to)!.type]} on ${p.to}.`)
  }
  if (mot.includes('discoveredAttack')) out.push(tr`By moving away it opens a line for a piece behind it.`)
  const hungBefore = hanging(m.before, m.color), hungAfter = new Set(hanging(m.after, m.color).map((h) => h.square))
  const saved = hungBefore.find((h) => h.square !== m.from && !hungAfter.has(h.square))
  if (saved) out.push(tr`It protects the ${PIECE[saved.type]} on ${saved.square}.`)
  if (hungBefore.some((h) => h.square === m.from) && !hungAfter.has(m.to)) out.push(tr`It moves the attacked ${PIECE[m.piece]} out of danger.`)
  const t = mot.includes('fork') ? null : threatens(m)
  if (t) out.push(t)
  if (!m.captured && (m.piece === 'n' || m.piece === 'b') && relRank(m.from, m.color) === 1 && relRank(m.to, m.color) > 1) out.push(tr`It develops the ${PIECE[m.piece]}.`)
  if ((m.piece === 'n' || m.piece === 'b') && outposts(m.after, m.color).some((o) => o.square === m.to)) out.push(tr`${m.to} is an outpost: no enemy pawn can chase the ${PIECE[m.piece]} away.`)
  if (m.piece === 'r') {
    const f = files(m.after), l = m.to[0]
    if (m.from[0] !== l) {
      if (f.open.includes(l)) out.push(tr`The rook takes the open ${l}-file.`)
      else if (f.half[m.color].includes(l)) out.push(targets(m.after, m.to).some((t) => t.type === 'p' && t.square[0] === l) ? tr`The rook goes to the half-open ${l}-file and looks at the pawn there.` : tr`The rook goes to the half-open ${l}-file.`)
    }
    if (relRank(m.to, m.color) === 7 && relRank(m.from, m.color) !== 7) out.push(tr`A rook on the seventh rank attacks pawns from behind and confines the king.`)
  }
  if (m.piece === 'p' && !m.promotion) {
    if (pawnStructure(m.after, m.color).passed.includes(m.to)) out.push(tr`The passed pawn advances to ${m.to}.`)
    else if (!m.captured && pieces(after).some((p) => p.color === foe && p.type === 'p' && after.attackers(p.square, m.color).includes(m.to))) out.push(tr`It is a pawn break: it challenges the enemy pawns and opens lines.`)
    else if (!m.captured && 'de'.includes(m.to[0]) && '45'.includes(m.to[1])) out.push(tr`It takes space in the centre.`)
  }
  if (m.piece === 'k' && !out.length && pieces(after).filter((p) => p.type !== 'p' && p.type !== 'k').length <= 4) out.push(tr`In the endgame the king is a fighting piece, and this brings it into play.`)
  if (!out.length) out.push(tr`It repositions the ${PIECE[m.piece]} without forcing matters.`)
  return out
}

/** What the mover would win next if the opponent passed. */
function threatens(m: Move): string | null {
  const p = passTurn(m.after)
  if (!p) return null
  const mate = new Chess(p).moves({ verbose: true }).find((x) => x.san.endsWith('#'))
  if (mate) return tr`It threatens mate with ${mate.san}.`
  const before = new Set(hanging(m.before, other(m.color)).map((h) => h.square))
  const h = hanging(m.after, other(m.color)).find((x) => !before.has(x.square) && x.type !== 'p')
  return h ? tr`It threatens the ${PIECE[h.type]} on ${h.square}.` : null
}

/** Motifs that appear for the side to move within a line. */
export function lineMotifs(fen: string, pv: string[], plies = 5): Motif[] {
  const out = new Set<Motif>()
  playLine(fen, pv.slice(0, plies)).forEach((m, i) => { if (i % 2 === 0) moveMotifs(m).forEach((x) => { if (x !== 'capture') out.add(x) }) })
  // a piece taken in an even trade is not a win of material
  if (out.has('hangingPiece') && lineGain(fen, pv) < 0.9) out.delete('hangingPiece')
  return [...out]
}
/** Material change for the side to move at the end of a line. */
export function lineGain(fen: string, pv: string[], plies = 8): number {
  const ms = playLine(fen, pv.slice(0, plies)), me = ms[0]?.color
  return ms.reduce((g, m) => { const v = (m.captured ? VAL[m.captured] : 0) + (m.promotion ? VAL[m.promotion] - 1 : 0); return g + (m.color === me ? v : -v) }, 0)
}
