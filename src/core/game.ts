import { tr } from '../i18n'
import { Chess, type Color, type Move, type Square } from 'chess.js'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export interface Node {
  id: number
  parent: Node | null
  children: Node[] // children[0] is the main continuation
  fen: string
  ply: number // plies from the start position of this game
  san?: string
  uci?: string
  move?: Move
  comment?: string
  nag?: number
  clock?: number // seconds left after the move, from [%clk]
}

export type DrawReason = 'stalemate' | 'insufficient material' | 'fivefold repetition' | '75-move rule' | 'threefold repetition' | 'fifty-move rule' | 'agreement'
export type Outcome =
  | { over: false; claimable?: 'threefold repetition' | 'fifty-move rule' }
  | { over: true; result: '1-0' | '0-1' | '1/2-1/2'; reason: string }

export const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')
export const parseUci = (u: string) => ({ from: u.slice(0, 2) as Square, to: u.slice(2, 4) as Square, promotion: u[4] as 'q' | 'r' | 'b' | 'n' | undefined })
export const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w')
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')

/** Position identity for repetition: placement, side, castling, and en passant only when a capture is legal. */
export function positionKey(fen: string): string {
  const [board, turn, castle, ep] = fen.split(' ')
  if (ep === '-') return `${board} ${turn} ${castle} -`
  const legalEp = new Chess(fen).moves({ verbose: true }).some((m) => m.isEnPassant())
  return `${board} ${turn} ${castle} ${legalEp ? ep : '-'}`
}

/** Returns an error message, or null when the FEN is a legal position. */
export function fenError(fen: string): string | null {
  const f = fen.trim()
  try {
    const c = new Chess(f)
    const waiting = other(c.turn())
    const king = c.findPiece({ type: 'k', color: waiting })[0]
    if (king && c.isAttacked(king, c.turn())) return tr`The side that is not to move is in check, so this position is impossible.`
    return null
  } catch (e) {
    return (e as Error).message.replace(/^Invalid FEN: /, '')
  }
}

/** Plays a UCI line, returning the moves; stops at the first illegal move. The chess rules library is the only authority. */
export function playLine(fen: string, ucis: string[]): Move[] {
  const c = new Chess(fen)
  const out: Move[] = []
  for (const u of ucis) {
    try { out.push(c.move(parseUci(u))) } catch { break }
  }
  return out
}

export function lineToText(fen: string, ucis: string[], max = 12): string {
  const [, turn, , , , full] = fen.split(' ')
  let n = +full || 1, w = turn !== 'b', s = ''
  playLine(fen, ucis.slice(0, max)).forEach((m, i) => {
    s += w ? `${n}. ${m.san} ` : i === 0 ? `${n}... ${m.san} ` : `${m.san} `
    if (!w) n++
    w = !w
  })
  return s.trim()
}

/**
 * The single source of truth for a game. Board, notation, engine position and
 * history are all derived from `current`, so they cannot disagree.
 */
export class Game {
  root: Node
  current: Node
  headers: Record<string, string>
  private nextId = 1
  /** set when a game ends off the board: resignation, time, agreement */
  ended: { result: '1-0' | '0-1' | '1/2-1/2'; reason: string } | null = null

  constructor(fen: string = START_FEN, headers: Record<string, string> = {}) {
    const err = fenError(fen)
    if (err) throw new Error(err)
    this.root = { id: 0, parent: null, children: [], fen: new Chess(fen.trim()).fen(), ply: 0 }
    this.current = this.root
    this.headers = headers
  }

  get fen() { return this.current.fen }
  get turn() { return turnOf(this.fen) }
  get canUndo() { return !!this.current.parent }
  get canRedo() { return this.current.children.length > 0 }
  chess() { return new Chess(this.fen) }
  legalMoves(): Move[] { return this.chess().moves({ verbose: true }) }

  /** Nodes from the root (excluded) to the given node. */
  path(node: Node = this.current): Node[] {
    const p: Node[] = []
    for (let n: Node | null = node; n?.parent; n = n.parent) p.unshift(n)
    return p
  }
  mainline(): Node[] {
    const out: Node[] = []
    for (let n = this.root.children[0]; n; n = n.children[0]) out.push(n)
    return out
  }

  /** Returns the new node, or null if the move is illegal. Replaying an existing move follows it. */
  move(m: string | { from: string; to: string; promotion?: string }): Node | null {
    const c = this.chess()
    let mv: Move
    try { mv = c.move(m) } catch { return null }
    const uci = uciOf(mv)
    const existing = this.current.children.find((n) => n.uci === uci)
    if (existing) return (this.current = existing)
    const node: Node = { id: this.nextId++, parent: this.current, children: [], fen: c.fen(), ply: this.current.ply + 1, san: mv.san, uci, move: mv }
    this.current.children.push(node)
    return (this.current = node)
  }

  undo() { if (this.current.parent) this.current = this.current.parent; return this.current }
  redo() { if (this.current.children[0]) this.current = this.current.children[0]; return this.current }
  toStart() { this.current = this.root }
  toEnd() { while (this.current.children[0]) this.current = this.current.children[0] }
  goTo(id: number) { const n = this.find(id); if (n) this.current = n; return n }
  find(id: number): Node | null {
    const stack = [this.root]
    while (stack.length) { const n = stack.pop()!; if (n.id === id) return n; stack.push(...n.children) }
    return null
  }
  /** Takeback: drops the last `plies` moves for good. */
  takeback(plies: number) {
    for (let i = 0; i < plies && this.current.parent; i++) {
      const p: Node = this.current.parent
      p.children = p.children.filter((c) => c !== this.current)
      this.current = p
    }
    this.ended = null
  }
  deleteFrom(id: number) {
    const n = this.find(id)
    if (!n?.parent) return
    n.parent.children = n.parent.children.filter((c) => c !== n)
    if (this.path().includes(n)) this.current = n.parent
  }
  promote(id: number) {
    for (let n = this.find(id); n?.parent; n = n.parent) {
      const cs = n.parent.children
      cs.splice(cs.indexOf(n), 1); cs.unshift(n)
    }
  }

  repetitions(node: Node = this.current): number {
    const key = positionKey(node.fen)
    let count = 0
    const half = +node.fen.split(' ')[4]
    let n: Node | null = node
    for (let i = 0; n && i <= half; i++, n = n.parent) if (positionKey(n.fen) === key) count++
    return count
  }

  outcome(node: Node = this.current): Outcome {
    if (this.ended) return { over: true, ...this.ended }
    const c = new Chess(node.fen)
    if (c.isCheckmate()) return { over: true, result: c.turn() === 'w' ? '0-1' : '1-0', reason: 'checkmate' }
    const draw = (reason: DrawReason): Outcome => ({ over: true, result: '1/2-1/2', reason })
    if (c.isStalemate()) return draw('stalemate')
    if (c.isInsufficientMaterial()) return draw('insufficient material')
    const half = +node.fen.split(' ')[4]
    const reps = this.repetitions(node)
    if (reps >= 5) return draw('fivefold repetition')
    if (half >= 150) return draw('75-move rule')
    if (reps >= 3) return { over: false, claimable: 'threefold repetition' }
    if (half >= 100) return { over: false, claimable: 'fifty-move rule' }
    return { over: false }
  }

  pgn(opts: { comments?: boolean } = {}): string {
    const o = this.outcome()
    const result = o.over ? o.result : (this.headers.Result ?? '*')
    const h: Record<string, string> = { Event: 'Training game', Site: 'Chess Grandmaster Lab', Date: '????.??.??', Round: '-', White: 'White', Black: 'Black', ...this.headers, Result: result }
    if (this.root.fen !== START_FEN) { h.SetUp = '1'; h.FEN = this.root.fen }
    const tags = Object.entries(h).map(([k, v]) => `[${k} "${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`).join('\n')
    const [, turn0, , , , full0] = this.root.fen.split(' ')
    const offset = (+full0 - 1) * 2 + (turn0 === 'b' ? 1 : 0)
    const out: string[] = []
    const emit = (n: Node, needNumber: boolean) => {
      const abs = offset + n.ply - 1
      const num = Math.floor(abs / 2) + 1
      if (abs % 2 === 0) out.push(`${num}.`); else if (needNumber) out.push(`${num}...`)
      out.push(n.san!)
      if (n.nag) out.push(`$${n.nag}`)
      const parts: string[] = []
      if (n.clock !== undefined) parts.push(`[%clk ${fmtClk(n.clock)}]`)
      if (n.comment && opts.comments !== false) parts.push(n.comment.replace(/[{}]/g, ''))
      if (parts.length) out.push(`{ ${parts.join(' ')} }`)
      return parts.length > 0
    }
    const walk = (n: Node, first: boolean) => {
      let need = first
      for (let cur: Node | undefined = n.children[0], p = n; cur; p = cur, cur = cur.children[0]) {
        need = emit(cur, need)
        for (const alt of p.children.slice(1)) { out.push('('); emitVar(alt); out.push(')'); need = true }
      }
    }
    const emitVar = (n: Node) => { const need = emit(n, true); walk(n, need) }
    walk(this.root, true)
    out.push(result)
    const body = out.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')')
    const lines: string[] = []
    let line = ''
    for (const w of body.split(' ')) { if ((line + ' ' + w).length > 80) { lines.push(line); line = w } else line = line ? line + ' ' + w : w }
    lines.push(line)
    return `${tags}\n\n${lines.join('\n')}\n`
  }

  static fromPgn(pgn: string): Game {
    const games = parsePgn(pgn)
    if (!games.length) throw new Error(tr`No game found in this PGN.`)
    return games[0]
  }
}

const fmtClk = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const NAGS: Record<string, number> = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 }

/** Splits a multi-game file into single-game PGN texts. */
export function splitPgn(text: string): string[] {
  const out: string[] = []
  let cur: string[] = [], inMoves = false, depth = false
  for (const line of text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')) {
    const isTag = !depth && /^\s*\[\w+\s+"/.test(line)
    if (isTag && inMoves) { out.push(cur.join('\n')); cur = []; inMoves = false }
    if (!isTag && line.trim()) inMoves = true
    for (const ch of isTag ? '' : line) { if (ch === '{') depth = true; else if (ch === '}') depth = false }
    cur.push(line)
  }
  if (cur.join('').trim()) out.push(cur.join('\n'))
  return out
}

/** Full PGN reader: several games, tags, comments, clocks, NAGs and nested variations. Every move is checked by chess.js. */
export function parsePgn(text: string): Game[] {
  return splitPgn(text).map((src, gi) => {
    const headers: Record<string, string> = {}
    const body = src.replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, k: string, v: string) => { headers[k] = v.replace(/\\(.)/g, '$1'); return '' })
    let g: Game
    try { g = new Game(headers.FEN ?? START_FEN, headers) } catch (e) { throw new Error(tr`Game ${gi + 1}: ${(e as Error).message}`) }
    delete headers.FEN; delete headers.SetUp
    const stack: Node[] = []
    const re = /\{([^}]*)\}|;([^\n]*)|\(|\)|\$(\d+)|(1-0|0-1|1\/2-1\/2|\*)|\d+\.+|([^\s(){};$]+)/g
    for (let m = re.exec(body); m; m = re.exec(body)) {
      const t = m[0]
      if (m[1] !== undefined || m[2] !== undefined) {
        let c = (m[1] ?? m[2]).replace(/\s+/g, ' ')
        const clk = /\[%clk (\d+):(\d+):([\d.]+)\]/.exec(c)
        if (clk) g.current.clock = +clk[1] * 3600 + +clk[2] * 60 + +clk[3]
        c = c.replace(/\[%[^\]]*\]/g, '').trim()
        if (c) g.current.comment = g.current.comment ? `${g.current.comment} ${c}` : c
      } else if (t === '(') {
        if (!g.current.parent) throw new Error(tr`Game ${gi + 1}: a variation starts before any move.`)
        stack.push(g.current); g.current = g.current.parent
      } else if (t === ')') {
        const n = stack.pop(); if (n) g.current = n
      } else if (m[3]) g.current.nag = +m[3]
      else if (m[4]) { if (!stack.length) headers.Result = m[4] }
      else if (m[5]) {
        // "12.e4" is split by the number rule; what is left is SAN with an optional suffix
        const mm = /^(.*?)([!?]+)?$/.exec(m[5])!
        if (!mm[1]) { if (mm[2]) g.current.nag = NAGS[mm[2]]; continue }
        if (/^\.+$/.test(mm[1]) || mm[1] === 'e.p.') continue
        const san = mm[1].replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O')
        const at = g.current
        if (!g.move(san)) throw new Error(tr`Game ${gi + 1}: "${mm[1]}" is not a legal move after ${at.san ?? tr`the start position`} (ply ${at.ply}).`)
        if (mm[2]) g.current.nag = NAGS[mm[2]]
      }
    }
    while (g.current.parent) g.current = g.current.parent
    return g
  })
}
