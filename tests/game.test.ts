import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { Game, START_FEN, fenError, lineToText, parsePgn, playLine } from '../src/core/game'

const play = (g: Game, s: string) => { for (const m of s.split(' ')) expect(g.move(m), m).not.toBeNull(); return g }
const perft = (c: Chess, d: number): number => d === 0 ? 1 : c.moves().reduce((n, m) => { c.move(m); const k = perft(c, d - 1); c.undo(); return n + k }, 0)

describe('rules', () => {
  it('matches known perft node counts', () => {
    expect(perft(new Chess(), 3)).toBe(8902)
    expect(perft(new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 2)).toBe(2039)
    expect(perft(new Chess('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3)).toBe(2812)
  }, 30000)
  it('rejects illegal moves and leaves the state untouched', () => {
    const g = new Game()
    expect(g.move('e5')).toBeNull()
    expect(g.move({ from: 'e2', to: 'e5' })).toBeNull()
    expect(g.fen).toBe(START_FEN)
  })
  it('castles both sides and loses rights', () => {
    const f = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    expect(new Game(f).move('O-O')!.fen).toContain('R4RK1 b kq')
    expect(new Game(f).move('O-O-O')!.fen).toContain('2KR3R b kq')
    expect(new Game('r3k2r/8/8/8/8/5r2/8/R3K2R w KQkq - 0 1').move('O-O')).toBeNull()
    const g = play(new Game(f), 'Rh2 Ke7 Rh1 Ke8')
    expect(g.fen.split(' ')[2]).toBe('Q')
  })
  it('handles en passant only at once', () => {
    const g = play(new Game(), 'e4 a6 e5 d5')
    expect(g.move('exd6')!.move!.isEnPassant()).toBe(true)
    const h = play(new Game(), 'e4 a6 e5 d5 a3 a5')
    expect(h.move('exd6')).toBeNull()
  })
  it('promotes to every piece and needs a choice', () => {
    for (const p of ['q', 'r', 'b', 'n']) {
      const g = new Game('8/P6k/8/8/8/8/8/K7 w - - 0 1')
      expect(g.move({ from: 'a7', to: 'a8', promotion: p })!.fen[0]).toBe(p.toUpperCase())
    }
    expect(new Game('8/P6k/8/8/8/8/8/K7 w - - 0 1').move({ from: 'a7', to: 'a8' })).toBeNull()
  })
  it('detects mate, stalemate and insufficient material', () => {
    expect(play(new Game(), 'f3 e5 g4 Qh4#').outcome()).toMatchObject({ over: true, result: '0-1', reason: 'checkmate' })
    expect(new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').outcome()).toMatchObject({ reason: 'stalemate', result: '1/2-1/2' })
    expect(new Game('8/8/4k3/8/8/3NK3/8/8 w - - 0 1').outcome()).toMatchObject({ reason: 'insufficient material' })
    expect(new Game('8/8/4k3/8/8/3RK3/8/8 w - - 0 1').outcome().over).toBe(false)
  })
  it('makes threefold claimable and fivefold automatic', () => {
    const g = new Game(); const loop = 'Nf3 Nf6 Ng1 Ng8'
    play(g, loop); expect(g.outcome()).toEqual({ over: false })
    play(g, loop); expect(g.outcome()).toEqual({ over: false, claimable: 'threefold repetition' })
    play(g, loop); play(g, loop); expect(g.outcome()).toMatchObject({ over: true, reason: 'fivefold repetition' })
  })
  it('does not count positions with different castling rights as repeated', () => {
    const g = new Game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
    play(g, 'Ke2 Ke7 Ke1 Ke8 Ke2 Ke7 Ke1 Ke8')
    expect(g.repetitions()).toBe(2)
  })
  it('makes 50 moves claimable and 75 automatic, mate first', () => {
    expect(new Game('8/8/4k3/8/8/3RK3/8/8 w - - 100 90').outcome()).toEqual({ over: false, claimable: 'fifty-move rule' })
    expect(new Game('8/8/4k3/8/8/3RK3/8/8 w - - 150 120').outcome()).toMatchObject({ over: true, reason: '75-move rule' })
    const g = new Game('7k/8/6K1/8/8/8/8/R7 w - - 149 120'); play(g, 'Ra8#')
    expect(g.outcome()).toMatchObject({ reason: 'checkmate' })
  })
})

describe('history', () => {
  it('undo and redo return to the same position', () => {
    const g = play(new Game(), 'e4 e5 Nf3'); const f = g.fen
    g.undo(); g.undo(); expect(g.current.san).toBe('e4'); expect(g.canRedo).toBe(true)
    g.redo(); g.redo(); expect(g.fen).toBe(f)
  })
  it('keeps variations and can promote or delete them', () => {
    const g = play(new Game(), 'e4 e5'); g.undo(); const c5 = play(g, 'c5').current
    expect(g.mainline().map((n) => n.san)).toEqual(['e4', 'e5'])
    g.promote(c5.id); expect(g.mainline().map((n) => n.san)).toEqual(['e4', 'c5'])
    g.deleteFrom(c5.id); expect(g.mainline().map((n) => n.san)).toEqual(['e4', 'e5']); expect(g.current.san).toBe('e4')
  })
  it('takeback removes moves', () => {
    const g = play(new Game(), 'e4 e5 Nf3 Nc6'); g.takeback(2)
    expect(g.mainline().map((n) => n.san)).toEqual(['e4', 'e5'])
  })
})

describe('FEN and PGN', () => {
  it('explains bad FENs', () => {
    expect(fenError(START_FEN)).toBeNull()
    expect(fenError('nonsense')).toBeTruthy()
    expect(fenError('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1')).toContain('not to move is in check')
  })
  it('round-trips variations, comments, clocks and NAGs', () => {
    const src = `[Event "T \\"q\\""]\n[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1.e4 {best [%clk 0:10:05]} e5 (1...c5!? 2.Nf3 (2.c3 d5) 2...d6) 2. Nf3! $14 Nc6 1-0`
    const a = Game.fromPgn(src), b = Game.fromPgn(a.pgn())
    expect(b.pgn()).toBe(a.pgn())
    expect(a.mainline().map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(a.mainline()[0]).toMatchObject({ clock: 605, comment: 'best' })
    expect(a.root.children[0].children[1].children.map((n) => n.san)).toEqual(['Nf3', 'c3'])
    expect(b.headers.Event).toBe('T "q"'); expect(b.headers.Result).toBe('1-0')
  })
  it('output loads in chess.js, also from a black-to-move FEN', () => {
    const g = play(new Game('4k3/8/8/8/8/8/4P3/4K3 b - - 0 7'), 'Kd7 e4 Kd6')
    expect(g.pgn()).toContain('7... Kd7 8. e4 Kd6')
    const c = new Chess(); c.loadPgn(g.pgn()); expect(c.fen()).toBe(g.fen)
  })
  it('reads many games and reports illegal moves', () => {
    const one = '[White "A"]\n\n1. e4 e5 *\n\n'
    expect(parsePgn(one + one + one)).toHaveLength(3)
    expect(() => parsePgn('1. e4 e5 2. Ke3')).toThrow(/Ke3/)
  })
  it('stops a line at the first illegal move', () => {
    expect(playLine(START_FEN, ['e2e4', 'e7e5', 'e4e5'])).toHaveLength(2)
    expect(lineToText(START_FEN, ['e2e4', 'e7e5', 'g1f3'])).toBe('1. e4 e5 2. Nf3')
  })
})
