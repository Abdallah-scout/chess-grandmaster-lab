import { afterAll, describe, expect, it } from 'vitest'
import { Game, playLine } from '../src/core/game'
import { compareSelfReview, criticalMoments, lessonFor, reviewGame } from '../src/training/review'
import { LabDB, defaultProfile, defaultSettings } from '../src/db/db'
import { checkIntegrity, exportAll, importAll, repair } from '../src/db/backup'
import { newCard } from '../src/training/srs'
import { nodeEngine } from './nodeEngine'
const e = nodeEngine()
afterAll(() => e.dispose())

describe('game review', () => {
  it('finds the blunders, explains them with legal lines and scores self-review', async () => {
    // 4... Nf6?? allows mate; 3... g6 was needed
    const g = Game.fromPgn('[White "A"]\n[Black "B"]\n\n1. e4 {[%clk 0:05:00]} e5 {[%clk 0:05:00]} 2. Qh5 {[%clk 0:04:50]} Nc6 {[%clk 0:04:40]} 3. Bc4 {[%clk 0:04:40]} Nf6 {[%clk 0:00:09]} 4. Qxf7# 1-0')
    let p = 0; const r = await reviewGame(e, g, { depth: 10, onProgress: (d) => { p = d } })
    expect(p).toBe(8); expect(r.moves).toHaveLength(7)
    const b = r.moves[5]; expect(b).toMatchObject({ san: 'Nf6', grade: 'blunder', category: 'tactical', timeTrouble: true, spent: 271 })
    expect(r.moves[6].grade).toBe('best'); expect(r.moves[6].score.mate).toBeGreaterThan(0)
    const l = lessonFor(b); expect(l.why[0]).toContain('Qxf7#'); expect(playLine(b.fen, l.continuation.pv)).toHaveLength(l.continuation.pv.length); expect(l.exercise.to).toContain('/tactics')
    expect(criticalMoments(r, 'b').map((m) => m.san)).toContain('Nf6')
    expect(compareSelfReview(r, 'b', [6]).score).toBeGreaterThan(0.6); expect(compareSelfReview(r, 'b', []).score).toBe(0)
    expect(r.b.timeErrors).toBe(1)
  }, 60000)
  it('can be stopped', async () => {
    const c = new AbortController(); setTimeout(() => c.abort(), 100)
    await expect(reviewGame(e, Game.fromPgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 *'), { depth: 30, movetime: 5000, signal: c.signal })).rejects.toThrow(/stopped/i)
  }, 20000)
})

describe('storage', () => {
  const game = { ts: 1, pgn: '1. e4 e5 *', white: 'A', black: 'B', result: '*', date: '', source: 'manual' as const, userColor: null, plies: 2 }
  it('exports and restores everything, refuses damaged files', async () => {
    const a = new LabDB('a'), b = new LabDB('b')
    await a.profile.put({ ...defaultProfile(), name: 'T', rating: 1700 }); await a.settings.put(defaultSettings())
    const id = await a.games.add(game); await a.cards.put(newCard('puzzle', 'zz', 5)); await a.attempts.add({ ts: 1, kind: 'puzzle', skill: 'tactics', themes: ['fork'], score: 1, ms: 5, ref: 'zz' })
    const text = JSON.stringify(await exportAll(a))
    await b.games.add({ ...game, white: 'old' })
    expect(await importAll(text, b)).toMatchObject({ games: 1, cards: 1, attempts: 1 })
    expect((await b.games.get(id))!.white).toBe('A'); expect((await b.profile.get('me'))!.rating).toBe(1700); expect(await b.attempts.where('themes').equals('fork').count()).toBe(1)
    await expect(importAll(text.replace('"T"', '"X"'), b)).rejects.toThrow(/checksum/); await expect(importAll('{}', b)).rejects.toThrow(/not a/); await expect(importAll('nope', b)).rejects.toThrow(/JSON/)
    expect(await b.games.count()).toBe(1)
  })
  it('finds and repairs broken records', async () => {
    const d = new LabDB('c'); await d.games.add({ ...game, pgn: '1. e4 Ke5' }); await d.mistakes.add({ ts: 1, gameId: 99, ply: 1, fen: '', played: '', best: '', pv: [], category: '', themes: [], drop: 1 })
    const r = await checkIntegrity(d); expect(r.issues).toHaveLength(2); await repair(r.issues, d); expect((await checkIntegrity(d)).issues).toHaveLength(0)
  })
})
