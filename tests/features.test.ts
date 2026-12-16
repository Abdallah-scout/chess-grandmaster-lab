import { describe, expect, it } from 'vitest'
import { START_FEN } from '../src/core/game'
import { activity, bishops, exchangeGain, files, hanging, kingSafety, outposts, pawnStructure, pins } from '../src/coach/features'
describe('position features', () => {
  it('finds hanging pieces through exchanges', () => {
    expect(hanging(START_FEN, 'w')).toEqual([])
    expect(hanging('4k3/8/8/3n4/8/8/8/3RK3 b - - 0 1', 'b')[0]).toMatchObject({ square: 'd5', gain: 3 })
    expect(hanging('4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1', 'b')).toEqual([]) // protected by a pawn
    expect(exchangeGain('3rk3/8/2p5/3n4/4P3/8/8/3RK3 w - - 0 1', 'd5').gain).toBeGreaterThanOrEqual(2)
  })
  it('reads pawn structures', () => {
    const s = pawnStructure('4k3/pp3ppp/8/8/3P4/8/PP3PPP/4K3 w - - 0 1', 'w')
    expect(s.isolated).toEqual(['d4']); expect(s.passed).toEqual(['d4']); expect(s.islands).toBe(3)
    expect(pawnStructure('4k3/8/8/8/2P5/2P5/8/4K3 w - - 0 1', 'w').doubled).toEqual(['c3'])
    expect(pawnStructure('4k3/8/3p4/2p1p3/2P1P3/8/8/4K3 w - - 0 1', 'b').passed).toEqual([])
    expect(files('4k3/pp3ppp/8/8/3P4/8/PP3PPP/4K3 w - - 0 1')).toMatchObject({ open: ['c', 'e'], half: { b: ['d'] } })
  })
  it('finds outposts, pins, bad bishops and idle pieces', () => {
    expect(outposts('4k3/5ppp/3p4/8/2P1P3/8/8/4K3 w - - 0 1', 'w').map((o) => o.square)).toContain('d5')
    expect(outposts('4k3/2p2ppp/3p4/8/2P1P3/8/8/4K3 w - - 0 1', 'w').map((o) => o.square)).not.toContain('d5')
    expect(pins('4k3/8/2n5/1B6/8/8/8/4K3 b - - 0 1')).toMatchObject([{ pinned: 'c6', absolute: true }])
    expect(bishops('2b1k3/pp3ppp/2p1p3/3p4/3P4/8/8/4K3 w - - 0 1', 'b')[0].bad).toBe(true)
    expect(activity(START_FEN, 'w')[0].moves).toBe(0)
    expect(kingSafety('6k1/8/8/8/8/8/5PPP/4R1K1 w - - 0 1', 'w').danger).toBeLessThan(kingSafety('6k1/8/8/8/8/8/5PPP/4R1K1 w - - 0 1', 'b').danger + 1)
  })
})
