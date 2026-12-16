import { tr } from '../i18n'
import { Chess, type Color, type Move, type Square } from 'chess.js'
import { playLine, positionKey, turnOf } from '../core/game'
import { OPENINGS } from '../data/openings'
import type { Analysis, Line } from './uci'
import { toCp } from './uci'
import type { Engine } from './engine'

export type StyleId = 'attacker' | 'defender' | 'positional' | 'tactical' | 'endgame' | 'opening' | 'balanced'
interface Weights { check: number; capture: number; kingZone: number; pawnStorm: number; trade: number; retreat: number; centre: number; quiet: number; sacrifice: number; kingSafety: number; mobility: number }
const W0: Weights = { check: 0, capture: 0, kingZone: 0, pawnStorm: 0, trade: 0, retreat: 0, centre: 0, quiet: 0, sacrifice: 0, kingSafety: 0, mobility: 0 }
export interface Style { id: StyleId; name: string; about: string; weights: Weights; book: (o: { sharp: number }) => number; bookPlies: number; /** extra search depth by phase */ phase: { opening: number; middle: number; end: number } }

const near = (t: number) => (o: { sharp: number }) => 1 / (1 + Math.abs(o.sharp - t))
export const STYLES: Style[] = [
  { id: 'balanced', name: tr`Balanced`, about: tr`Plays the move the engine rates highest within its level. No preferences.`, weights: W0, book: () => 1, bookPlies: 12, phase: { opening: 0, middle: 0, end: 0 } },
  { id: 'attacker', name: tr`Attacker`, about: tr`Brings pieces toward your king, pushes pawns at it and gives material for open lines.`, weights: { ...W0, check: 40, kingZone: 16, pawnStorm: 22, sacrifice: 35, trade: -25, mobility: 1 }, book: near(9), bookPlies: 14, phase: { opening: 0, middle: 1, end: -2 } },
  { id: 'defender', name: tr`Defender`, about: tr`Keeps the king covered, trades when under pressure and waits for you to overreach.`, weights: { ...W0, trade: 28, kingSafety: 18, retreat: 8, quiet: 8, sacrifice: -50 }, book: near(2), bookPlies: 14, phase: { opening: 0, middle: 1, end: 0 } },
  { id: 'positional', name: tr`Strategist`, about: tr`Improves pieces, controls the centre and avoids forcing play.`, weights: { ...W0, centre: 12, quiet: 22, mobility: 3, check: -15, sacrifice: -15 }, book: near(3), bookPlies: 16, phase: { opening: 0, middle: 0, end: 1 } },
  { id: 'tactical', name: tr`Tactician`, about: tr`Prefers checks, captures and threats, and steers into complicated positions.`, weights: { ...W0, check: 25, capture: 18, sacrifice: 20, mobility: 4, trade: -20 }, book: near(8), bookPlies: 10, phase: { opening: 0, middle: 2, end: -1 } },
  { id: 'endgame', name: tr`Endgame specialist`, about: tr`Trades queens and pieces early and becomes much stronger once the board empties.`, weights: { ...W0, trade: 45, capture: 6, quiet: 4 }, book: near(2), bookPlies: 10, phase: { opening: -1, middle: -1, end: 5 } },
  { id: 'opening', name: tr`Opening specialist`, about: tr`Knows its theory deep into the game and is sharpest in the first twenty moves.`, weights: { ...W0, centre: 8, mobility: 2 }, book: () => 1, bookPlies: 30, phase: { opening: 4, middle: 0, end: -2 } },
]
export const styleById = (id: StyleId) => STYLES.find((s) => s.id === id) ?? STYLES[0]

/** Ten difficulty steps. They are search settings, not ratings. */
export interface Level { level: number; depth: number; movetime: number; multipv: number; window: number; temperature: number; slip: number }
export const LEVELS: Level[] = [
  { level: 1, depth: 1, movetime: 150, multipv: 8, window: 420, temperature: 170, slip: 0.28 },
  { level: 2, depth: 2, movetime: 150, multipv: 8, window: 300, temperature: 120, slip: 0.2 },
  { level: 3, depth: 3, movetime: 200, multipv: 7, window: 220, temperature: 90, slip: 0.13 },
  { level: 4, depth: 4, movetime: 250, multipv: 6, window: 160, temperature: 65, slip: 0.08 },
  { level: 5, depth: 6, movetime: 350, multipv: 6, window: 110, temperature: 45, slip: 0.04 },
  { level: 6, depth: 8, movetime: 500, multipv: 5, window: 80, temperature: 32, slip: 0.02 },
  { level: 7, depth: 10, movetime: 800, multipv: 5, window: 55, temperature: 22, slip: 0 },
  { level: 8, depth: 13, movetime: 1200, multipv: 4, window: 40, temperature: 15, slip: 0 },
  { level: 9, depth: 17, movetime: 2500, multipv: 4, window: 28, temperature: 10, slip: 0 },
  { level: 10, depth: 24, movetime: 5000, multipv: 3, window: 15, temperature: 5, slip: 0 },
]

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const
const file = (s: string) => s.charCodeAt(0) - 97
const rank = (s: string) => +s[1] - 1
const dist = (a: string, b: string) => Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)))

export function phaseOf(fen: string): 'opening' | 'middle' | 'end' {
  const heavy = [...fen.split(' ')[0]].reduce((n, c) => n + (/[qrbn]/i.test(c) ? VAL[c.toLowerCase() as 'q'] : 0), 0)
  if (heavy <= 26) return 'end'
  return +fen.split(' ')[5] <= 12 && heavy >= 50 ? 'opening' : 'middle'
}

/** How much a style likes a legal move, in centipawn-like units. */
export function styleBonus(fen: string, m: Move, style: Style, scoreCp = 0): number {
  const w = style.weights
  const me = m.color, after = new Chess(m.after)
  const theirKing = after.findPiece({ type: 'k', color: me === 'w' ? 'b' : 'w' })[0] as Square
  const myKing = after.findPiece({ type: 'k', color: me })[0] as Square
  let b = 0
  const recapturable = after.isAttacked(m.to, after.turn())
  const trade = !!m.captured && recapturable && VAL[m.captured] >= VAL[m.piece] - 0.5
  if (m.san.includes('+') && !trade) b += w.check // a swap that happens to give check is still a swap
  if (m.captured) b += w.capture
  if (m.piece !== 'p' && m.piece !== 'k' && !trade) b += w.kingZone * Math.max(-3, Math.min(3, dist(m.from, theirKing) - dist(m.to, theirKing)))
  if (m.piece === 'p' && dist(m.to, theirKing) <= 4 && dist(m.to, myKing) > 2) b += w.pawnStorm
  if (trade && m.captured && m.captured !== 'p') b += w.trade * (m.captured === 'q' ? 1.6 : 1) * (style.id === 'defender' && scoreCp > 60 ? 0.3 : 1)
  if (recapturable && m.piece !== 'k' && VAL[m.piece] - (m.captured ? VAL[m.captured] : 0) >= 2) b += w.sacrifice
  if (!m.captured && !m.san.includes('+')) b += w.quiet
  const back = me === 'w' ? rank(m.from) - rank(m.to) : rank(m.to) - rank(m.from)
  if (m.piece !== 'p' && m.piece !== 'k' && back > 0) b += w.retreat
  const cdist = (s: string) => Math.max(Math.abs(file(s) - 3.5), Math.abs(rank(s) - 3.5))
  b += w.centre * (m.piece === 'k' ? 0 : cdist(m.from) - cdist(m.to))
  if (w.kingSafety) {
    if (m.isKingsideCastle() || m.isQueensideCastle()) b += w.kingSafety * 2
    if (m.piece === 'p' && dist(m.from, myKing) <= 1) b -= w.kingSafety
    if (m.piece !== 'p' && m.piece !== 'k') b += (w.kingSafety / 3) * Math.max(-2, Math.min(2, dist(m.from, myKing) - dist(m.to, myKing)))
  }
  if (w.mobility) {
    const f = m.after.split(' '); f[1] = me; f[3] = '-'
    try { b += w.mobility * 0.5 * (new Chess(f.join(' ')).moves().length - new Chess(fen).moves().length) } catch { /* null move impossible when giving check */ }
  }
  return b
}

/** Picks among sound candidates: engine loss decides the window, style and noise decide inside it. */
export function chooseMove(a: Analysis, style: Style, level: Level, rand: () => number = Math.random): string | null {
  const lines = a.lines.filter((l) => l.pv[0])
  if (!lines.length) return a.bestmove
  const best = toCp(lines[0])
  if (lines[0].mate !== undefined && lines[0].mate > 0 && lines[0].mate <= Math.ceil(level.level / 2)) return lines[0].pv[0]
  if (level.slip && rand() < level.slip) {
    const pool = lines.filter((l) => best - toCp(l) <= level.window * 2)
    return pool[Math.floor(rand() * pool.length)].pv[0]
  }
  const scored = lines.filter((l) => best - toCp(l) <= level.window).map((l: Line) => {
    const m = playLine(a.fen, [l.pv[0]])[0]
    // at high levels a preference may never cost more than the window allows
    const bonus = m ? Math.max(-level.window, Math.min(level.window, styleBonus(a.fen, m, style, best))) : 0
    return { uci: l.pv[0], v: toCp(l) - best + bonus }
  })
  const top = Math.max(...scored.map((s) => s.v))
  const weights = scored.map((s) => Math.exp((s.v - top) / level.temperature))
  let r = rand() * weights.reduce((x, y) => x + y, 0)
  for (let i = 0; i < scored.length; i++) { r -= weights[i]; if (r <= 0) return scored[i].uci }
  return scored[0].uci
}

// ---- opening book built from the academy's own lines ----
interface BookMove { uci: string; sharp: number; opening: string; ply: number }
let book: Map<string, BookMove[]> | null = null
function getBook() {
  if (book) return book
  book = new Map()
  for (const o of OPENINGS) for (const l of o.lines) {
    const c = new Chess()
    l.moves.split(' ').forEach((san, ply) => {
      const key = positionKey(c.fen())
      const m = c.move(san)
      const arr = book!.get(key) ?? []
      if (!arr.some((x) => x.uci === m.lan && x.opening === o.id)) arr.push({ uci: m.lan, sharp: o.sharp, opening: o.id, ply })
      book!.set(key, arr)
    })
  }
  return book
}
export function bookMoves(fen: string) { return getBook().get(positionKey(fen)) ?? [] }
export function bookMove(fen: string, style: Style, rand: () => number = Math.random): string | null {
  const ms = bookMoves(fen).filter((m) => m.ply < style.bookPlies)
  if (!ms.length) return null
  const w = ms.map((m) => style.book(m) ** 2)
  let r = rand() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < ms.length; i++) { r -= w[i]; if (r <= 0) return ms[i].uci }
  return ms[0].uci
}

export interface OpponentConfig { style: StyleId; level: number }
/** `clockMs`: the opponent's remaining time, so that it moves faster when short. */
export async function opponentMove(engine: Engine, fen: string, cfg: OpponentConfig, opts: { clockMs?: number; incMs?: number; signal?: AbortSignal; rand?: () => number } = {}): Promise<{ uci: string | null; book: boolean }> {
  const style = styleById(cfg.style), level = LEVELS[Math.max(0, Math.min(9, cfg.level - 1))]
  const fromBook = bookMove(fen, style, opts.rand)
  if (fromBook) return { uci: fromBook, book: true }
  const depth = Math.max(1, level.depth + (level.level >= 3 ? style.phase[phaseOf(fen)] : 0))
  const budget = opts.clockMs !== undefined ? Math.max(40, opts.clockMs / 30 + (opts.incMs ?? 0) * 0.6) : Infinity
  const a = await engine.analyse(fen, { depth, movetime: Math.round(Math.min(level.movetime, budget)), multipv: level.multipv, signal: opts.signal })
  if (opts.signal?.aborted) return { uci: null, book: false }
  return { uci: chooseMove(a, style, level, opts.rand), book: false }
}

/** Adaptive difficulty: one step up after a convincing run, one step down after losses. */
export function adaptLevel(level: number, recent: ('win' | 'draw' | 'loss')[]): number {
  const last = recent.slice(-3)
  const pts = last.reduce<number>((n, r) => n + (r === 'win' ? 1 : r === 'loss' ? -1 : 0), 0)
  if (last.length >= 2 && pts >= 2) return Math.min(10, level + 1)
  if (last.length >= 2 && pts <= -2) return Math.max(1, level - 1)
  return level
}
export const colorName = (c: Color) => (c === 'w' ? tr`White` : tr`Black`)
export const sideToMove = (fen: string) => colorName(turnOf(fen))
