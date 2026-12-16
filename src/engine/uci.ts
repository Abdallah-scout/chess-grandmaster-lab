import { tr } from '../i18n'
import type { Color } from 'chess.js'

/** UCI scores are from the side to move. `mate: 0` means the side to move is already mated. */
export interface Score { cp?: number; mate?: number }
export interface Line extends Score { multipv: number; depth: number; seldepth?: number; nodes?: number; nps?: number; time?: number; hashfull?: number; pv: string[] }
export interface Analysis { fen: string; lines: Line[]; bestmove: string | null; ponder?: string; aborted: boolean }

export function parseInfo(text: string): Line | null {
  if (!text.startsWith('info ') || !text.includes(' pv ') || !text.includes(' score ')) return null
  const t = text.split(/\s+/)
  const line: Line = { multipv: 1, depth: 0, pv: [] }
  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case 'depth': line.depth = +t[++i]; break
      case 'seldepth': line.seldepth = +t[++i]; break
      case 'multipv': line.multipv = +t[++i]; break
      case 'nodes': line.nodes = +t[++i]; break
      case 'nps': line.nps = +t[++i]; break
      case 'time': line.time = +t[++i]; break
      case 'hashfull': line.hashfull = +t[++i]; break
      case 'lowerbound': case 'upperbound': return null // not an exact score
      case 'score':
        if (t[i + 1] === 'cp') line.cp = +t[i + 2]; else if (t[i + 1] === 'mate') line.mate = +t[i + 2]
        i += 2; break
      case 'pv': line.pv = t.slice(i + 1); i = t.length; break
    }
  }
  return line.pv.length && (line.cp !== undefined || line.mate !== undefined) ? line : null
}

export function parseBestmove(text: string): { best: string | null; ponder?: string } | null {
  const m = /^bestmove (\S+)(?: ponder (\S+))?/.exec(text)
  return m ? { best: m[1] === '(none)' ? null : m[1], ponder: m[2] } : null
}

export const flip = (s: Score): Score => s.mate !== undefined ? { mate: -s.mate } : { cp: -(s.cp ?? 0) }
export const forWhite = (s: Score, turn: Color): Score => (turn === 'w' ? s : flip(s))

/** One comparable number in centipawns; mates sit beyond any normal evaluation. */
export function toCp(s: Score): number {
  if (s.mate === undefined) return Math.max(-2000, Math.min(2000, s.cp ?? 0))
  return s.mate > 0 ? 10000 - s.mate * 10 : -10000 - s.mate * 10
}
/** Expected result in percent for the side the score belongs to (logistic model published by Lichess). */
export function winPct(s: Score): number {
  if (s.mate !== undefined) return s.mate > 0 ? 100 : 0
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * (s.cp ?? 0))) - 1)
}
export function scoreText(s: Score): string {
  if (s.mate !== undefined) return s.mate === 0 ? '#' : `${s.mate < 0 ? '-' : ''}#${Math.abs(s.mate)}`
  const v = (s.cp ?? 0) / 100
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`
}
export function verdict(white: Score): string {
  if (white.mate !== undefined) return white.mate > 0 ? tr`White is mating` : tr`Black is mating`
  const c = white.cp ?? 0, a = Math.abs(c), who = c > 0 ? tr`White` : tr`Black`
  return a < 30 ? tr`The position is balanced` : a < 80 ? tr`${who} is slightly better` : a < 200 ? tr`${who} is clearly better` : tr`${who} is winning`
}
