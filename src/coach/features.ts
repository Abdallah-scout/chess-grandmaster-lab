import { tr } from '../i18n'
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { other, turnOf } from '../core/game'

export const VAL: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3.25, r: 5, q: 9, k: 0 }
export const PIECE: Record<PieceSymbol, string> = { p: tr`pawn`, n: tr`knight`, b: tr`bishop`, r: tr`rook`, q: tr`queen`, k: tr`king` }
export const SIDE = (c: Color) => (c === 'w' ? tr`White` : tr`Black`)
const FILES = 'abcdefgh'
export const SQUARES: Square[] = Array.from({ length: 64 }, (_, i) => (FILES[i % 8] + (8 - Math.floor(i / 8))) as Square)
export const fileOf = (s: string) => s.charCodeAt(0) - 97
export const rankOf = (s: string) => +s[1]
export const sq = (f: number, r: number): Square | null => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? ((FILES[f] + r) as Square) : null)
/** rank as seen by a colour: 1 = own back rank */
export const relRank = (s: string, c: Color) => (c === 'w' ? rankOf(s) : 9 - rankOf(s))
export const isLight = (s: string) => (fileOf(s) + rankOf(s)) % 2 === 0

export interface P { square: Square; type: PieceSymbol; color: Color }
export function pieces(c: Chess): P[] { return c.board().flat().filter(Boolean) as P[] }

/** Same position with the other side to move, or null when that is impossible (the mover is in check). */
export function passTurn(fen: string): string | null {
  const f = fen.split(' ')
  const c = new Chess(fen)
  if (c.inCheck()) return null
  f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'
  const out = f.join(' ')
  try { new Chess(out); return out } catch { return null }
}

/** Static exchange: material the side to move wins by capturing on `target`, with every recapture legal. Pins are respected. */
export function exchangeGain(fen: string, target: Square): { gain: number; first?: string } {
  const c = new Chess(fen)
  const rec = (depth: number): { gain: number; first?: string } => {
    const caps = c.moves({ verbose: true }).filter((m) => m.to === target && m.captured && !m.isEnPassant())
    if (!caps.length || depth > 10) return { gain: 0 }
    caps.sort((a, b) => VAL[a.piece] - VAL[b.piece] || (a.piece === 'k' ? 1 : 0))
    const m = caps.find((x) => x.piece !== 'k') ?? caps[0]
    const promo = m.promotion ? VAL[m.promotion] - 1 : 0
    c.move(m)
    const g = VAL[m.captured!] + promo - rec(depth + 1).gain
    c.undo()
    return g > 0 ? { gain: g, first: m.lan } : { gain: 0 }
  }
  return rec(0)
}

export interface Hanging { square: Square; type: PieceSymbol; color: Color; gain: number; by: string }
/** Pieces of `color` that lose material if the opponent captures them now. */
export function hanging(fen: string, color: Color): Hanging[] {
  const f = turnOf(fen) === color ? passTurn(fen) : fen
  if (!f) return []
  return pieces(new Chess(f)).filter((p) => p.color === color && p.type !== 'k').flatMap((p) => {
    const g = exchangeGain(f, p.square)
    return g.gain >= 0.9 ? [{ ...p, gain: g.gain, by: g.first! }] : []
  }).sort((a, b) => b.gain - a.gain)
}

export interface Structure { isolated: Square[]; doubled: Square[]; backward: Square[]; passed: Square[]; islands: number; candidates: Square[] }
export function pawnStructure(fen: string, color: Color): Structure {
  const ps = pieces(new Chess(fen)).filter((p) => p.type === 'p')
  const mine = ps.filter((p) => p.color === color), theirs = ps.filter((p) => p.color !== color)
  const onFile = (arr: P[], f: number) => arr.filter((p) => fileOf(p.square) === f)
  const dir = color === 'w' ? 1 : -1
  const ahead = (from: Square, p: P) => (rankOf(p.square) - rankOf(from)) * dir > 0
  const isolated: Square[] = [], doubled: Square[] = [], backward: Square[] = [], passed: Square[] = []
  for (const p of mine) {
    const f = fileOf(p.square)
    const nb = [...onFile(mine, f - 1), ...onFile(mine, f + 1)]
    const iso = nb.length === 0
    if (iso) isolated.push(p.square)
    if (onFile(mine, f).some((q) => q.square !== p.square && ahead(p.square, q))) doubled.push(p.square)
    if (![f - 1, f, f + 1].some((x) => onFile(theirs, x).some((q) => ahead(p.square, q))) && !onFile(mine, f).some((q) => q.square !== p.square && ahead(p.square, q))) passed.push(p.square)
    else if (!iso && nb.every((q) => ahead(p.square, q))) {
      const stop = sq(f, rankOf(p.square) + dir)
      if (stop && theirs.some((q) => Math.abs(fileOf(q.square) - f) === 1 && rankOf(q.square) - rankOf(stop) === dir) && !onFile(theirs, f).some((q) => ahead(p.square, q))) backward.push(p.square)
    }
  }
  let islands = 0
  for (let f = 0; f < 8; f++) if (onFile(mine, f).length && !onFile(mine, f - 1).length) islands++
  return { isolated, doubled, backward, passed, islands, candidates: [] }
}

export function files(fen: string) {
  const ps = pieces(new Chess(fen)).filter((p) => p.type === 'p')
  const open: string[] = [], half: Record<Color, string[]> = { w: [], b: [] }
  for (let f = 0; f < 8; f++) {
    const w = ps.some((p) => p.color === 'w' && fileOf(p.square) === f), b = ps.some((p) => p.color === 'b' && fileOf(p.square) === f)
    if (!w && !b) open.push(FILES[f]); else if (!w) half.w.push(FILES[f]); else if (!b) half.b.push(FILES[f])
  }
  return { open, half }
}

/** Squares on ranks 4-6 (own view) protected by an own pawn that no enemy pawn can ever attack. */
export function outposts(fen: string, color: Color): { square: Square; occupied?: PieceSymbol }[] {
  const c = new Chess(fen)
  const ps = pieces(c)
  const dir = color === 'w' ? 1 : -1
  return SQUARES.filter((s) => { const r = relRank(s, color); return r >= 4 && r <= 6 }).flatMap((s) => {
    const f = fileOf(s), r = rankOf(s)
    const guarded = [f - 1, f + 1].some((x) => { const q = sq(x, r - dir); const p = q && c.get(q); return p && p.type === 'p' && p.color === color })
    const chase = ps.some((p) => p.type === 'p' && p.color !== color && Math.abs(fileOf(p.square) - f) === 1 && (rankOf(p.square) - r) * dir > 0)
    const here = c.get(s)
    if (!guarded || chase || (here && (here.color !== color || here.type === 'p'))) return []
    return [{ square: s, occupied: here?.type }]
  })
}
/** Holes: squares in a camp (own ranks 3-4) that its pawns can no longer guard. */
export function holes(fen: string, color: Color): Square[] {
  const ps = pieces(new Chess(fen)).filter((p) => p.type === 'p' && p.color === color)
  return SQUARES.filter((s) => {
    const r = relRank(s, color), f = fileOf(s)
    if (r < 3 || r > 4 || f < 2 || f > 5) return false
    return !ps.some((p) => Math.abs(fileOf(p.square) - f) === 1 && relRank(p.square, color) < r)
  })
}

export interface Mob { square: Square; type: PieceSymbol; moves: number; score: number }
/** Mobility relative to what the piece can normally do; undeveloped pieces are marked down. */
export function activity(fen: string, color: Color): Mob[] {
  const f = turnOf(fen) === color ? fen : passTurn(fen)
  if (!f) return []
  const c = new Chess(f)
  const norm: Record<string, number> = { n: 5, b: 7, r: 8, q: 14 }
  return pieces(c).filter((p) => p.color === color && norm[p.type]).map((p) => {
    const ms = c.moves({ square: p.square, verbose: true })
    const safe = ms.filter((m) => { const a = c.attackers(m.to, other(color)); return !a.some((s) => VAL[c.get(s)!.type] < VAL[p.type] && c.get(s)!.type !== 'k') })
    let score = safe.length / norm[p.type]
    if ((p.type === 'n' || p.type === 'b') && relRank(p.square, color) === 1) score -= 0.4
    if (p.type === 'n' && (fileOf(p.square) === 0 || fileOf(p.square) === 7)) score -= 0.15
    return { square: p.square, type: p.type, moves: safe.length, score }
  }).sort((a, b) => a.score - b.score)
}

export interface KingSafety { square: Square; shield: number; openFiles: string[]; attackers: number; castled: boolean; danger: number }
export function kingSafety(fen: string, color: Color): KingSafety {
  const c = new Chess(fen)
  const k = c.findPiece({ type: 'k', color })[0] as Square
  const f = fileOf(k), r = rankOf(k), dir = color === 'w' ? 1 : -1
  let shield = 0
  for (const x of [f - 1, f, f + 1]) for (const d of [1, 2]) { const s = sq(x, r + d * dir); const p = s && c.get(s); if (p && p.type === 'p' && p.color === color) { shield += d === 1 ? 1 : 0.5; break } }
  const fl = files(fen)
  const openFiles = [f - 1, f, f + 1].filter((x) => x >= 0 && x < 8).map((x) => FILES[x]).filter((x) => fl.open.includes(x) || fl.half[color].includes(x))
  const zone = new Set<string>(), attackersSet = new Set<Square>()
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1, 2]) { const s = sq(f + dx, r + dy * dir); if (s) zone.add(s) }
  zone.forEach((s) => c.attackers(s as Square, other(color)).forEach((a) => { if (c.get(a)!.type !== 'p' && c.get(a)!.type !== 'k') attackersSet.add(a) }))
  const queens = c.findPiece({ type: 'q', color: other(color) }).length
  const danger = (attackersSet.size * 1.2 + openFiles.length * 0.8 + (3 - Math.min(3, shield)) * 0.7) * (queens ? 1 : 0.4)
  return { square: k, shield, openFiles, attackers: attackersSet.size, castled: f >= 6 || f <= 2, danger }
}

export function material(fen: string) {
  const ps = pieces(new Chess(fen))
  const count = (c: Color) => { const o: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 }; ps.filter((p) => p.color === c).forEach((p) => o[p.type]++); return o }
  const w = count('w'), b = count('b')
  const sum = (o: Record<PieceSymbol, number>) => o.p + 3 * o.n + 3 * o.b + 5 * o.r + 9 * o.q
  return { w, b, diff: sum(w) - sum(b) }
}
export function materialText(fen: string): string {
  const { w, b, diff } = material(fen)
  const parts: string[] = []
  for (const t of ['q', 'r', 'b', 'n', 'p'] as const) { const d = w[t] - b[t]; if (d) parts.push(tr`${d > 0 ? tr`White` : tr`Black`} has ${Math.abs(d)} extra ${PIECE[t]}${Math.abs(d) > 1 ? 's' : ''}`) }
  if (!parts.length) return tr`Material is equal.`
  return `${parts.join('; ')}${Math.abs(diff) < 1 ? tr` (about equal in value)` : ''}.`
}
export function space(fen: string, color: Color): number {
  return pieces(new Chess(fen)).filter((p) => p.type === 'p' && p.color === color && fileOf(p.square) >= 2 && fileOf(p.square) <= 5).reduce((n, p) => n + Math.max(0, relRank(p.square, color) - 2), 0)
}
export function developed(fen: string, color: Color): number {
  const home = color === 'w' ? ['b1', 'g1', 'c1', 'f1'] : ['b8', 'g8', 'c8', 'f8']
  const c = new Chess(fen)
  return 4 - home.filter((s) => { const p = c.get(s as Square); return p && p.color === color && (p.type === 'n' || p.type === 'b') }).length
}
export function bishops(fen: string, color: Color) {
  const ps = pieces(new Chess(fen))
  const mine = ps.filter((p) => p.type === 'b' && p.color === color)
  const pawns = ps.filter((p) => p.type === 'p' && p.color === color)
  return mine.map((b) => { const same = pawns.filter((p) => isLight(p.square) === isLight(b.square)); const centre = same.filter((p) => fileOf(p.square) >= 2 && fileOf(p.square) <= 5).length; return { square: b.square, light: isLight(b.square), sameColour: same.length, bad: pawns.length >= 4 && same.length / pawns.length >= 0.6 && centre >= 2 } })
}
/** Pieces that may not move without exposing the king or a more valuable piece. */
export function pins(fen: string): { pinned: Square; by: Square; to: Square; absolute: boolean; color: Color }[] {
  const c = new Chess(fen), out: ReturnType<typeof pins> = []
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
  for (const p of pieces(c)) {
    if (!'brq'.includes(p.type)) continue
    dirs.forEach(([dx, dy], i) => {
      if ((p.type === 'r' && i > 3) || (p.type === 'b' && i < 4)) return
      let first: P | null = null
      for (let n = 1; n < 8; n++) {
        const s = sq(fileOf(p.square) + dx * n, rankOf(p.square) + dy * n)
        if (!s) break
        const q = c.get(s)
        if (!q) continue
        if (q.color === p.color) break
        if (!first) { first = { ...q, square: s }; continue }
        if (first.type !== 'p' && (q.type === 'k' || (VAL[q.type] > VAL[first.type] && VAL[q.type] > VAL[p.type]))) out.push({ pinned: first.square, by: p.square, to: s, absolute: q.type === 'k', color: first.color })
        break
      }
    })
  }
  return out
}
