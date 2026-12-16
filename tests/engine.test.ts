import { afterAll, describe, expect, it } from 'vitest'
import { Engine, type Transport } from '../src/engine/engine'
import { parseBestmove, parseInfo, scoreText, winPct } from '../src/engine/uci'
import { START_FEN, playLine } from '../src/core/game'
import { nodeEngine } from './nodeEngine'

describe('UCI parser', () => {
  it('reads scores, multipv and pv', () => {
    expect(parseInfo('info depth 12 seldepth 18 multipv 2 score cp -35 nodes 100 nps 5000 hashfull 3 time 20 pv e2e4 e7e5')).toMatchObject({ depth: 12, multipv: 2, cp: -35, pv: ['e2e4', 'e7e5'], nps: 5000 })
    expect(parseInfo('info depth 5 score mate -3 pv a2a3')).toMatchObject({ mate: -3 })
    expect(parseInfo('info depth 5 score cp 10 upperbound pv a2a3')).toBeNull()
    expect(parseInfo('info string hello')).toBeNull()
    expect(parseBestmove('bestmove e2e4 ponder e7e5')).toEqual({ best: 'e2e4', ponder: 'e7e5' })
    expect(parseBestmove('bestmove (none)')).toEqual({ best: null, ponder: undefined })
  })
  it('formats and converts scores', () => {
    expect(scoreText({ cp: 135 })).toBe('+1.35'); expect(scoreText({ mate: -2 })).toBe('-#2')
    expect(winPct({ cp: 0 })).toBe(50); expect(winPct({ mate: 1 })).toBe(100); expect(winPct({ cp: 100 })).toBeCloseTo(59.1, 0)
  })
})

describe('Stockfish 19', () => {
  const e = nodeEngine()
  afterAll(() => e.dispose())
  it('starts and reports its name', async () => { await e.start(); expect(e.info.name).toContain('Stockfish 19') }, 40000)
  it('returns several distinct legal lines', async () => {
    const a = await e.analyse(START_FEN, { depth: 10, multipv: 3 })
    expect(a.lines).toHaveLength(3)
    expect(new Set(a.lines.map((l) => l.pv[0])).size).toBe(3)
    for (const l of a.lines) expect(playLine(START_FEN, l.pv)).toHaveLength(l.pv.length)
  }, 30000)
  it('finds a mate and handles finished positions', async () => {
    const m = await e.analyse('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', { depth: 8 })
    expect(m.bestmove).toBe('a1a8'); expect(m.lines[0].mate).toBe(1)
    expect((await e.analyse('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).lines[0].cp).toBe(0)
  }, 30000)
  it('respects its time budget and can be stopped', async () => {
    let t = Date.now(); await e.analyse(START_FEN, { movetime: 300 }); expect(Date.now() - t).toBeLessThan(1500)
    t = Date.now(); const p = e.analyse(START_FEN, { movetime: 20000 }); setTimeout(() => e.stop(), 200)
    const a = await p; expect(a.aborted).toBe(true); expect(Date.now() - t).toBeLessThan(2000)
  }, 30000)
  it('a replacing request cancels older ones', async () => {
    const a = e.analyse(START_FEN, { movetime: 20000 }), b = e.analyse(START_FEN, { movetime: 20000 })
    const c = await e.analyse('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', { depth: 6, replace: true })
    expect((await a).aborted && (await b).aborted).toBe(true); expect(c.bestmove).toBe('a1a8')
  }, 30000)
})

describe('worker failures', () => {
  const fake = (reply: (c: string, say: (l: string) => void, fail: (e: Error) => void) => void) => (): Transport => {
    let say = (_: string) => {}, fail = (_: Error) => {}
    return { post: (c) => setTimeout(() => reply(c, say, fail)), onLine: (cb) => { say = cb }, onError: (cb) => { fail = cb }, terminate: () => {} }
  }
  const basics = (c: string, say: (l: string) => void) => { if (c === 'uci') say('uciok'); if (c === 'isready') say('readyok') }
  it('rejects on a crash and recovers with a new worker', async () => {
    let n = 0
    const e = new Engine(fake((c, say, fail) => { basics(c, say); if (c.startsWith('go')) { if (n++ === 0) fail(new Error('boom')); else say('bestmove e2e4') } }))
    await expect(e.analyse(START_FEN, { depth: 1 })).rejects.toThrow('boom')
    expect((await e.analyse(START_FEN, { depth: 1 })).bestmove).toBe('e2e4'); expect(e.info.restarts).toBe(1)
  })
  it('restarts an engine that hangs', async () => {
    const e = new Engine(fake(basics), { graceMs: 30 })
    await expect(e.analyse(START_FEN, { movetime: 10 })).rejects.toThrow(/stopped responding/)
  })
})
