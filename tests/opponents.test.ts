import { afterAll, describe, expect, it } from 'vitest'
import { Game, START_FEN } from '../src/core/game'
import { grade } from '../src/engine/classify'
import { LEVELS, adaptLevel, bookMove, chooseMove, opponentMove, phaseOf, styleById } from '../src/engine/opponents'
import type { Analysis } from '../src/engine/uci'
import { nodeEngine } from './nodeEngine'

const e = nodeEngine()
afterAll(() => e.dispose())
const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)

describe('move grades', () => {
  it('uses winning chances, not raw centipawns', () => {
    expect(grade({ cp: 30 }, { cp: 30 }, true).grade).toBe('best')
    expect(grade({ cp: 30 }, { cp: -300 }, false).grade).toBe('blunder')
    expect(grade({ cp: 1200 }, { cp: 900 }, false).grade).not.toBe('blunder') // still completely winning
    expect(grade({ cp: 50 }, { cp: -20 }, false, { excellent: 1, good: 2, inaccuracy: 3, mistake: 50 }).grade).toBe('mistake')
  })
})

describe('opponents', () => {
  const lines = (fen: string, ...l: [string, number][]): Analysis => ({ fen, aborted: false, bestmove: l[0][0], lines: l.map(([u, cp], i) => ({ multipv: i + 1, depth: 10, cp, pv: [u] })) })
  const share = (a: Analysis, id: Parameters<typeof styleById>[0], uci: string) => { const r = seeded(7); let n = 0; for (let i = 0; i < 400; i++) if (chooseMove(a, styleById(id), LEVELS[6], r) === uci) n++; return n / 400 }
  it('styles really change the choice', () => {
    // queen trade on d8 against a quiet developing move of equal value
    const fen = 'rnbqkb1r/ppp2ppp/5n2/4p3/4P3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 5'
    const a = lines(fen, ['d1d8', 10], ['b1c3', 10])
    expect(share(a, 'endgame', 'd1d8')).toBeGreaterThan(0.8)
    expect(share(a, 'attacker', 'd1d8')).toBeLessThan(0.4)
  })
  it('never plays outside its window at high levels', () => {
    const a = lines(START_FEN, ['e2e4', 40], ['g2g4', -120]); const r = seeded(3)
    for (let i = 0; i < 200; i++) expect(chooseMove(a, styleById('attacker'), LEVELS[9], r)).toBe('e2e4')
  })
  it('follows its book and then plays legal moves to the end', async () => {
    expect(bookMove(START_FEN, styleById('opening'), seeded(1))).toBeTruthy()
    const g = new Game(), r = seeded(42)
    while (!g.outcome().over && g.current.ply < 90) {
      const m = await opponentMove(e, g.fen, { style: g.turn === 'w' ? 'attacker' : 'defender', level: 3 }, { rand: r })
      expect(g.move({ from: m.uci!.slice(0, 2), to: m.uci!.slice(2, 4), promotion: m.uci![4] })).not.toBeNull()
    }
    expect(g.current.ply).toBeGreaterThan(10)
  }, 60000)
  it('a higher level beats a lower one', async () => {
    let score = 0
    for (let i = 0; i < 4; i++) {
      const g = new Game(), r = seeded(11 + i), strong = i % 2 ? 'b' : 'w'
      while (!g.outcome().over && g.current.ply < 160) { const m = await opponentMove(e, g.fen, { style: 'balanced', level: g.turn === strong ? 6 : 1 }, { rand: r }); g.move({ from: m.uci!.slice(0, 2), to: m.uci!.slice(2, 4), promotion: m.uci![4] }) }
      const o = g.outcome(); if (o.over) score += o.result === '1/2-1/2' ? 0.5 : (o.result === '1-0') === (strong === 'w') ? 1 : 0; else score += 0.5
    }
    expect(score).toBeGreaterThanOrEqual(3)
  }, 120000)
  it('adapts difficulty to results', () => {
    expect(adaptLevel(4, ['win', 'win'])).toBe(5); expect(adaptLevel(4, ['loss', 'loss'])).toBe(3); expect(adaptLevel(4, ['win', 'loss'])).toBe(4)
    expect(phaseOf('8/5k2/8/8/8/8/4RK2/8 w - - 0 60')).toBe('end'); expect(phaseOf(START_FEN)).toBe('opening')
  })
})
