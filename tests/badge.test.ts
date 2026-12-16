import { describe, expect, it } from 'vitest'
import { badgeOf, netMaterial } from '../src/engine/classify'
import type { Analysis, Line } from '../src/engine/uci'

const line = (o: Partial<Line> & { pv: string[] }): Line => ({ multipv: 1, depth: 14, cp: 0, ...o })
const analysis = (fen: string, ...lines: Line[]): Analysis => ({ fen, bestmove: lines[0]?.pv[0] ?? null, aborted: false, lines })

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const LUCENA_LIKE = '6k1/7p/8/8/8/3Q4/8/6K1 w - - 0 1' // Qxh7+ Kxh7 gives up the queen for a pawn
const RUY = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/8/PPPP1PPP/RNBQK1NR w KQkq - 3 3'

describe('badges', () => {
  it('great: first choice when the second line loses at least 10 points of expected result', () => {
    const before = analysis(START, line({ cp: 100, pv: ['e2e4', 'e7e5'] }), line({ multipv: 2, cp: -60, pv: ['d2d4', 'd7d5'] }))
    const after = analysis('x', line({ cp: -60, pv: [] }))
    expect(badgeOf(START, 'e2e4', before, after, 'best')).toBe('great')
  })
  it('best stays best when the second line is close', () => {
    const before = analysis(START, line({ cp: 60, pv: ['e2e4'] }), line({ multipv: 2, cp: 50, pv: ['d2d4'] }))
    expect(badgeOf(START, 'e2e4', before, analysis('x', line({ cp: -60, pv: [] })), 'best')).toBe('best')
  })
  it('no great with one legal move or no second line', () => {
    const before = analysis(START, line({ cp: 60, pv: ['e2e4'] }), line({ multipv: 2, cp: -400, pv: ['d2d4'] }))
    const one = 'k7/2R5/1K6/8/8/8/8/8 b - - 0 1'
    expect(badgeOf(one, 'a8b8', analysis(one, line({ cp: 60, pv: ['a8b8'] }), line({ multipv: 2, cp: -400, pv: ['a8a7'] })), analysis('x', line({ cp: 0, pv: [] })), 'best')).toBe('best')
    expect(badgeOf(START, 'e2e4', analysis(START, line({ cp: 60, pv: ['e2e4'] })), analysis('x', line({ cp: -60, pv: [] })), 'best')).toBe('best')
    expect(badgeOf(START, 'e2e4', before, analysis('x', line({ cp: -60, pv: [] })), 'best')).toBe('great')
  })
  it('brilliant: first choice that gives up a queen for a pawn, from a position under 90 and still won afterwards', () => {
    const before = analysis(LUCENA_LIKE, line({ cp: 80, pv: ['d3h7', 'g8h7'] }), line({ multipv: 2, cp: -300, pv: ['g1f2'] }))
    expect(netMaterial(LUCENA_LIKE, ['d3h7', 'g8h7'])).toBe(-9)
    expect(badgeOf(LUCENA_LIKE, 'd3h7', before, analysis('x', line({ cp: -300, pv: [] })), 'best')).toBe('brilliant')
  })
  it('not brilliant when the position was already decided (over 90) or is lost afterwards (under 50)', () => {
    const won = analysis(LUCENA_LIKE, line({ mate: 3, pv: ['d3h7', 'g8h7'] }), line({ multipv: 2, cp: -300, pv: ['g1f2'] }))
    expect(badgeOf(LUCENA_LIKE, 'd3h7', won, analysis('x', line({ cp: -300, pv: [] })), 'best')).not.toBe('brilliant')
    const before = analysis(LUCENA_LIKE, line({ cp: 80, pv: ['d3h7', 'g8h7'] }))
    expect(badgeOf(LUCENA_LIKE, 'd3h7', before, analysis('x', line({ cp: 900, pv: [] })), 'best')).not.toBe('brilliant')
  })
  it('a trade or ordinary recapture is never brilliant', () => {
    expect(netMaterial(RUY, ['b5c6', 'b7c6'])).toBe(0)
    const before = analysis(RUY, line({ cp: 40, pv: ['b5c6', 'b7c6'] }), line({ multipv: 2, cp: -200, pv: ['e1g1'] }))
    expect(badgeOf(RUY, 'b5c6', before, analysis('x', line({ cp: -40, pv: [] })), 'best')).toBe('great')
    const plain = analysis(RUY, line({ cp: 40, pv: ['b5c6', 'b7c6'] }))
    expect(badgeOf(RUY, 'b5c6', plain, analysis('x', line({ cp: -40, pv: [] })), 'best')).toBe('best')
  })
  it('great is not given for simply taking back', () => {
    const before = analysis(RUY, line({ cp: 40, pv: ['b5c6', 'b7c6'] }), line({ multipv: 2, cp: -200, pv: ['e1g1'] }))
    expect(badgeOf(RUY, 'b5c6', before, analysis('x', line({ cp: -40, pv: [] })), 'best', false, { recapture: true })).toBe('best')
  })
  it('a piece that comes back at once is no sacrifice; the Greek gift is one', () => {
    const gift = 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 7'
    const pv = ['d3h7', 'g8h7', 'f3g5', 'h7g8', 'd1h5'], second = line({ multipv: 2, cp: 0, pv: ['e1g1'] }), after = analysis('x', line({ cp: -150, pv: [] }))
    expect(badgeOf(gift, 'd3h7', analysis(gift, line({ cp: 150, pv }), second), after, 'best')).toBe('brilliant')
    const fork = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R b KQkq - 5 4', trick = ['f6e4', 'c3e4', 'd7d5', 'c4d3', 'd5e4'] // the knight comes back on the fifth half-move
    expect(netMaterial(fork, trick, 3)).toBe(-3); expect(netMaterial(fork, trick, 5)).toBe(0)
    expect(badgeOf(fork, 'f6e4', analysis(fork, line({ cp: 20, pv: trick })), analysis('x', line({ cp: -20, pv: [] })), 'best')).toBe('best')
    expect(netMaterial(RUY, ['b5c6', 'b7c6', 'd1g4'], 3)).toBe(0)
  })
  it('a sacrifice the engine would decline counts when the opponent took it in the game', () => {
    const byrne = 'r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3R1K1R b - - 3 17' // Byrne against Fischer, 1956: 17...Be6
    const before = analysis(byrne, line({ cp: 150, pv: ['g4e6', 'a3c3', 'b6c5', 'd4c5', 'g7c3'] }), line({ multipv: 2, cp: -300, pv: ['b6b5'] })), after = analysis('x', line({ cp: -150, pv: [] }))
    expect(badgeOf(byrne, 'g4e6', before, after, 'best', false, { played: ['g4e6', 'c5b6', 'e6c4', 'f1g1', 'c3e2'] })).toBe('brilliant')
    expect(badgeOf(byrne, 'g4e6', before, after, 'best')).toBe('great')
  })
  it('book keeps its badge, and a book move that is a clear error stays an error', () => {
    const b = analysis(START, line({ cp: 20, pv: ['e2e4'] }))
    expect(badgeOf(START, 'e2e4', b, analysis('x', line({ cp: -10, pv: [] })), 'good', true)).toBe('book')
    expect(badgeOf(START, 'a2a4', analysis(START, line({ cp: 20, pv: ['e2e4'] })), analysis('x', line({ cp: -300, pv: [] })), 'blunder', true)).toBe('blunder')
  })
  it('other moves keep their grade', () => {
    expect(badgeOf(START, 'a2a3', analysis(START, line({ cp: 20, pv: ['e2e4'] })), analysis('x', line({ cp: -10, pv: [] })), 'inaccuracy')).toBe('inaccuracy')
  })
})
