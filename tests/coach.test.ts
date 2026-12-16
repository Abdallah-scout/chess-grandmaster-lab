import { afterAll, describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { START_FEN, playLine } from '../src/core/game'
import { buildBrief, explain } from '../src/coach/explain'
import { describeMove, moveMotifs } from '../src/coach/describe'
import { judgeCandidates, judgeReply, judgeThreat, judgeVerdict } from '../src/coach/socratic'
import { passTurn } from '../src/coach/features'
import { nodeEngine } from './nodeEngine'
const e = nodeEngine()
afterAll(() => e.dispose())
const mv = (fen: string, s: string) => new Chess(fen).move(s)

describe('move descriptions', () => {
  it('names motifs only when they are on the board', () => {
    expect(moveMotifs(mv('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'Nc7+'))).toContain('fork')
    expect(moveMotifs(mv('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8#'))).toEqual(['mate', 'backRankMate'])
    expect(moveMotifs(mv('4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'Bb5'))).toContain('pin')
    expect(moveMotifs(mv('q3k3/8/8/8/8/5N2/8/4K2B w - - 0 1', 'Nd4'))).toContain('discoveredAttack')
    expect(moveMotifs(mv(START_FEN, 'e4'))).toEqual([])
    expect(describeMove(mv(START_FEN, 'Nf3')).join()).toContain('develops')
  })
})
describe('coach', () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3' // Qxf7# is threatened
  it('sees the threat, and every line it shows is legal', async () => {
    const b = await buildBrief(e, fen)
    expect(b.threat).toMatchObject({ san: 'Qxf7#', mate: 1 })
    for (const c of b.candidates) expect(playLine(fen, c.pv)).toHaveLength(c.pv.length)
    for (const l of [1, 2, 3, 4] as const) expect(explain(b, l).length).toBeGreaterThan(3)
    expect(explain(b, 4).length).toBeGreaterThan(explain(b, 1).length)
    expect((await judgeThreat(e, b, 'h5f7', passTurn(fen))).ok).toBe(true)
    expect((await judgeThreat(e, b, null, passTurn(fen))).ok).toBe(false)
  }, 30000)
  it('reports no threat in a quiet position and ranks candidates', async () => {
    const b = await buildBrief(e, START_FEN); expect(b.threat).toBeNull()
    expect((await judgeThreat(e, b, null, null)).ok).toBe(true)
    const j = await judgeCandidates(e, b, ['e2e4', 'd2d4', 'g2g4'])
    expect(j.ok).toBe(true); expect(j.scores.at(-1)!.san).toBe('g4')
  }, 30000)
  it('judges replies and verdicts', async () => {
    const after = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
    expect((await judgeReply(e, after, 'h5f7')).ok).toBe(true); expect((await judgeReply(e, after, 'a2a3')).ok).toBe(false)
    expect(judgeVerdict(200, 'white').ok).toBe(true); expect(judgeVerdict(0, 'black').ok).toBe(false)
  }, 30000)
})
