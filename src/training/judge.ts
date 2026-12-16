import { tr } from '../i18n'
import { Chess } from 'chess.js'
import { parseUci, playLine } from '../core/game'
import type { Engine } from '../engine/engine'
import { scoreText, winPct, forWhite, type Score } from '../engine/uci'
import { turnOf } from '../core/game'

export interface MoveVerdict { loss: number; best: string; bestSan: string; pv: string[]; score: Score; bestScore: Score; text: string }
/** Compares one move with the engine's choice in the same position. `loss` is the drop in expected result, in points out of 100. */
export async function judgeMove(engine: Engine, fen: string, uci: string, signal?: AbortSignal): Promise<MoveVerdict> {
  const top = (await engine.analyse(fen, { depth: 16, movetime: 1800, signal })).lines[0]
  if (!top?.pv[0]) throw new Error(tr`The engine found no move here.`)
  const own = top.pv[0] === uci ? top : (await engine.analyse(fen, { depth: 15, movetime: 1500, searchmoves: [uci], signal })).lines[0]
  const loss = own ? Math.max(0, winPct(top) - winPct(own)) : 100
  const t = turnOf(fen)
  return { loss, best: top.pv[0], bestSan: playLine(fen, [top.pv[0]])[0].san, pv: top.pv, score: own ?? top, bestScore: top, text: scoreText(forWhite(own ?? top, t)) }
}

export interface ModelGame { id: string; line: string; white: string; black: string; whiteElo: number; blackElo: number; year: number; event: string; result: string; moves: string }
export type ModelGames = Record<string, ModelGame[]>
/** A quiet middlegame position from a master game, for thinking exercises. */
export function masterPosition(games: ModelGames, rand: () => number = Math.random): { fen: string; source: string } {
  const all = Object.values(games).flat()
  for (let k = 0; k < 40; k++) {
    const g = all[Math.floor(rand() * all.length)], ms = g.moves.split(' '), n = 22 + Math.floor(rand() * 26)
    if (ms.length < n + 10) continue
    const c = new Chess()
    for (const m of ms.slice(0, n)) c.move(m)
    if (!c.inCheck()) return { fen: c.fen(), source: tr`${g.white} against ${g.black}, ${g.year}` }
  }
  return { fen: new Chess().fen(), source: tr`Start position` }
}
export const sanToUci = (fen: string, sans: string[]): string[] => { const c = new Chess(fen); return sans.map((s) => c.move(s).lan) }
export const tryMove = (fen: string, u: string) => { try { return new Chess(fen).move(parseUci(u)) } catch { return null } }
